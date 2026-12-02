"""知卡栈 · DeepSeek 调用层

只做三件事：发请求、拿回 JSON、把失败翻译成人能看懂的中文。
业务结构校验放在 schema.py，编排放在 pipeline.py。
"""

from __future__ import annotations

import json
import re
import time
from typing import Any

from openai import OpenAI

import config


class LLMError(RuntimeError):
    """带中文说明的模型调用错误。

    raw / meta 用于把「模型到底输出了什么」带出去，测试报告靠它定位问题；
    正常业务报错时为空的，不影响前端展示。
    """

    def __init__(self, message: str, *, raw: str = "", meta: dict | None = None) -> None:
        super().__init__(message)
        self.raw = raw
        self.meta = dict(meta or {})


class EmptyContent(LLMError):
    """模型返回空正文，通常是 max_tokens 太小，重试即可。"""


class JSONParseError(LLMError):
    """模型输出无法解析成 JSON 对象，异常对象里带着原文。"""


_client: OpenAI | None = None


def client() -> OpenAI:
    global _client
    if not config.has_key():
        raise LLMError(
            "服务端没有读到 DEEPSEEK_API_KEY。请打开 zhikazhan-backend/.env，"
            "把 DEEPSEEK_API_KEY= 后面填上你的密钥，保存后重试。"
        )
    if _client is None:
        _client = OpenAI(
            api_key=config.API_KEY,
            base_url=config.BASE_URL,
            timeout=config.TIMEOUT,
            max_retries=0,  # 自己控制重试，便于记录次数
        )
    return _client


def _status(err: Exception) -> int | None:
    return getattr(err, "status_code", None)


def _retryable(err: Exception) -> bool:
    status = _status(err)
    if status in (408, 409, 429, 500, 502, 503, 504):
        return True
    name = type(err).__name__
    return name in ("APITimeoutError", "APIConnectionError", "InternalServerError", "RateLimitError")


def _friendly(err: Exception) -> str:
    status = _status(err)
    if status == 401:
        return "API Key 无效（401）。检查 .env 里的 DEEPSEEK_API_KEY 是否复制完整、有没有多余空格。"
    if status == 402:
        return "账户余额不足（402）。请到 DeepSeek 开放平台充值后再试。"
    if status == 429:
        return "请求太频繁被限流（429）。等十几秒再试，或把测试用例减少一些。"
    if status == 400:
        return f"请求参数被拒绝（400）：{err}"
    if status and status >= 500:
        return f"DeepSeek 服务端暂时不可用（{status}），稍后重试。"
    if type(err).__name__ in ("APITimeoutError",):
        return "请求超时。材料太长或网络不稳，可以调大 .env 里的 TIMEOUT，或缩短材料。"
    if type(err).__name__ in ("APIConnectionError",):
        return "连不上 api.deepseek.com。检查网络、代理，或 DEEPSEEK_BASE_URL 是否写错。"
    return f"调用失败：{type(err).__name__}: {err}"


def _usage(resp: Any) -> dict:
    u = getattr(resp, "usage", None)
    if not u:
        return {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
    return {
        "prompt_tokens": getattr(u, "prompt_tokens", 0) or 0,
        "completion_tokens": getattr(u, "completion_tokens", 0) or 0,
        "total_tokens": getattr(u, "total_tokens", 0) or 0,
    }


def chat(
    messages: list[dict],
    *,
    kind: str = "card",
    temperature: float | None = None,
    max_tokens: int | None = None,
) -> dict:
    """调一次模型，返回正文与用量；失败按退避重试。"""
    kwargs = {
        "model": config.MODEL,
        "messages": messages,
        "temperature": config.TEMPERATURE.get(kind, 0.6) if temperature is None else temperature,
        "max_tokens": config.MAX_TOKENS.get(kind, 1500) if max_tokens is None else max_tokens,
    }
    if config.JSON_MODE:
        kwargs["response_format"] = {"type": "json_object"}

    cli = client()  # 密钥缺失这类配置错误直接抛出，不要被下面的重试逻辑吞掉

    for attempt in range(1, config.RETRIES + 1):
        started = time.perf_counter()
        try:
            resp = cli.chat.completions.create(**kwargs)
            content = (resp.choices[0].message.content or "").strip()
            if not content:
                raise EmptyContent("模型返回了空内容")
            return {
                "content": content,
                "usage": _usage(resp),
                "ms": int((time.perf_counter() - started) * 1000),
                "attempts": attempt,
                "model": config.MODEL,
                "finish_reason": getattr(resp.choices[0], "finish_reason", ""),
            }
        except EmptyContent:
            if attempt < config.RETRIES:
                time.sleep(1.2 * attempt)
        except Exception as err:  # noqa: BLE001 - 统一翻译成中文
            if attempt < config.RETRIES and _retryable(err):
                time.sleep(min(2 ** attempt, 8))
                continue
            raise LLMError(_friendly(err)) from err
    raise LLMError("模型连续返回空内容。把 .env 里的 TOKENS_CARD 调大一些再试。")


_FENCE_HEAD = re.compile(r"^```[A-Za-z0-9_-]*\s*")
_FENCE_TAIL = re.compile(r"\s*```\s*$")


def _strip_fence(text: str) -> str:
    s = (text or "").strip()
    if s.startswith("```"):
        s = _FENCE_HEAD.sub("", s)
        s = _FENCE_TAIL.sub("", s)
    return s.strip()


def _tidy(chunk: str) -> str:
    """修最后一档常见脏格式：中文引号被当成字符串边界、对象末尾多逗号。"""
    fixed = chunk.replace("\u201c", '"').replace("\u201d", '"')
    return re.sub(r",(\s*[}\]])", r"\1", fixed)


def take_json(text: str) -> tuple[dict, str]:
    """取出第一个完整 JSON 对象，返回 (对象, 尾部多余内容)。

    模型偶尔会在 JSON 之后接着写一段说明、或者干脆输出了两份 JSON，
    旧写法用 find("{") + rfind("}") 会把这堆东西全框进去，报
    「Extra data: line 1 column N」。这里改成从第一个 { 开始真解析：
    解成功就立刻返回，后面的内容当作 trailing 交给调用方记提醒，不再让它拖垮整条用例。
    """
    s = _strip_fence(text)
    start = s.find("{")
    if start < 0:
        raise JSONParseError("模型输出里找不到 { 开头的 JSON 对象", raw=text or "")

    decoder = json.JSONDecoder()

    # 一档：从第一个 { 正常解析，成功就把剩余部分当尾部
    try:
        obj, end = decoder.raw_decode(s, start)
        if isinstance(obj, dict):
            return obj, s[end:].strip()
    except json.JSONDecodeError:
        pass

    # 二档：尾部有脏东西 / 第一份 JSON 不完整时，从后往前逐个 } 截断重试
    closes = [i for i, ch in enumerate(s) if ch == "}"]
    for pos in reversed(closes):
        if pos <= start:
            continue
        chunk = s[start : pos + 1]
        for candidate in (chunk, _tidy(chunk)):
            try:
                obj = json.loads(candidate)
            except json.JSONDecodeError:
                continue
            if isinstance(obj, dict):
                return obj, ""

    # 三档：实在解不出来，把原文带进异常，报告里才有东西可看
    detail = "结构不完整"
    try:
        json.loads(_tidy(s[start:]))
    except json.JSONDecodeError as exc:
        detail = f"{exc.msg}（第 {exc.lineno} 行第 {exc.colno} 列）"
    raise JSONParseError(f"无法解析成 JSON：{detail}", raw=text or "")


def parse_json(text: str) -> dict:
    """兼容旧调用：只要对象，不关心尾部。"""
    return take_json(text)[0]


def _sum_usage(a: dict, b: dict) -> dict:
    return {k: a.get(k, 0) + b.get(k, 0) for k in ("prompt_tokens", "completion_tokens", "total_tokens")}


def ask_json(
    messages: list[dict],
    *,
    kind: str = "card",
    temperature: float | None = None,
    max_tokens: int | None = None,
    repair: bool = True,
) -> dict:
    """发请求并要求返回 JSON；解析失败时追加一轮「只输出 JSON」的修复请求。"""
    first = chat(messages, kind=kind, temperature=temperature, max_tokens=max_tokens)
    meta = {
        "model": first["model"],
        "ms": first["ms"],
        "usage": first["usage"],
        "attempts": first["attempts"],
        "repaired": False,
        "raw": first["content"],
        "finish_reason": first["finish_reason"],
    }

    data, tail = "", ""
    try:
        data, tail = take_json(first["content"])
    except JSONParseError as err:
        if not repair:
            raise JSONParseError(str(err), raw=first["content"], meta=meta) from err

        fix_messages = messages + [
            {"role": "assistant", "content": first["content"][:4000]},
            {
                "role": "user",
                "content": (
                    "上面的内容不是合法 JSON。请只输出修正后的 JSON 对象："
                    "整个回复只有一个对象，以 { 开始、以 } 结束，"
                    "之后不要写任何字符，字符串内部不要出现英文双引号（引用术语用「」）。"
                ),
            },
        ]
        second = chat(fix_messages, kind=kind, temperature=0.1, max_tokens=max_tokens)
        meta.update(
            {
                "ms": meta["ms"] + second["ms"],
                "repaired": True,
                "attempts": meta["attempts"] + second["attempts"],
                "raw": second["content"],
                "usage": _sum_usage(meta["usage"], second["usage"]),
                "finish_reason": second["finish_reason"],
            }
        )
        try:
            data, tail = take_json(second["content"])
        except JSONParseError as err2:
            raise JSONParseError(
                f"模型连续两次都没给出可解析的 JSON：{err2}",
                raw=second["content"] or first["content"],
                meta=meta,
            ) from err2

    if tail:
        meta["trailing"] = tail[:300]
    return {"data": data, "meta": meta}

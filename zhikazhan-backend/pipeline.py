"""知卡栈 · 业务编排

把「拼消息 → 调模型 → 校验 → 不合格再试一次」串起来。
app.py（HTTP 服务）和 test_prompts.py（命令行测试）都调用这里，保证两边行为一致。

四件事：
  generate_card  给材料，整理成一张卡
  make_quiz      根据卡片再出一道新题（每次自测都不一样）
  ask_card       回答追问；与卡片无关时给一句友好提示，不硬答
  grade_quiz     批改：选择题 100/0 由程序锁定，简答题按得分点给分
"""

from __future__ import annotations

import json

import config
import llm
import schema


# ------------------------------ 拼消息 ------------------------------

def card_messages(title: str, text: str, category: str = "") -> list[dict]:
    body = text.strip() or "（用户没有提供材料，请按教材级通识整理，不要编造具体出处。）"
    cat = category.strip()
    user = (
        f"知识点名称：{title.strip() or '（用户没有填写，请从材料中提炼）'}\n"
        f"用户选择的分类：{cat or '（没有选择，卡片会归入无分类，你不要替用户决定分类）'}\n"
        f"学习材料：\n{body}\n\n"
        "请严格按系统设定的结构输出 JSON。标签只写内容标签，不要写学科分类。"
    )
    return [
        {"role": "system", "content": config.prompt("system_card")},
        {"role": "user", "content": user},
    ]


def quiz_messages(
    card: dict, avoid: list[str] | None = None, want: str | None = None
) -> list[dict]:
    brief = {
        "title": card.get("title", ""),
        "lead": card.get("lead", ""),
        "blocks": card.get("blocks", []),
        "summary": card.get("summary", ""),
        "memo": card.get("memo", ""),
    }
    avoid = [a for a in (avoid or []) if a][-12:]
    avoid_text = "\n".join(f"- {a}" for a in avoid) if avoid else "（这是第一次出题）"

    if want == "input":
        want_text = "本次题型：简答题（type 必须是 \"input\"，不要给 options，要给 points）"
    elif want == "single":
        want_text = "本次题型：单项选择题（type 必须是 \"single\"，四个选项，不要给 points）"
    else:
        want_text = "本次题型：按系统设定的比例自己决定"

    user = (
        "当前卡片：\n"
        + json.dumps(brief, ensure_ascii=False, indent=2)
        + f"\n\n之前出过的题干（不要重复，换汤不换药也算重复）：\n{avoid_text}\n\n"
        + want_text
        + "\n\n请只出一道题，按系统设定的结构输出 JSON。"
    )
    return [
        {"role": "system", "content": config.prompt("system_quiz")},
        {"role": "user", "content": user},
    ]


def ask_messages(question: str, card: dict, history: list[dict] | None = None) -> list[dict]:
    brief = {
        "title": card.get("title", ""),
        "category": card.get("category", ""),
        "lead": card.get("lead", ""),
        "blocks": card.get("blocks", []),
        "summary": card.get("summary", ""),
        "memo": card.get("memo", ""),
        "quiz": card.get("quiz", {}),
    }
    history = history or []
    history_text = "（这是第一次提问）"
    if history:
        history_text = "\n".join(
            f"第 {i} 轮｜问：{h.get('q', '')}\n　　　答：{h.get('a', '')}"
            for i, h in enumerate(history[-3:], 1)
        )
    user = (
        "当前卡片：\n"
        + json.dumps(brief, ensure_ascii=False, indent=2)
        + f"\n\n最近几轮对话：\n{history_text}\n\n"
        + f"学生这次的问题：{question}\n\n"
        + "先判断这个问题与卡片是否有关，再按系统设定输出对应结构的 JSON。"
    )
    return [
        {"role": "system", "content": config.prompt("system_ask")},
        {"role": "user", "content": user},
    ]


def grade_messages(quiz: dict, answer: str, card_title: str = "") -> list[dict]:
    qtype = "single" if quiz.get("type") == "single" else "input"
    options = quiz.get("options") or []
    right = int(quiz.get("answerIndex", 0))

    if qtype == "single":
        try:
            picked = int(str(answer).strip())
        except (TypeError, ValueError):
            picked = -1
        correct = picked == right
        detail = (
            f"学生选择：第 {picked} 项「{options[picked] if 0 <= picked < len(options) else '无效选项'}」\n"
            f"正确项：第 {right} 项「{options[right] if 0 <= right < len(options) else ''}」\n"
            f"is_correct：{'true' if correct else 'false'}"
            f"（按选择题规则，学生应得 {'100' if correct else '0'} 分）"
        )
    else:
        detail = f"学生作答：{answer}"

    points = quiz.get("points") or []
    user = (
        f"cardTitle：{card_title or '（未提供）'}\n"
        f"题目类型：{qtype}\n"
        f"题干：{quiz.get('stem', '')}\n"
        + (f"选项：{json.dumps(options, ensure_ascii=False)}\n" if qtype == "single" else "")
        + (f"得分要点：{json.dumps(points, ensure_ascii=False)}\n" if points else "")
        + f"{detail}\n"
        f"参考答案：{quiz.get('reference', '')}\n\n"
        "请按系统设定的评分标准输出 JSON。"
    )
    return [
        {"role": "system", "content": config.prompt("system_grade")},
        {"role": "user", "content": user},
    ]


# ------------------------------ 公共重试 ------------------------------

_RETRY_JSON_HINT = (
    "上面的回复不是合法 JSON，或者 JSON 之外还多写了内容。请重新输出："
    "整个回复只有一个 JSON 对象，以 { 开始、以 } 结束，之后不要写任何字符；"
    "字符串内部不要出现英文双引号，需要引用术语时用「」；不要输出第二份 JSON。"
    "公式里的反斜杠要写两个（例如 $\\\\frac{a}{b}$）。"
)


def _trailing_note(tail: str) -> str:
    """区分「结尾多打了括号」和「后面又写了一段话」，报告里看得更清楚。"""
    t = (tail or "").strip()
    if t and set(t) <= set("}] ,;\n\r\t"):
        return f"模型在 JSON 结尾多打了「{t}」，已自动忽略"
    return "模型在 JSON 后多写了一段内容，已自动截断"


def _merge_usage(total: dict, part: dict) -> None:
    for key in total:
        total[key] += int(part.get(key, 0) or 0)


# ------------------------------ 生成 ------------------------------

def generate_card(
    title: str,
    text: str,
    category: str = "",
    *,
    temperature: float | None = None,
) -> dict:
    """生成一张卡；结构不合格时带着错误清单重试一次。"""
    messages = card_messages(title, text, category)

    errors: list[str] = []
    warnings: list[str] = []
    total_ms = 0
    total_usage = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
    rounds = 0
    repaired = False
    raw = ""

    def total_meta() -> dict:
        return {
            "model": config.MODEL,
            "ms": total_ms,
            "usage": total_usage,
            "rounds": rounds,
            "repaired": repaired,
        }

    for attempt in range(2):
        rounds += 1
        try:
            result = llm.ask_json(messages, kind="card", temperature=temperature)
        except llm.JSONParseError as err:
            raw = err.raw or raw
            total_ms += err.meta.get("ms", 0)
            repaired = repaired or err.meta.get("repaired", False)
            errors = [str(err)]
            if attempt == 0:
                messages = messages + [
                    {"role": "assistant", "content": raw[:4000]},
                    {"role": "user", "content": _RETRY_JSON_HINT},
                ]
                continue
            raise llm.LLMError(f"生成失败：{err}", raw=raw, meta=total_meta()) from err

        meta = result["meta"]
        raw = meta["raw"]
        total_ms += meta["ms"]
        _merge_usage(total_usage, meta["usage"])
        repaired = repaired or meta["repaired"]

        card, errors, warnings = schema.normalize_card(
            result["data"], title_hint=title, category_hint=category
        )
        if meta.get("trailing"):
            warnings = warnings + [_trailing_note(meta["trailing"])]
        if card and not errors:
            return {
                "card": card,
                "warnings": warnings,
                "raw": raw,
                "meta": {**total_meta(), "model": meta["model"]},
            }

        if attempt == 0:
            messages = messages + [
                {"role": "assistant", "content": raw[:4000]},
                {
                    "role": "user",
                    "content": "上一版有这些问题：" + "；".join(errors)
                    + "。请按系统设定重新输出一份完整 JSON，保留已经写对的内容，只修正问题。",
                },
            ]

    raise llm.LLMError(
        "模型连续两版都没通过结构校验：" + "；".join(errors), raw=raw, meta=total_meta()
    )


# ------------------------------ 出题 ------------------------------

def make_quiz(
    card: dict, avoid: list[str] | None = None, want: str | None = None
) -> dict:
    """每次自测都重新出一道题，避免用户记住上一次的答案。

    want：这次想要哪种题型（"single" / "input"）；不给就让模型按比例自己决定。
    """
    messages = quiz_messages(card, avoid, want)

    errors: list[str] = []
    warnings: list[str] = []
    raw = ""
    meta: dict = {}
    for attempt in range(2):
        try:
            result = llm.ask_json(messages, kind="quiz")
        except llm.JSONParseError as err:
            raw = err.raw or raw
            errors = [str(err)]
            if attempt == 0:
                messages = messages + [
                    {"role": "assistant", "content": raw[:3000]},
                    {"role": "user", "content": _RETRY_JSON_HINT},
                ]
                continue
            raise llm.LLMError(f"出题失败：{err}", raw=raw, meta=err.meta) from err

        raw = result["meta"]["raw"]
        meta = result["meta"]
        quiz, errors, warnings = schema.normalize_quiz(result["data"])
        if meta.get("trailing"):
            warnings = warnings + [_trailing_note(meta["trailing"])]
        if quiz and not errors:
            if want and quiz.get("type") != want:
                label = "简答题" if want == "input" else "选择题"
                if attempt == 0:
                    errors = [f"题型不对，这次要求出{label}"]
                else:
                    warnings = warnings + [
                        f"这次本想出{label}，模型还是给了别的题型，已按它给的收下"
                    ]
                    return {"quiz": quiz, "warnings": warnings, "raw": raw, "meta": meta}
            else:
                return {"quiz": quiz, "warnings": warnings, "raw": raw, "meta": meta}
        if attempt == 0:
            messages = messages + [
                {"role": "assistant", "content": raw[:3000]},
                {
                    "role": "user",
                    "content": "上一版有这些问题：" + "；".join(errors)
                    + "。请换一道题，按系统设定重新输出 JSON。",
                },
            ]

    raise llm.LLMError("出题连续两版都不合格：" + "；".join(errors), raw=raw, meta=meta)


# ------------------------------ 追问 ------------------------------

def ask_card(question: str, card: dict, history: list[dict] | None = None) -> dict:
    """基于当前卡片回答追问；离题时只回一句提示。"""
    messages = ask_messages(question, card, history)

    errors: list[str] = []
    warnings: list[str] = []
    raw = ""
    meta: dict = {}
    for attempt in range(2):
        try:
            result = llm.ask_json(messages, kind="ask")
        except llm.JSONParseError as err:
            raw = err.raw or raw
            errors = [str(err)]
            if attempt == 0:
                messages = messages + [
                    {"role": "assistant", "content": raw[:3000]},
                    {"role": "user", "content": _RETRY_JSON_HINT},
                ]
                continue
            raise llm.LLMError(f"追问失败：{err}", raw=raw, meta=err.meta) from err

        raw = result["meta"]["raw"]
        meta = result["meta"]
        data, errors, warnings = schema.normalize_ask(result["data"])
        if meta.get("trailing"):
            warnings = warnings + [_trailing_note(meta["trailing"])]
        if data and not errors:
            out = {
                "off_topic": bool(data.get("off_topic")),
                "warnings": warnings,
                "raw": raw,
                "meta": meta,
            }
            if out["off_topic"]:
                out["reply"] = data["reply"]
            else:
                out["segments"] = data["segments"]
            return out
        if attempt == 0:
            messages = messages + [
                {"role": "assistant", "content": raw[:3000]},
                {
                    "role": "user",
                    "content": "上一版有这些问题：" + "；".join(errors)
                    + "。请重新输出合法 JSON。",
                },
            ]

    raise llm.LLMError("追问连续两版都不合格：" + "；".join(errors), raw=raw, meta=meta)


# ------------------------------ 批改 ------------------------------

def _fallback_single(quiz: dict, answer: str, note: str) -> dict:
    """模型调不通时的兜底：选择题本来就不需要模型判对错。"""
    options = quiz.get("options") or []
    right = int(quiz.get("answerIndex", 0) or 0)
    try:
        picked = int(str(answer).strip())
    except (TypeError, ValueError):
        picked = -1
    correct = picked == right
    chosen = options[picked] if 0 <= picked < len(options) else "（无效选项）"
    right_text = options[right] if 0 <= right < len(options) else ""
    feedback = (
        "选对了，关键是能说清另外三项错在哪。"
        if correct
        else f"你选的是「{chosen}」，正确项是「{right_text}」。{quiz.get('reference', '')}"
    )
    return {
        "grade": {
            "score": 100 if correct else 0,
            "verdict": "答得扎实" if correct else "需要复习",
            "feedback": feedback[:140],
            "hit": [],
            "miss": [],
        },
        "warnings": [note],
        "raw": "",
        "meta": {},
    }


def grade_quiz(quiz: dict, answer: str, card_title: str = "") -> dict:
    """批改自测题。单选题的分数由程序判定（100 / 0），模型只写诊断。"""
    messages = grade_messages(quiz, answer, card_title)
    is_correct = None
    if quiz.get("type") == "single":
        try:
            is_correct = int(str(answer).strip()) == int(quiz.get("answerIndex", 0))
        except (TypeError, ValueError):
            is_correct = False

    errors: list[str] = []
    warnings: list[str] = []
    raw = ""
    meta: dict = {}
    for attempt in range(2):
        try:
            result = llm.ask_json(messages, kind="grade")
        except llm.JSONParseError as err:
            raw = err.raw or raw
            errors = [str(err)]
            if attempt == 0:
                messages = messages + [
                    {"role": "assistant", "content": raw[:2000]},
                    {"role": "user", "content": _RETRY_JSON_HINT},
                ]
                continue
            if is_correct is not None:
                return _fallback_single(quiz, answer, "模型输出异常，已按程序判分")
            raise llm.LLMError(f"批改失败：{err}", raw=raw, meta=err.meta) from err
        except llm.LLMError as err:
            if is_correct is not None:
                return _fallback_single(quiz, answer, f"模型暂时不可用，已按程序判分（{err}）")
            raise

        raw = result["meta"]["raw"]
        meta = result["meta"]
        data, errors, warnings = schema.normalize_grade(result["data"], is_correct=is_correct)
        if meta.get("trailing"):
            warnings = warnings + [_trailing_note(meta["trailing"])]
        if data and not errors:
            return {
                "grade": data,
                "warnings": warnings,
                "raw": raw,
                "meta": meta,
            }
        if attempt == 0:
            messages = messages + [
                {"role": "assistant", "content": raw[:2000]},
                {
                    "role": "user",
                    "content": "上一版有这些问题：" + "；".join(errors) + "。请按要求重新输出 JSON。",
                },
            ]

    if is_correct is not None:
        return _fallback_single(quiz, answer, "模型两版都不合格，已按程序判分")
    raise llm.LLMError("批改连续两版都不合格：" + "；".join(errors), raw=raw, meta=meta)


def health() -> dict:
    return {
        "ok": True,
        "model": config.MODEL,
        "base_url": config.BASE_URL,
        "json_mode": config.JSON_MODE,
        "key_loaded": config.has_key(),
        "frontend": str(config.FRONTEND_DIR),
    }


__all__ = [
    "card_messages",
    "quiz_messages",
    "ask_messages",
    "grade_messages",
    "generate_card",
    "make_quiz",
    "ask_card",
    "grade_quiz",
    "health",
]

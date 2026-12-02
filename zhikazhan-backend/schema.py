"""知卡栈 · 输出结构校验

模型再听话也会漂：字段名写错、选项少一个、answerIndex 越界、公式里的反斜杠被 JSON 吃掉。
这里把「能救的」修掉，把「救不了的」记成 error 让上游重试一次。
校验结果不直接给前端看，但会写进测试报告，是提示词迭代的依据。

另外提供 input_sanity()：明显无意义的输入（12345asdaa、纯符号、键盘乱敲）
在调用模型之前就被拦下来，不浪费 token。
"""

from __future__ import annotations

import re
from typing import Any

# 预置学科分类：这些词属于「分类」，不应该出现在内容标签里，也不是模型该输出的东西
DISCIPLINES = [
    "大模型基础",
    "深度学习",
    "提示工程",
    "知识增强",
    "智能体",
    "多模态",
    "评估与安全",
    "计算机核心",
    "通用理科",
    "文科类",
]

VERDICTS = ["答得扎实", "基本正确", "需要复习", "跑题了"]

OPTION_PREFIX = re.compile(r"^\s*(?:[（(]?[A-Da-d][）)．.、:：])\s*")

# JSON 里 \t \f \b \v 是合法转义，模型写 LaTeX 时会被吃掉，变成控制字符。
# 只在该字段确实含公式（有 $）时才还原，避免误伤正常文本。
_MATH_CTRL = {
    "\t": "\\t",
    "\x0b": "\\v",
    "\x0c": "\\f",
    "\x08": "\\b",
}


def _text(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    s = value
    if "$" in s:
        for ch, rep in _MATH_CTRL.items():
            s = s.replace(ch, rep)
    return s.strip()


def _length(value: str) -> int:
    """中文按字数，英文按字符数，空格不计。"""
    return len(re.sub(r"\s+", "", value))


def _clean_option(value: Any) -> str:
    s = _text(value)
    s = OPTION_PREFIX.sub("", s)  # 去掉模型擅自加的 A. / (B) 前缀
    return s.strip()


def _as_answer_index(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, str) and value.strip().lstrip("-").isdigit():
        return int(value.strip())
    return None


def _str_list(value: Any, limit: int = 4, each: int = 40) -> list[str]:
    if isinstance(value, str):
        value = [value]
    if not isinstance(value, list):
        return []
    out: list[str] = []
    for item in value:
        t = _text(item)[:each]
        if t and t not in out:
            out.append(t)
    return out[:limit]


# ------------------------------ 输入体检 ------------------------------

def input_sanity(title: str, text: str = "") -> tuple[bool, str]:
    """判断用户在「知识点名称」里写的东西像不像一个知识点。

    返回 (可疑, 一句给用户看的话)。可疑时调用方应直接提示，不要请求模型。
    有材料时从宽：粘贴了讲义但标题随手写，仍然允许生成。
    """
    s = (title or "").strip()
    body = (text or "").strip()
    if not s:
        return False, ""
    plain = re.sub(r"\s+", "", s)

    if len(plain) < 2 and not re.search(r"[\u4e00-\u9fff]", plain):
        return True, "这个名称太短了，写完整一点更容易生成准确的卡片。"

    cjk = len(re.findall(r"[\u4e00-\u9fff]", plain))
    # 中文只要有一个字就算正常（「熵」「导数」这类也合法）
    if cjk >= 1:
        return False, ""

    letters = re.findall(r"[A-Za-z]", plain)
    digits = re.findall(r"\d", plain)
    low = "".join(letters).lower()

    if body and len(body) >= 30:
        # 有足够材料，模型能自己提炼，不拦
        return False, ""

    if not letters:
        return True, "这里只有数字或符号。写一个概念名，或者把材料贴在下面的文本框里。"

    if re.search(r"[bcdfghjklmnpqrstvwxz]{5,}", low):
        return True, "这串字母看起来不像一个术语。确认一下拼写，或换成中文概念名。"
    if len(digits) >= 2 and len(letters) >= 2 and len(plain) <= 14:
        return True, "这看起来是随手敲的字符，不是一个知识点。换成「知识点名称」再试一次。"
    if re.search(r"(.)\1{2,}", plain):
        return True, "这串字符重复得不像一个术语，确认一下是不是输错了。"
    if len(low) > 3 and len(set(re.findall(r"[aeiou]", low))) < 2:
        return True, "这串字母拼不出一个单词。如果它确实是术语，可以补上材料，模型会按材料整理。"
    return False, ""


# ------------------------------ 题目 ------------------------------

def _parse_quiz(raw: Any, errors: list[str], warnings: list[str]) -> dict:
    """校验并整理一道题：单选（4 选项 + 0 起始下标）或简答（参考答案 + 得分要点）。"""
    if not isinstance(raw, dict):
        errors.append("缺少 quiz")
        return {}

    qtype = _text(raw.get("type")).lower()
    if qtype not in ("single", "input"):
        qtype = "single" if raw.get("options") else "input"
        warnings.append(f"quiz.type 无法识别，按 {qtype} 处理")

    stem = _text(raw.get("stem"))
    reference = _text(raw.get("reference"))
    if not stem:
        errors.append("quiz 缺少题干 stem")
    if not reference:
        errors.append("quiz 缺少参考答案 reference")

    quiz: dict = {"type": qtype, "stem": stem, "reference": reference}

    if qtype == "single":
        raw_options = raw.get("options")
        options = (
            [_clean_option(x) for x in raw_options if _clean_option(x)]
            if isinstance(raw_options, list)
            else []
        )
        if len(options) != 4:
            warnings.append(f"选项有 {len(options)} 个，应为 4 个")
        if len(options) < 2:
            errors.append("单选题选项少于 2 个")
        deduped: list[str] = []
        for opt in options:
            if opt not in deduped:
                deduped.append(opt)
            else:
                warnings.append(f"选项重复：{opt}")
        options = deduped

        idx = _as_answer_index(raw.get("answerIndex"))
        if idx is None:
            errors.append("answerIndex 不是整数")
            idx = 0
        if not (0 <= idx < len(options)):
            if 1 <= idx <= len(options):
                warnings.append(f"answerIndex={idx} 越界，疑似从 1 开始计数，已按 {idx - 1} 处理")
                idx -= 1
            else:
                warnings.append(f"answerIndex={idx} 越界，已钳到 0")
                idx = 0
        quiz["options"] = options
        quiz["answerIndex"] = idx
        if options and _length(options[idx]) > 80:
            warnings.append("正确选项偏长，可能被写成了句子")
    else:
        points = _str_list(raw.get("points"), limit=4, each=30)
        if len(points) < 2:
            warnings.append(f"简答题得分要点只有 {len(points)} 条，建议 3–4 条")
        if points:
            quiz["points"] = points

    return quiz


def normalize_quiz(data: Any) -> tuple[dict | None, list[str], list[str]]:
    """单独出题接口的校验（/api/quiz）。"""
    errors: list[str] = []
    warnings: list[str] = []
    obj = data.get("quiz") if isinstance(data, dict) and isinstance(data.get("quiz"), dict) else data
    quiz = _parse_quiz(obj, errors, warnings)
    return (quiz or None), errors, warnings


# ------------------------------ 卡片 ------------------------------

def normalize_card(
    data: Any,
    *,
    title_hint: str = "",
    category_hint: str = "",
    tags_hint: list[str] | None = None,
) -> tuple[dict | None, list[str], list[str]]:
    """把模型输出整理成前端可直接渲染的卡片。

    - 分类（category）由用户在界面上选，不由模型决定；没选就是空字符串＝无分类
    - 标签（tags）是模型按内容给的具体概念，学科名不允许混进来
    返回 (card, errors, warnings)。errors 非空时 pipeline 会带着错误信息重试一次。
    """
    errors: list[str] = []
    warnings: list[str] = []

    obj = data
    if isinstance(obj, dict) and isinstance(obj.get("card"), dict):
        obj = obj["card"]
    if not isinstance(obj, dict):
        return None, ["顶层不是 JSON 对象"], warnings

    category = _text(category_hint)[:12]
    if not category and tags_hint:
        # 兼容旧调用：第一个值当作分类
        first = _text(tags_hint[0])[:12]
        category = first if first in DISCIPLINES else ""

    title = _text(obj.get("title")) or title_hint.strip() or "未命名卡片"
    if _length(title) > 24:
        warnings.append(f"title 偏长（{_length(title)} 字）")

    lead = _text(obj.get("lead"))
    if not lead:
        errors.append("缺少 lead")
    elif _length(lead) < 40:
        warnings.append(f"lead 偏短（{_length(lead)} 字）")
    elif _length(lead) > 140:
        warnings.append(f"lead 偏长（{_length(lead)} 字）")

    # ------------------------------ tags ------------------------------
    model_tags = obj.get("tags")
    if isinstance(model_tags, str):
        model_tags = [model_tags]
    if not isinstance(model_tags, list):
        model_tags = []

    tags: list[str] = []
    for raw in model_tags:
        t = _text(raw).lstrip("#").strip()
        if not t or t == category or t == title:
            continue
        if t in DISCIPLINES:
            warnings.append(f"标签「{t}」是学科分类，已忽略")
            continue
        if t not in tags:
            tags.append(t)
    if len(tags) > 4:
        warnings.append(f"标签超过 4 个（{len(tags)} 个），已截断")
        tags = tags[:4]
    if not tags:
        warnings.append("模型没有给出内容标签")

    # ------------------------------ blocks ------------------------------
    raw_blocks = obj.get("blocks")
    if not isinstance(raw_blocks, list) or not raw_blocks:
        errors.append("缺少 blocks")
        raw_blocks = []

    blocks: list[dict] = []
    for i, raw in enumerate(raw_blocks, 1):
        if not isinstance(raw, dict):
            errors.append(f"第 {i} 段不是对象")
            continue
        label = _text(raw.get("label")) or "要点"
        q = _text(raw.get("q"))
        if not q:
            q = label + "？"
            warnings.append(f"第 {i} 段缺少提问 q，已用 label 兜底")

        text = _text(raw.get("text"))
        items = raw.get("list")
        if isinstance(items, str):
            items = [items]
        if isinstance(items, list):
            items = [_text(x) for x in items if _text(x)]
        else:
            items = []

        if text and items:
            warnings.append(f"第 {i} 段同时给了 text 和 list，保留 text")
            items = []
        if not text and not items:
            errors.append(f"第 {i} 段既没有 text 也没有 list")
            continue
        if text and _length(text) > 260:
            warnings.append(f"第 {i} 段正文偏长（{_length(text)} 字）")
        if items and not (2 <= len(items) <= 5):
            warnings.append(f"第 {i} 段列表有 {len(items)} 条，建议 3–4 条")

        block = {"id": f"b{i}", "label": label, "q": q}
        if items:
            block["list"] = items
        else:
            block["text"] = text
        blocks.append(block)

    if len(blocks) < 3:
        errors.append(f"blocks 只有 {len(blocks)} 段，至少 3 段")
    labels = [b["label"] for b in blocks]
    if not any("易错" in x for x in labels):
        warnings.append("没有「易错点」段落，详情页的易错样式会用不上")

    # ------------------------------ summary ------------------------------
    summary = _text(obj.get("summary"))
    memo = _text(obj.get("memo"))
    if not summary:
        errors.append("缺少 summary")
    elif _length(summary) > 190:
        warnings.append(f"summary 偏长（{_length(summary)} 字）")
    if not memo:
        errors.append("缺少 memo")
    elif _length(memo) > 44:
        warnings.append(f"memo 偏长（{_length(memo)} 字）")

    # ------------------------------ quiz ------------------------------
    quiz = _parse_quiz(obj.get("quiz"), errors, warnings)

    card = {
        "title": title,
        "category": category,
        "channel": category,  # 兼容旧字段
        "tags": tags,
        "lead": lead,
        "blocks": blocks,
        "summary": summary,
        "memo": memo,
        "quiz": quiz,
        "placeholder": False,
        "derived": False,
    }
    return card, errors, warnings


# ------------------------------ 追问 ------------------------------

def normalize_ask(data: Any) -> tuple[dict | None, list[str], list[str]]:
    """追问有两种合法返回：

    - 与卡片有关：{"segments": [直接回答 / 举例说明 / 一句话总结]}
    - 与卡片无关：{"on_topic": false, "reply": "一句友好提示"}
    """
    errors: list[str] = []
    warnings: list[str] = []

    obj = data if isinstance(data, dict) else {}

    # 离题分支：模型明确说无关，给一句提示就够了
    if obj.get("on_topic") is False:
        reply = _text(obj.get("reply")) or _text(obj.get("text")) or _text(obj.get("message"))
        if not reply:
            return None, ["离题回复缺少 reply"], warnings
        if _length(reply) > 120:
            warnings.append(f"离题提示偏长（{_length(reply)} 字）")
        return {"off_topic": True, "reply": reply}, errors, warnings

    segments = obj.get("segments")
    if not isinstance(segments, list):
        # 有的模型会漏掉 on_topic，只给一句 reply；当成离题处理，比报错友好
        reply = _text(obj.get("reply"))
        if reply:
            return {"off_topic": True, "reply": reply}, errors, warnings
        return None, ["缺少 segments 数组"], warnings

    wanted = ["直接回答", "举例说明", "一句话总结"]
    clean: list[dict] = []
    for i, raw in enumerate(segments[:3]):
        if not isinstance(raw, dict):
            errors.append(f"第 {i + 1} 段不是对象")
            continue
        text = _text(raw.get("text"))
        if not text:
            errors.append(f"第 {i + 1} 段没有正文")
            continue
        tag = _text(raw.get("tag"))
        if tag != wanted[i]:
            warnings.append(f"第 {i + 1} 段 tag 是「{tag}」，已改成「{wanted[i]}」")
        clean.append({"tag": wanted[i], "text": text})

    if len(clean) < 3:
        errors.append(f"只有 {len(clean)} 段，需要 3 段")

    for seg in clean:
        n = _length(seg["text"])
        if seg["tag"] == "一句话总结" and n > 50:
            warnings.append(f"一句话总结偏长（{n} 字）")
        elif seg["tag"] != "一句话总结" and not (40 <= n <= 260):
            warnings.append(f"{seg['tag']}共 {n} 字，建议 80–160 字")

    return {"off_topic": False, "segments": clean}, errors, warnings


# ------------------------------ 批改 ------------------------------

def normalize_grade(
    data: Any,
    *,
    is_correct: bool | None = None,
) -> tuple[dict | None, list[str], list[str]]:
    """批改结果。

    is_correct 不为 None 时是单选题：分数由程序锁死为 100 / 0，模型只写诊断。
    简答题：分数由模型按得分点给出，同时要求 hit / miss 两条清单解释这个分数。
    """
    errors: list[str] = []
    warnings: list[str] = []

    obj = data if isinstance(data, dict) else {}
    raw_score = obj.get("score")
    try:
        score = int(round(float(raw_score)))
    except (TypeError, ValueError):
        errors.append("score 不是数字")
        score = 0
    score = max(0, min(100, score))

    verdict = _text(obj.get("verdict"))
    if verdict not in VERDICTS:
        if verdict:
            warnings.append(f"verdict 不在允许值里（{verdict}）")
        verdict = "答得扎实" if score >= 85 else "基本正确" if score >= 70 else "需要复习" if score >= 40 else "跑题了"

    feedback = _text(obj.get("feedback"))
    if not feedback:
        errors.append("feedback 为空")
    elif _length(feedback) > 140:
        warnings.append(f"feedback 偏长（{_length(feedback)} 字）")

    hit = _str_list(obj.get("hit"), limit=4, each=30)
    miss = _str_list(obj.get("miss"), limit=4, each=30)

    if is_correct is not None:
        # 选择题有唯一答案：对 100，错 0。没有部分分。
        score = 100 if is_correct else 0
        verdict = "答得扎实" if is_correct else "需要复习"
        if 0 < int(round(float(raw_score or 0))) < 100:
            warnings.append(f"模型给了 {raw_score} 分，已按选择题规则锁定为 {score}")
        hit = [] if is_correct else hit

    return (
        {"score": score, "verdict": verdict, "feedback": feedback, "hit": hit, "miss": miss},
        errors,
        warnings,
    )

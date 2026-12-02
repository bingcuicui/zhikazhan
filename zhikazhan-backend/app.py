"""知卡栈 · 本地服务

一条命令同时做两件事：
  1. 提供 /api/generate、/api/ask、/api/grade 三个接口
  2. 把 ../zhikazhan-frontend 当静态站点托管，页面与接口同源，不用处理跨域

运行：python app.py
打开：http://127.0.0.1:8000/
"""

from __future__ import annotations

import sys

from flask import Flask, jsonify, request, send_from_directory

import config
import llm
import pipeline
import schema

app = Flask(__name__, static_folder=str(config.FRONTEND_DIR), static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 2 * 1024 * 1024  # 2 MB，够放一节课的讲义
app.json.ensure_ascii = False


# ---------------------------------- 通用 ----------------------------------

@app.after_request
def add_headers(resp):
    # 允许用 file:// 直接打开页面时也能调本地服务；生产环境应收窄来源
    resp.headers["Access-Control-Allow-Origin"] = "*"
    resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
    resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    if request.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.route("/api/<path:_any>", methods=["OPTIONS"])
def preflight(_any):
    return ("", 204)


def fail(message: str, status: int = 400):
    return jsonify({"ok": False, "error": message}), status


def body() -> dict:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def clean_name(raw, limit: int = 12) -> str:
    return str(raw or "").strip()[:limit]


def clean_list(raw, limit: int = 12) -> list[str]:
    if isinstance(raw, str):
        raw = [raw]
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    for item in raw:
        t = str(item).strip()[:80]
        if t and t not in out:
            out.append(t)
    return out[:limit]


# ---------------------------------- 接口 ----------------------------------

@app.get("/api/health")
def health():
    info = pipeline.health()
    if not info["key_loaded"]:
        info["hint"] = "还没有读到 DEEPSEEK_API_KEY，请编辑 zhikazhan-backend/.env"
    return jsonify(info)


@app.post("/api/generate")
def generate():
    data = body()
    title = str(data.get("title") or "").strip()[:80]
    text = str(data.get("text") or "").strip()[: config.MAX_INPUT_CHARS]
    category = clean_name(data.get("category") or data.get("channel"))

    if not title and not text:
        return fail("请至少填写知识点名称，或粘贴一段学习材料。")

    # 明显无意义的输入在调模型之前就拦下来，省一次调用，也省得生成一张废卡
    suspicious, hint = schema.input_sanity(title, text)
    if suspicious:
        return fail(hint)

    try:
        result = pipeline.generate_card(title, text, category)
    except llm.LLMError as err:
        return fail(str(err), 502)
    except Exception as err:  # noqa: BLE001
        app.logger.exception("generate failed")
        return fail(f"服务端出错：{type(err).__name__}", 500)

    return jsonify(
        {
            "ok": True,
            "card": result["card"],
            "meta": result["meta"],
            "warnings": result["warnings"],
        }
    )


@app.post("/api/quiz")
def quiz():
    data = body()
    card = data.get("card")
    avoid = clean_list(data.get("avoid"))

    if not isinstance(card, dict) or not card.get("title"):
        return fail("缺少卡片内容，没法出题。")
    if not card.get("blocks"):
        return fail("这张卡还没有正文，先补内容再自测。")

    # 题型轮换：每 4 次里有 1 次出简答，其余出选择题（简答占比低，但一定会出现）
    want = "input" if len(avoid) % 4 == 3 else "single"

    try:
        result = pipeline.make_quiz(card, avoid, want)
    except llm.LLMError as err:
        return fail(str(err), 502)
    except Exception as err:  # noqa: BLE001
        app.logger.exception("quiz failed")
        return fail(f"服务端出错：{type(err).__name__}", 500)

    meta = dict(result["meta"])
    meta["want"] = want
    return jsonify(
        {
            "ok": True,
            "quiz": result["quiz"],
            "warnings": result.get("warnings") or [],
            "meta": meta,
        }
    )



@app.post("/api/ask")
def ask():
    data = body()
    question = str(data.get("question") or "").strip()[:500]
    card = data.get("card")
    history = data.get("history") if isinstance(data.get("history"), list) else []

    if not question:
        return fail("问题不能为空。")
    if not isinstance(card, dict) or not card.get("title"):
        return fail("缺少卡片上下文。")

    try:
        result = pipeline.ask_card(question, card, history)
    except llm.LLMError as err:
        return fail(str(err), 502)
    except Exception as err:  # noqa: BLE001
        app.logger.exception("ask failed")
        return fail(f"服务端出错：{type(err).__name__}", 500)

    payload = {
        "ok": True,
        "off_topic": bool(result.get("off_topic")),
        "meta": result["meta"],
    }
    if payload["off_topic"]:
        payload["reply"] = result["reply"]
    else:
        payload["segments"] = result["segments"]
    return jsonify(payload)


@app.post("/api/grade")
def grade():
    data = body()
    quiz = data.get("quiz")
    answer = data.get("answer")
    title = str(data.get("cardTitle") or "").strip()[:80]

    if not isinstance(quiz, dict) or not quiz.get("stem"):
        return fail("缺少题目信息。")
    if answer is None or str(answer).strip() == "":
        return fail("答案不能为空。")

    try:
        result = pipeline.grade_quiz(quiz, str(answer), title)
    except llm.LLMError as err:
        return fail(str(err), 502)
    except Exception as err:  # noqa: BLE001
        app.logger.exception("grade failed")
        return fail(f"服务端出错：{type(err).__name__}", 500)

    return jsonify({"ok": True, **result["grade"], "meta": result["meta"]})


# ---------------------------------- 静态页 ----------------------------------

@app.get("/")
def index():
    return send_from_directory(str(config.FRONTEND_DIR), "index.html")


@app.errorhandler(404)
def not_found(_err):
    if request.path.startswith("/api/"):
        return fail("接口不存在。", 404)
    return send_from_directory(str(config.FRONTEND_DIR), "404.html") if (
        config.FRONTEND_DIR / "404.html"
    ).exists() else ("页面不存在", 404)


@app.errorhandler(413)
def too_large(_err):
    return fail("材料太长了，请分两次整理。", 413)


def banner() -> None:
    print("=" * 58)
    print("  知卡栈 · 本地服务")
    print(f"  模型      {config.MODEL}  ({config.BASE_URL})")
    print(f"  JSON 模式 {'开' if config.JSON_MODE else '关'}")
    print(f"  密钥      {'已读取' if config.has_key() else '未读取（编辑 .env）'}")
    print(f"  前端目录  {config.FRONTEND_DIR}")
    print(f"  打开      http://{config.HOST}:{config.PORT}/")
    print("=" * 58)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    banner()
    app.run(host=config.HOST, port=config.PORT, debug=False, threaded=True)

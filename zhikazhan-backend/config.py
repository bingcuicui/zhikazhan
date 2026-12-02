"""知卡栈 · 后端配置

所有可变项都从同目录的 .env 读取，代码里不出现任何真实密钥。
.env 已被 .gitignore 忽略，交作业时不要把它打包进去。
"""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def load_env(path: Path) -> None:
    """极简 .env 读取：KEY=VALUE，忽略空行与 # 注释。

    不引入 python-dotenv，少一个依赖；已存在的环境变量优先，方便临时覆盖。
    """
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        os.environ.setdefault(key, value)


load_env(ROOT / ".env")


def _flag(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() not in ("0", "false", "no", "off", "")


def _num(name: str, default: float, cast=float):
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        return default
    try:
        return cast(raw.strip())
    except ValueError:
        return default


# ---------------------------------- 模型 ----------------------------------

API_KEY = os.getenv("DEEPSEEK_API_KEY", "").strip()
BASE_URL = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com").rstrip("/")
MODEL = os.getenv("DEEPSEEK_MODEL", "deepseek-chat").strip()

# DeepSeek 的 JSON 模式：response_format={"type": "json_object"}
# 若换成不支持该参数的模型，把 .env 里的 JSON_MODE 改成 false
JSON_MODE = _flag("JSON_MODE", True)

TIMEOUT = _num("TIMEOUT", 90.0, float)
RETRIES = int(_num("RETRIES", 3, int))

# 温度：生成卡片要稳定但不呆板；追问可以松一点；出题要有点变化；批改要尽量稳
TEMPERATURE = {
    "card": _num("TEMP_CARD", 0.6, float),
    "ask": _num("TEMP_ASK", 0.7, float),
    "quiz": _num("TEMP_QUIZ", 0.85, float),
    "grade": _num("TEMP_GRADE", 0.2, float),
}

MAX_TOKENS = {
    "card": int(_num("TOKENS_CARD", 2000, int)),
    "ask": int(_num("TOKENS_ASK", 1200, int)),
    "quiz": int(_num("TOKENS_QUIZ", 1000, int)),
    "grade": int(_num("TOKENS_GRADE", 800, int)),
}

# ---------------------------------- 路径 ----------------------------------

PROMPT_DIR = ROOT / "prompts"
RUNS_DIR = ROOT / "runs"
TESTDATA = ROOT / "testdata" / "cases.json"

# 后端顺带托管前端，页面与接口同源，省掉跨域问题
FRONTEND_DIR = ROOT.parent / "zhikazhan-frontend"

HOST = os.getenv("HOST", "127.0.0.1").strip()
PORT = int(_num("PORT", 8000, int))

# 单次请求最多接收的材料长度（前端限制 4000，这里留一点余量）
MAX_INPUT_CHARS = int(_num("MAX_INPUT_CHARS", 6000, int))


def prompt(name: str) -> str:
    """按名字读取提示词文件，每次调用都重读，改完不用重启服务。"""
    return (PROMPT_DIR / f"{name}.md").read_text(encoding="utf-8")


def has_key() -> bool:
    """粗略判断是否填了真 key：sk- 开头、长度够、不是占位中文。"""
    return (
        API_KEY.startswith("sk-")
        and len(API_KEY) >= 20
        and API_KEY.isascii()
    )

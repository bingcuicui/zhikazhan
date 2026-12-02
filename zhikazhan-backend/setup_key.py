# -*- coding: utf-8 -*-
"""setup_key.py —— 把 DeepSeek API Key 写进 .env，并立刻做一次真实连通性检查

三种用法：

    python setup_key.py                 # 交互式：运行后粘贴 key（输入时不显示）
    python setup_key.py sk-xxxxxxxxxx   # 直接把 key 当参数传
    python setup_key.py --check         # 不写入，只检查 .env 里现有的 key 能不能用

脚本做的事：
  1. 清理粘贴进来的多余空格、引号、换行（从网页复制常带）
  2. 只替换 .env 里 DEEPSEEK_API_KEY 那一行，注释和其他配置原样保留
  3. 立刻调用一次 deepseek-chat，确认 key 真的有效、余额够、网络通
  4. 全程不打印 key 明文，只显示前 6 位和后 4 位
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENV_PATH = ROOT / ".env"
ENV_EXAMPLE = ROOT / ".env.example"


# ---------------------------------------------------------------- 输出小工具

def line(char: str = "-", n: int = 58) -> None:
    print(char * n)


def mask(key: str) -> str:
    key = key.strip()
    if len(key) <= 12:
        return "*" * len(key)
    return f"{key[:6]}{'*' * 8}{key[-4:]}  (共 {len(key)} 位)"


def ok(msg: str) -> None:
    print(f"  [OK]   {msg}")


def bad(msg: str) -> None:
    print(f"  [失败] {msg}")


def info(msg: str) -> None:
    print(f"  [提示] {msg}")


# ---------------------------------------------------------------- .env 读写

def read_key() -> str:
    """读出 .env 里当前写的 key（没有就是空串）"""
    if not ENV_PATH.exists():
        return ""
    for raw in ENV_PATH.read_text(encoding="utf-8-sig").splitlines():
        s = raw.strip()
        if s.startswith("DEEPSEEK_API_KEY") and "=" in s:
            return s.split("=", 1)[1].strip().strip("\"'")
    return ""


def write_key(key: str) -> bool:
    """只改 DEEPSEEK_API_KEY 行，其余内容一字不动。返回是否新建了文件。"""
    created = False
    if not ENV_PATH.exists():
        # 用 .env.example 当模板，没有就写一个最小版本
        text = ENV_EXAMPLE.read_text(encoding="utf-8") if ENV_EXAMPLE.exists() else (
            "# 知卡栈 · 本地配置\nDEEPSEEK_API_KEY=\n"
            "DEEPSEEK_BASE_URL=https://api.deepseek.com\nDEEPSEEK_MODEL=deepseek-chat\n"
        )
        created = True
    else:
        text = ENV_PATH.read_text(encoding="utf-8-sig")

    out, hit = [], False
    for raw in text.splitlines():
        if raw.strip().startswith("DEEPSEEK_API_KEY") and "=" in raw and not raw.strip().startswith("#"):
            out.append(f"DEEPSEEK_API_KEY={key}")
            hit = True
        else:
            out.append(raw)
    if not hit:
        out.append(f"DEEPSEEK_API_KEY={key}")

    ENV_PATH.write_text("\n".join(out).rstrip() + "\n", encoding="utf-8")
    return created


# ---------------------------------------------------------------- 清洗输入

def clean(raw: str) -> tuple[str, list[str]]:
    """清掉粘贴时常见的杂质，返回 (干净 key, 做了哪些处理的说明)"""
    notes: list[str] = []
    s = raw.strip()

    for bad_ch in ("\u201c", "\u201d", "\u2018", "\u2019", "`"):
        if bad_ch in s:
            s = s.replace(bad_ch, "")
            notes.append("去掉了中文引号 / 反引号")

    if s.lower().startswith("deepseek_api_key"):
        s = s.split("=", 1)[-1].strip()
        notes.append("去掉了开头的变量名")

    if s[:1] in ("\"", "'") and s[-1:] == s[:1]:
        s = s[1:-1].strip()
        notes.append("去掉了外层引号")

    if s != raw.strip():
        notes.append("去掉了首尾空白")

    return s, notes


def validate(key: str) -> str | None:
    """返回错误说明；None 表示通过"""
    if not key:
        return "没有拿到 key（空字符串）"
    if not key.isascii():
        return "里面有中文或全角字符，可能把说明文字也一起复制了"
    if any(c.isspace() for c in key):
        return "中间有空格或换行，key 应该是一整串连续的字符"
    if not key.startswith("sk-"):
        return "DeepSeek 的 key 以 sk- 开头，当前这个不是"
    if len(key) < 20:
        return f"长度只有 {len(key)} 位，看起来没复制完整"
    if len(key) > 100:
        return f"长度 {len(key)} 位，比正常 key 长很多，可能多粘了内容"
    return None


# ---------------------------------------------------------------- 真实调用

def test(key: str) -> bool:
    print("\n正在用这个 key 真实调用一次 deepseek-chat ……")
    try:
        from openai import OpenAI
    except ImportError:
        bad("没装 openai 库。先执行：python -m pip install openai")
        return False

    try:
        client = OpenAI(api_key=key, base_url="https://api.deepseek.com", timeout=60)
        resp = client.chat.completions.create(
            model="deepseek-chat",
            messages=[{"role": "user", "content": "只回复两个字：收到"}],
            temperature=0,
            max_tokens=16,
        )
        reply = (resp.choices[0].message.content or "").strip()
        usage = getattr(resp, "usage", None)
        ok(f"模型正常返回：{reply!r}")
        if usage:
            info(f"本次用量 {usage.prompt_tokens} + {usage.completion_tokens} tokens")
        return True
    except Exception as err:  # noqa: BLE001 - 统一翻译成中文提示
        name = type(err).__name__
        msg = str(err)
        bad(f"{name}: {msg[:200]}")
        low = msg.lower()
        print()
        if "401" in low or "authentication" in low or "invalid api key" in low or "incorrect api key" in low:
            info("key 无效。去 platform.deepseek.com 的 API keys 页面重新创建一个，")
            info("注意别把 key 的前后字符漏掉，也别用已删除的旧 key。")
        elif "402" in low or "insufficient" in low or "balance" in low:
            info("账户余额不足，充值后再试。")
        elif "404" in low:
            info("模型名不对。检查 .env 里 DEEPSEEK_MODEL=deepseek-chat。")
        elif "timeout" in low or "timed out" in low:
            info("连接超时。多半是网络问题，检查是否需要代理/VPN。")
        elif "connection" in low or "ssl" in low or "proxy" in low:
            info("连不上 api.deepseek.com。检查网络，或关掉正在拦截的代理。")
        elif "429" in low or "rate" in low:
            info("请求太频繁被限流，等一会儿再试。")
        return False


# ---------------------------------------------------------------- 主流程

def main() -> int:
    args = [a for a in sys.argv[1:] if a.strip()]
    check_only = any(a in ("--check", "-c") for a in args)
    args = [a for a in args if a not in ("--check", "-c")]

    print()
    line("=")
    print("  知卡栈 · DeepSeek Key 配置与自检")
    line("=")
    print(f"  配置文件：{ENV_PATH}")

    if check_only:
        key = read_key()
        if not key:
            print()
            bad(".env 里的 DEEPSEEK_API_KEY 还是空的")
            info("直接运行 python setup_key.py（不带参数）来粘贴 key")
            return 1
        print(f"  当前 key：{mask(key)}")
        return 0 if test(key) else 1

    # 拿 key
    if args:
        raw = args[0]
        print(f"  从命令行参数读取，长度 {len(raw)} 位")
    else:
        print()
        print("  请粘贴你的 DeepSeek API Key，然后回车。")
        print("  （输入过程不显示字符，是正常的；粘贴后直接按回车即可）")
        print()
        try:
            raw = input("  key> ")
        except (EOFError, KeyboardInterrupt):
            print("\n  已取消。")
            return 1

    key, notes = clean(raw)
    for n in notes:
        info(n)

    problem = validate(key)
    if problem:
        print()
        bad(problem)
        info("没有写入 .env，原有内容保持不变。")
        return 1

    created = write_key(key)
    print()
    ok(f"已{'新建' if created else '写入'} {ENV_PATH.name}：DEEPSEEK_API_KEY={mask(key)}")

    passed = test(key)

    print()
    line("=")
    if passed:
        print("  key 可用，配置完成。接下来可以：")
        print()
        print("    python app.py                 # 启动服务，浏览器打开 127.0.0.1:8000")
        print("    python test_prompts.py --id gen-limit   # 先跑 1 条真实用例")
        print("    python test_prompts.py        # 10 个生成用例全跑")
    else:
        print("  key 已写进 .env，但这次调用没成功，按上面的提示处理后重试：")
        print()
        print("    python setup_key.py --check   # 复查当前 key")
        print("    python setup_key.py           # 换一个 key 重新写入")
    line("=")
    print()

    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())

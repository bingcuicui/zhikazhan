"""知卡栈 · 提示词测试台

在接进网站之前，先用它把提示词和 JSON 结构跑顺。用法：

    python test_prompts.py                 # 跑全部「生成卡片」用例
    python test_prompts.py --kind all      # 生成 / 追问 / 批改 全跑
    python test_prompts.py --id gen-limit  # 只跑某一个用例
    python test_prompts.py --repeat 3      # 每个用例跑 3 次，看稳定性
    python test_prompts.py --dry-run       # 只打印将要发送的提示词，不花钱

每次运行都会在 runs/<时间戳>/ 下留下：
    <序号>_<用例>.json   完整请求、模型原始输出、解析结果、校验提醒
    report.md            可截图 / 可贴进项目文档的测试报告
    summary.csv          一行一个用例，方便粘进 Word 做测试表
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import sys
import time
from datetime import datetime
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

import config
import llm
import pipeline


# ------------------------------ 小工具 ------------------------------

def fingerprint() -> str:
    h = hashlib.sha1()
    for name in ("system_card", "system_ask", "system_grade"):
        h.update(config.prompt(name).encode("utf-8"))
    return h.hexdigest()[:8]


def short(text: str, n: int = 60) -> str:
    text = " ".join((text or "").split())
    return text if len(text) <= n else text[: n - 1] + "…"


def stamp_dir() -> Path:
    now = datetime.now()
    path = config.RUNS_DIR / now.strftime("%Y-%m-%d_%H%M%S")
    path.mkdir(parents=True, exist_ok=True)
    return path


def load_cases() -> dict:
    if not config.TESTDATA.exists():
        sys.exit(f"找不到用例文件：{config.TESTDATA}")
    return json.loads(config.TESTDATA.read_text(encoding="utf-8"))


# ------------------------------ 用例选择 ------------------------------

def pick(cases: dict, kind: str, ids: list[str]) -> list[tuple[str, dict]]:
    kinds = ["generate", "ask", "grade"] if kind == "all" else [kind]
    selected: list[tuple[str, dict]] = []
    for k in kinds:
        for case in cases.get(k, []):
            if ids and not any(x in case["id"] or x in case["name"] for x in ids):
                continue
            selected.append((k, case))
    return selected


def resolve_quiz(cases: dict, case: dict) -> dict:
    qid = case.get("quiz", "")
    if qid in cases.get("quizzes", {}):
        return cases["quizzes"][qid]
    if qid in cases["cards"]:
        return cases["cards"][qid]["quiz"]
    raise KeyError(f"用例 {case['id']} 指向了不存在的题目：{qid}")


# ------------------------------ 单次运行 ------------------------------

def run_case(kind: str, case: dict, cases: dict, temperature: float | None) -> dict:
    started = time.perf_counter()
    messages: list[dict] = []
    input_desc = ""
    record = {
        "id": case["id"],
        "name": case["name"],
        "kind": kind,
        "note": case.get("note", ""),
        "ok": False,
        "error": "",
        "warnings": [],
        "meta": {},
        "raw": "",
        "result": None,
        "messages": [],
        "input": case.get("input") or {},
    }

    try:
        if kind == "generate":
            inp = case["input"]
            title = inp.get("title", "")
            text = inp.get("text", "")
            category = inp.get("category", "")
            input_desc = f"{title or '（无标题）'} / {len(text)} 字材料 / 分类：{category or '无'}"
            messages = pipeline.card_messages(title, text, category)
            result = pipeline.generate_card(title, text, category, temperature=temperature)
            record["result"] = result["card"]
        elif kind == "ask":
            card = cases["cards"][case["card"]]
            input_desc = f"问：{case['question']}（历史 {len(case.get('history') or [])} 轮）"
            messages = pipeline.ask_messages(case["question"], card, case.get("history"))
            result = pipeline.ask_card(case["question"], card, case.get("history"))
            record["result"] = result["segments"]
        else:
            card = cases["cards"][case["card"]]
            quiz = resolve_quiz(cases, case)
            input_desc = f"{'单选' if quiz.get('type') == 'single' else '简答'} / 作答：{short(str(case['answer']), 40)}"
            messages = pipeline.grade_messages(quiz, str(case["answer"]), card["title"])
            result = pipeline.grade_quiz(quiz, str(case["answer"]), card["title"])
            record["result"] = result["grade"]

        record.update(
            ok=True,
            warnings=result.get("warnings", []),
            meta=result.get("meta", {}),
            raw=result.get("raw", ""),
        )
    except llm.LLMError as err:
        record["error"] = str(err)
    except Exception as err:  # noqa: BLE001
        record["error"] = f"{type(err).__name__}: {err}"

    record["messages"] = messages
    record["input_desc"] = input_desc
    record["seconds"] = round(time.perf_counter() - started, 1)
    return record


# ------------------------------ 报告 ------------------------------

def write_csv(path: Path, records: list[dict], repeat: int) -> None:
    with path.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(
            ["序号", "用例", "类型", "结果", "耗时(s)", "输入tokens", "输出tokens", "结构提醒", "说明"]
        )
        for i, r in enumerate(records, 1):
            usage = r["meta"].get("usage", {})
            writer.writerow(
                [
                    i,
                    r["name"],
                    {"generate": "生成卡片", "ask": "追问", "grade": "批改"}[r["kind"]],
                    "通过" if r["ok"] else "失败",
                    r["seconds"],
                    usage.get("prompt_tokens", ""),
                    usage.get("completion_tokens", ""),
                    "；".join(r["warnings"]) or "无",
                    r["error"] or ("重复 %d 次" % repeat if repeat > 1 else ""),
                ]
            )


def describe(kind: str, result) -> list[str]:
    lines: list[str] = []
    if kind == "generate" and isinstance(result, dict):
        lines.append(f"- 标题：{result.get('title')}")
        lines.append(f"- 导语：{result.get('lead')}")
        lines.append(f"- 标签：{'、'.join(result.get('tags', []))}")
        for b in result.get("blocks", []):
            body = b.get("text") or "；".join(b.get("list", []))
            lines.append(f"- 段「{b.get('label')}」问：{b.get('q')}")
            lines.append(f"  - {short(body, 120)}")
        lines.append(f"- 小结：{result.get('summary')}")
        lines.append(f"- One line：{result.get('memo')}")
        quiz = result.get("quiz", {})
        if quiz.get("type") == "single":
            right = quiz.get("options", [])[quiz.get("answerIndex", 0)] if quiz.get("options") else ""
            lines.append(f"- 自测（单选）：{quiz.get('stem')} / 正确项：{right}")
        else:
            lines.append(f"- 自测（简答）：{quiz.get('stem')}")
    elif kind == "ask" and isinstance(result, list):
        for seg in result:
            lines.append(f"- 【{seg.get('tag')}】{seg.get('text')}")
    elif kind == "grade" and isinstance(result, dict):
        lines.append(f"- 分数：{result.get('score')}　评语：{result.get('verdict')}")
        lines.append(f"- 反馈：{result.get('feedback')}")
    return lines


def write_report(
    path: Path,
    records: list[dict],
    *,
    kind: str,
    repeat: int,
    fp: str,
    elapsed: float,
) -> None:
    total = len(records)
    passed = sum(1 for r in records if r["ok"])
    warns = sum(len(r["warnings"]) for r in records)
    tokens_in = sum(r["meta"].get("usage", {}).get("prompt_tokens", 0) for r in records)
    tokens_out = sum(r["meta"].get("usage", {}).get("completion_tokens", 0) for r in records)
    avg = sum(r["seconds"] for r in records) / total if total else 0

    out: list[str] = []
    out.append("# 知卡栈 · 提示词测试报告")
    out.append("")
    out.append(f"- 时间：{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    out.append(f"- 模型：{config.MODEL}（{config.BASE_URL}）")
    out.append(f"- JSON 模式：{'开' if config.JSON_MODE else '关'}")
    out.append(f"- 提示词版本：v-{fp}（sha1 前 8 位，改过提示词这个值就会变）")
    out.append(f"- 范围：{kind}｜每例重复 {repeat} 次｜共 {total} 次运行")
    out.append(f"- 结果：结构通过 {passed}/{total}，提醒 {warns} 条，总耗时 {elapsed:.1f}s")
    out.append(
        f"- 用量：输入 {tokens_in} tokens，输出 {tokens_out} tokens，平均每次 {avg:.1f}s"
    )
    out.append("")
    out.append("> 判定口径：模型输出能被 json.loads 解析，且必填字段、段落数量、选项与 answerIndex 全部通过校验，才算「通过」。字数偏长、标签过多等只记为提醒，不算失败。")
    out.append("")
    out.append("## 总览")
    out.append("")
    kind_label = {"generate": "生成卡片", "ask": "追问", "grade": "批改"}
    out.append("| # | 用例 | 类型 | 结果 | 耗时 | 输入/输出 tokens | 提醒 |")
    out.append("|---|---|---|---|---|---|---|")
    for i, r in enumerate(records, 1):
        usage = r["meta"].get("usage", {})
        out.append(
            f"| {i} | {r['name']} | {kind_label.get(r['kind'], r['kind'])} | "
            f"{'通过' if r['ok'] else '失败'} | "
            f"{r['seconds']}s | {usage.get('prompt_tokens', '-')}/{usage.get('completion_tokens', '-')} | "
            f"{'；'.join(r['warnings']) or '无'} |"
        )
    out.append("")

    for i, r in enumerate(records, 1):
        out.append(f"## {i}. {r['name']}（{r['id']}）")
        out.append("")
        out.append(f"- 测什么：{r['note'] or '—'}")
        out.append(f"- 输入：{r['input_desc']}")
        out.append(f"- 耗时：{r['seconds']}s　模型往返：{r['meta'].get('ms', '-')}ms　轮次：{r['meta'].get('rounds', 1)}")
        if r["meta"].get("repaired"):
            out.append("- 注意：模型首次输出不是合法 JSON，触发了自动修复请求")
        if r["warnings"]:
            out.append("- 提醒：" + "；".join(r["warnings"]))
        out.append("")
        if r["ok"]:
            out.append("**整理结果**")
            out.append("")
            out.extend(describe(r["kind"], r["result"]))
        else:
            out.append(f"**失败原因**：{r['error']}")
        out.append("")
        out.append("**模型原始输出**")
        out.append("")
        out.append("```json")
        out.append(r["raw"] or "（无）")
        out.append("```")
        out.append("")

    out.append("## 附录 A · 系统提示词快照")
    out.append("")
    for name, title in (
        ("system_card", "生成卡片"),
        ("system_ask", "追问"),
        ("system_grade", "批改"),
    ):
        out.append(f"### {title}（prompts/{name}.md）")
        out.append("")
        out.append("```text")
        out.append(config.prompt(name).strip())
        out.append("```")
        out.append("")

    path.write_text("\n".join(out), encoding="utf-8")


# ------------------------------ 主流程 ------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description="知卡栈提示词测试台")
    parser.add_argument("--kind", default="generate", choices=["generate", "ask", "grade", "all"])
    parser.add_argument("--id", action="append", default=[], help="只跑 id 或名称包含该词的用例，可重复")
    parser.add_argument("--repeat", type=int, default=1, help="每个用例重复次数，看稳定性")
    parser.add_argument("--temperature", type=float, default=None, help="临时覆盖温度")
    parser.add_argument("--dry-run", action="store_true", help="只打印提示词，不调用模型")
    parser.add_argument("--out", default="", help="自定义报告目录")
    args = parser.parse_args()

    cases = load_cases()
    selected = pick(cases, args.kind, args.id)
    if not selected:
        sys.exit("没有匹配的用例，用 --kind 或 --id 调整一下。")

    fp = fingerprint()

    if args.dry_run:
        print(f"提示词版本 v-{fp}｜模型 {config.MODEL}｜共 {len(selected)} 个用例")
        print("=" * 66)
        for kind, case in selected:
            if kind == "generate":
                inp = case["input"]
                msgs = pipeline.card_messages(
                    inp.get("title", ""), inp.get("text", ""), inp.get("category", "")
                )
            elif kind == "ask":
                msgs = pipeline.ask_messages(case["question"], cases["cards"][case["card"]], case.get("history"))
            else:
                quiz = resolve_quiz(cases, case)
                msgs = pipeline.grade_messages(quiz, str(case["answer"]), cases["cards"][case["card"]]["title"])
            print(f"\n### {case['id']}｜{case['name']}")
            print("--- system ---")
            print(msgs[0]["content"])
            print("--- user ---")
            print(msgs[1]["content"])
            print()
        return

    if not config.has_key():
        sys.exit(
            "还没有配置密钥。\n"
            "打开 zhikazhan-backend/.env，把 DEEPSEEK_API_KEY= 后面填上你的 key（sk- 开头），保存后重跑。\n"
            "只想先看看提示词内容，可以加 --dry-run。"
        )

    out_dir = Path(args.out) if args.out else stamp_dir()
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"模型 {config.MODEL}｜提示词 v-{fp}｜{len(selected)} 个用例 × {args.repeat} 次")
    print("=" * 66)

    records: list[dict] = []
    started = time.perf_counter()
    for kind, case in selected:
        for run in range(args.repeat):
            label = case["name"] + (f"（第 {run + 1} 次）" if args.repeat > 1 else "")
            print(f"[{len(records) + 1:02d}] {label} ... ", end="", flush=True)
            record = run_case(kind, case, cases, args.temperature)
            records.append(record)

            if record["ok"]:
                usage = record["meta"].get("usage", {})
                print(
                    f"OK  {record['seconds']}s  "
                    f"{usage.get('prompt_tokens', 0)}→{usage.get('completion_tokens', 0)} tokens"
                )
            else:
                print("FAIL")
                print("     " + record["error"])

            if record["warnings"]:
                print("     提醒：" + "；".join(record["warnings"]))

            slug = case["id"] if args.repeat == 1 else f"{case['id']}_{run + 1}"
            (out_dir / f"{len(records):02d}_{slug}.json").write_text(
                json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8"
            )

    elapsed = time.perf_counter() - started
    write_report(out_dir / "report.md", records, kind=args.kind, repeat=args.repeat, fp=fp, elapsed=elapsed)
    write_csv(out_dir / "summary.csv", records, args.repeat)

    passed = sum(1 for r in records if r["ok"])
    print("=" * 66)
    print(f"通过 {passed}/{len(records)}｜总耗时 {elapsed:.1f}s")
    print(f"报告：{out_dir / 'report.md'}")
    print(f"表格：{out_dir / 'summary.csv'}")
    if passed < len(records):
        print("有失败用例，先看 report.md 里的「失败原因」和原始输出，再改提示词。")

if __name__ == "__main__":
    main()
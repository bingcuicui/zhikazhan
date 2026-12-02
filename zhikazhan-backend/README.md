# 知卡栈 · 后端与提示词实验台

网站前端（`../zhikazhan-frontend`）本身可以纯演示运行；这个目录负责两件事：

1. **提示词测试环境**：在接进网站之前，先用命令行把「知识卡片生成 / 追问 / 批改」三类提示词跑通，确认模型每次都能返回可解析的 JSON。
2. **本地服务**：提供四个接口，并把前端一起托管起来，让网站真正调用 DeepSeek。

```
zhikazhan-backend/
├─ prompts/
│  ├─ system_card.md     生成卡片：结构、字数、易错点、内容标签、公式写法
│  ├─ system_quiz.md     出题：题型、避开出过的题干、干扰项怎么造
│  ├─ system_ask.md      追问：固定三段（直接回答 / 举例说明 / 一句话总结）+ 离题判断
│  └─ system_grade.md    批改：选择题 100/0，简答按要点逐条核对
├─ testdata/cases.json   10 个生成 + 3 个出题 + 4 个追问 + 5 个批改用例
├─ test_prompts.py       测试台（本次实验的主角）
├─ app.py                Flask 服务：/api/generate /api/quiz /api/ask /api/grade
├─ pipeline.py           拼消息 → 调模型 → 校验 → 不合格重试
├─ llm.py                DeepSeek 调用、JSON 解析、错误翻译
├─ schema.py             输出结构校验（能修的修，救不了的报错重试）
├─ config.py             读 .env
├─ .env                  你的密钥放这里（不要提交）
└─ runs/                 每次测试自动生成报告与原始输出
```

---

## 一、把 DeepSeek 密钥放进去

### 方式 A：一条命令搞定（推荐）

```bash
python setup_key.py
```

运行后会提示粘贴 key，**输入时不显示字符是正常的**，粘贴完按回车。脚本会自动：

- 清掉从网页复制时带上的空格、引号、中文标点；
- 只改 `.env` 里 `DEEPSEEK_API_KEY` 那一行，注释和其他配置原样保留；
- 立刻用这个 key 真实调用一次 `deepseek-chat`，当场告诉你 key 有效 / 无效 / 余额不足 / 网络不通；
- 全程不打印 key 明文，只显示前 6 位与后 4 位。

其他用法：

```bash
python setup_key.py sk-你的密钥      # 直接把 key 当参数传
python setup_key.py --check          # 不写入，只体检 .env 里现有的 key
```

### 方式 B：手动改 `.env`

1. 打开 <https://platform.deepseek.com/>，登录后进入「API keys」页面，创建一个 key（`sk-` 开头），复制。
2. 用记事本 / VS Code 打开本目录下的 **`.env`**（Windows 里以 `.` 开头的文件容易被隐藏，务必确认文件名不是 `.env.txt`），找到第 7 行：

   ```
   DEEPSEEK_API_KEY=
   ```

   把 key 粘到等号后面，**前后不要留空格**：

   ```
   DEEPSEEK_API_KEY=sk-xxxxxxxxxxxxxxxx
   ```

3. **Ctrl+S 保存**（VS Code 标题栏上的圆点消失才算存了）。

> 交作业前：不要打包 `.env`；截图时把 key 打码。评阅老师只需要能跑起来，不需要你的密钥。

### 确认读到了没有

```bash
python app.py
```

启动信息里会打印 `密钥 已读取`。浏览器打开 <http://127.0.0.1:8000/api/health> 也能看到 `key_loaded: true`（不会回显 key 本身）。若仍是 `false`，说明 `.env` 那行还是空的或文件名不对，用 `python setup_key.py --check` 复查。

---

## 二、依赖

本机已装好可直接用。换电脑时执行：

```bash
python -m pip install -r requirements.txt -i https://pypi.org/simple
```

只用两个包：`openai`（官方 SDK，改 `base_url` 就能调 DeepSeek）和 `Flask`（本地服务）。其余都是标准库。

---

## 三、先看提示词，不花钱（dry run）

```bash
cd zhikazhan-backend          # 先进入本目录（脚本都是相对当前目录找 prompts/ 与 testdata/）
python test_prompts.py --dry-run
```

它会把「系统提示词 + 这一次拼出来的用户消息」原样打印出来，不调用模型、不消耗额度。写文档时，这一段就是「关键提示词」的正文。

只看某一类：

```bash
python test_prompts.py --dry-run --kind ask
```

---

## 四、跑测试

```bash
# 1) 先跑一个用例，确认 key 通了
python test_prompts.py --id gen-limit

# 2) 跑全部 10 个生成用例（默认就是 generate）
python test_prompts.py

# 3) 只跑出题（看新题会不会重复、题型比例对不对）
python test_prompts.py --kind quiz

# 4) 四类全跑：生成 + 出题 + 追问 + 批改
python test_prompts.py --kind all

# 5) 稳定性：每个用例重复 3 次，看是不是每次都能解析
python test_prompts.py --repeat 3
```

控制台会逐条打印：

```
[01] 微积分 · 极限（只给标题） ... OK  7.2s  1486→812 tokens
```

`OK` 的含义不是「内容好看」，而是：模型输出能被 `json.loads` 直接解析，并且必填字段、段落数、选项与 `answerIndex` 全部通过校验。字数偏长、标签超过 3 个这类小毛病只记为「提醒」，不算失败。

每次运行都会生成一个带时间戳的目录：

```
runs/2026-11-29_2110/
├─ 01_gen-limit.json     完整请求、模型原始输出、解析结果、校验提醒、token 用量
├─ ...
├─ report.md             可截图、可直接贴进项目文档的测试报告
└─ summary.csv           一行一个用例，粘进 Word 就是测试表
```

`report.md` 里包含：模型与提示词版本（sha1 前 8 位，改过提示词就会变）、通过率、每个用例的输入/耗时/用量、整理出的卡片内容、模型原始 JSON，以及三份系统提示词的全文快照。这就是作业要求的「关键提示词 + 代表性输出 + 测试记录」。

一次全量生成测试大约 2–3 万 tokens，成本很低；失败重试才会多花一点。

---

## 五、让网站真的用上 DeepSeek

```bash
python app.py
```

然后浏览器打开 <http://127.0.0.1:8000/>。

这个服务同时托管了 `../zhikazhan-frontend`，所以页面和接口同源，不用处理跨域。前端 `assets/js/config.js` 已经调好，不用再改：

```js
AI_MODE: "remote",   // 走真实模型；改回 "mock" 就是离线规则模拟
API_BASE: "/api",    // 相对路径，页面与接口同源
```

创建卡片时底部会显示「模型生成」，追问区会写「已连接模型服务」，说明确实在调 DeepSeek。

> `API_BASE` 用 `/api` 的前提是页面由本服务托管。若你 `file://` 双击打开前端 html，要改成 `"http://127.0.0.1:8000/api"`——本服务已开 CORS，能通。

### 联调自检（30 秒）

1. 打开 <http://127.0.0.1:8000/api/health>，`key_loaded` 是 `true`。
2. 进「创建卡片」，只填标题「注意力机制」，点生成；5–10 秒后出现卡片预览，标签写「模型生成」。
3. 点「存入卡片库」进详情，在追问框问「它和 RNN 的区别」，10 秒内出三段回答。
4. 点「测一测」，第一次出选择题，选一项提交，2 秒内出分数与诊断；再点一次「再测一题」，题干应该和刚才不同（前 3 次都是选择题，第 4 次会轮到简答题）。

四步都通说明前后端链路完整。任何一步失败，先看终端里 Flask 打印的请求行与错误，再对照第八节的常见问题。

接口约定（前端 `assets/js/api.js` 顶部也写了）：

| 接口 | 入参 | 出参 |
| --- | --- | --- |
| `POST /api/generate` | `{ title, text, category }` | `{ ok, card, meta, warnings }` |
| `POST /api/quiz` | `{ card, avoid[] }` | `{ ok, quiz, meta{want}, warnings }` |
| `POST /api/ask` | `{ question, card, history[] }` | 有关：`{ ok, segments[{tag,text}] }`；离题：`{ ok, off_topic, reply }` |
| `POST /api/grade` | `{ quiz, answer, cardTitle }` | `{ ok, score, verdict, feedback, hit[], miss[] }` |

几个约定：

- `category` 是**分类**（单个字符串，由前端传，空字符串＝无分类），`tags` 是模型按内容生成的**内容标签**，两者不许混用；模型把学科名写进 `tags` 会被丢掉并记一条提醒。
- `avoid` 是这张卡已经出过的题干，出题时会连同「这次要哪种题型」一起塞进用户消息；题型由 `app.py` 按 `len(avoid) % 4` 定，**每 4 次里有 1 次简答**，模型不得自行改题型（改了就带错误清单重试一轮）。
- `score`：选择题在 `schema.normalize_grade` 里锁死 100 / 0，模型给 45 分也会被改成 0；简答题才走模型评分，输出 `hit` / `miss` 两张要点清单。
- 生成前会先跑 `schema.input_sanity`：`12345asdaa` 这类明显随手敲的输入直接返回友好提示，不消耗一次模型调用。

---

## 六、提示词怎么迭代

只改 `prompts/*.md`，**不用改代码**。服务每次请求都会重新读文件，测试台也是，改完直接重跑。

推荐的迭代节奏：

1. `--id` 跑一个出问题的用例，看 `runs/.../report.md` 里的「模型原始输出」和「提醒」。
2. 判断问题属于哪一类：
   - 字段缺失、段落不够、选项不是 4 个 → 改结构说明或自查清单；
   - 内容空泛、易错点不具体 → 改写作原则，补语气示范；
   - 字数总是超 → 收紧字数区间，并在自查里单列一条；
   - 出的题和上一次重复 → 看用户消息里的“之前出过的题干”有没有带上，必要时在 `system_quiz.md` 里加「换一个考点」的硬要求；
   - 该出简答却给了选择题 → 检查用户消息里的「本次题型」是否写进了 `quiz_messages`，模型仍不从就保留重试提示；
   - 选择题给了 45 分的安慰分 → 提示词里再强调一遍「只有 100 和 0」，代码侧 `normalize_grade` 已强制锁定；
   - 标签乱造 → 把学科标签白名单写得更硬；
   - 输出后面多一段话 / 多打一个 `}` → 加「只交一份」与「括号配平」自查（`system_card.md` 第 6、7 条和自查第 8–10 条就是这么来的）；
   - 字符串里冒出英文双引号把 JSON 截断 → 加「引号纪律」，要求引用术语统一用「」。
3. 改完先 `--id` 验证，再 `--kind all` 回归，最后 `--repeat 3` 看稳定性。
4. 把「改之前 → 改之后 → 为什么改」记进项目文档，这是评分表里「提示词迭代」那一栏要的东西。

`run/` 里旧报告不要删，它们正好构成迭代记录。

---

## 七、几个设计取舍（写文档可以直接用）

- **为什么用 JSON 模式**：`response_format={"type":"json_object"}` 让模型在解码阶段就受 JSON 语法约束，比在提示词里写「请输出 JSON」可靠得多。提示词里仍然重复了一遍结构，因为 JSON 模式只保证「语法合法」，不保证「字段齐全」。
- **为什么还写解析兜底**：JSON 模式只保证语法合法，模型仍会在结尾多打一个 `}`，或在 JSON 后面补一句「希望有帮助」。`llm.take_json` 用 `raw_decode` 从第一个 `{` 开始**真解析**，一成功就立刻返回，后面多出来的内容只记一条提醒、不再拖垮整条用例；解不出来才退到「逐个 `}` 截断 + 修中文引号 / 尾逗号」；仍失败则带原文抛错，并追加一轮修复请求。旧写法用 `find("{") + rfind("}")` 粗暴截取，一个多余的右括号就会让整条用例报 `Extra data`。
- **为什么失败也要保留原文**：`LLMError` 带 `raw` / `meta` 字段，`test_prompts` 捕获后写进 `report.md` 的「模型原始输出」。没有原文时只能看到一行 `JSONDecodeError`，无法判断是提示词的问题还是模型抽风。
- **为什么客观题不让模型判分**：选项下标对齐这种事，模型容易数错。单选题的对错在 `pipeline.grade_quiz` 里由 Python 比对，模型只负责写「你选的这一项为什么有吸引力但不对」。分数因此是确定的，可复现。
- **为什么生成卡片温度是 0.6**：太低会写得像词条、例子重复；太高会擅自改结构。0.6 在稳定和可读之间。
- **为什么校验不通过要自动重试一次**：把「结构错误」当成反馈塞回对话，比直接报错给用户体面得多；只重试一次，避免无限烧钱。
- **为什么出题要和生成分成两个接口**：一张卡要能测很多次，而生成一次就够。拆开之后，「再测一题」只花一次很短的调用（1000 tokens 以内），不必把整张卡重新生成一遍。
- **为什么题型由后端定、不由模型定**：模型天然偏爱选择题（好写、好判）。要保证「简答占少数但一定会出现」，就得让程序按轮次指定题型，模型只负责把题出好；模型不听话就带着错误重试一次，两次都不从就收下并记一条提醒，不因此让用户看不到题。
- **为什么公式要单独处理反斜杠**：JSON 里 `\t`、`\f`、`\b` 是合法转义，模型写 LaTeX 的 `\theta`、`\frac` 时会被悄悄吃掉一个字符，前端就渲染成一堆乱码。`schema._text` 只在字段里出现 `$` 时把控制符还原成反斜杠，其余字段不动，避免误伤正常文本。
- **为什么服务端顺带托管前端**：`file://` 打开页面时请求 `http://127.0.0.1:8000` 属于跨域，虽然加了 CORS 也能用，但同源更省事，演示时只要记一个地址。

---

## 八、常见问题

| 现象 | 原因与处理 |
| --- | --- |
| `ModuleNotFoundError: No module named 'flask'` | 依赖没装到**正在用的那个** Python 上。先 `where python` 看实际解释器路径，再用同一个解释器装：`"该路径\python.exe" -m pip install -r requirements.txt -i https://pypi.org/simple` |
| `ModuleNotFoundError: No module named 'openai'` | 同上，装依赖即可 |
| `服务端没有读到 DEEPSEEK_API_KEY` | `.env` 那行还是空的（最常见就是改完没保存），或文件名变成了 `.env.txt`。用 `python setup_key.py --check` 一条命令复查 |
| `API Key 无效（401）` | key 复制不全、带了空格，或已被删除 |
| `账户余额不足（402）` | 去开放平台充值；测试阶段充最小额度即可 |
| `请求太频繁被限流（429）` | 等十几秒；`--repeat 3` 时更容易触发 |
| `模型连续两版都没通过结构校验` | 看 report 里的原始输出，多半是段落少于 3 段或 options 不是 4 个，收紧提示词里的结构要求 |
| `JSONDecodeError: Extra data: line 1 column N` | 模型在 JSON 之后多写了内容，最常见是**结尾多打一个 `}`**，其次是补了一句「希望有帮助」。解析器现在会自动截断并记一条提醒，不再判失败；若仍失败，去 `report.md` 看「模型原始输出」，多半是字符串里出现了未转义的英文双引号（提示词已要求引用一律用「」） |
| 端口被占用 | 改 `.env` 的 `PORT`，同时把前端 `config.js` 的 `API_BASE` 一起改 |
| 页面还是「演示模式生成」 | `AI_MODE` 没改成 `"remote"`，或改完没刷新 |

> 不建议用 `deepseek-reasoner` 跑这套提示词：它对 `response_format` 和温度的支持有限，结构化输出反而不稳。保持 `deepseek-chat`。

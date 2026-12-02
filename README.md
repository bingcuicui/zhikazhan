# 知卡栈 · 把一节课，折成一张卡片

一个把课堂讲义压成**可复习、可自测的知识卡片**的本地网站。前端是原生 HTML/CSS/JS，后端是一个 Flask 服务，接入 DeepSeek 完成「整理 → 追问 → 出题批改」三件事。

课程作业项目（大规模语言模型 · 综合实践，方向三：创意网站开发）。

| 首页 | 卡片库 |
| :---: | :---: |
| ![首页](docs/home.jpg) | ![卡片库](docs/library.jpg) |

![追问](docs/ask.jpg)

## 它解决什么

一节课上完，讲义是摊开的，但合上讲义说不出这一章讲了什么。这个站点不负责把内容变短，它负责把一节课折成一张**结构固定、能反复看、还能自测**的卡片：导语 → 四个分段 → 本卡小结 → 易错提醒 → 一句话记忆 → 一道自测题。

## 页面

| 页面 | 做什么 |
| --- | --- |
| `index.html` 首页 | 定位 + 双列自动滚动卡片流（悬停暂停 / 显式暂停按钮） |
| `library.html` 卡片库 | 搜索（标题/要点/分类/标签）、状态筛选、分类筛选、分页、进度统计、分类管理 |
| `create.html` 创建页 | 填标题 + 粘讲义 → 生成 → 预览 → 入库；支持公式渲染 |
| `card.html` 详情页 | 左提问清单 / 右正文；追问、测一测、编辑、写笔记 |

## 三个 AI 能力

| 能力 | 接口 | 设计上的取舍 |
| --- | --- | --- |
| 生成卡片 | `POST /api/generate` | JSON 模式 + `schema.py` 逐字段校验，不合格带着错误清单重试一次；`tags` 由模型按内容抽，学科分类由人选 |
| 追问 | `POST /api/ask` | 固定三段：直接回答 / 举例说明 / 一句话总结；与卡片无关时返回 `off_topic`，不硬答 |
| 出题与批改 | `POST /api/quiz`、`POST /api/grade` | 题型按 `len(avoid) % 4` 由程序轮换，避开最近 12 道题干；**选择题对错由 Python 判（100 / 0），模型只写诊断** |

## 技术栈

- 前端：原生 HTML / CSS / JS，无构建步骤；Tailwind 与 KaTeX 均本地文件，断网可渲染
- 后端：Python + Flask + `openai` SDK（指向 DeepSeek，模型 `deepseek-chat`）
- 存储：浏览器 `localStorage`（`zhikazhan:v2`），无账号体系、无数据库
- 提示词：四份独立 md（`zhikazhan-backend/prompts/`），改文件即生效，不用重启

## 快速开始

```bash
# 1) 进入后端目录（必须与前端目录平级）
cd zhikazhan-backend

# 2) 只有一个依赖组
python -m pip install -r requirements.txt

# 3) 配密钥：复制 .env.example 为 .env，填上自己的 DEEPSEEK_API_KEY
python setup_key.py

# 4) 启动
python app.py
```

浏览器打开 <http://127.0.0.1:8000/>。环境要求：Python 3.10+。

**没有密钥也想看界面**：跳过第 3 步直接启动，四个页面和所有交互都能用，只有生成 / 追问 / 出题三处会提示「未配置密钥」。想完全离线，把 `assets/js/config.js` 里的 `AI_MODE` 改成 `"mock"`，直接双击 `index.html` 即可（用内置规则模拟，质量会下降）。

## 目录结构

```
.
├── zhikazhan-frontend/          # 前端，可独立当静态站点
│   ├── index.html / library.html / create.html / card.html
│   └── assets/                  # css / js / 字体 / KaTeX / Tailwind / 图片
└── zhikazhan-backend/           # 后端
    ├── app.py                   # 四个接口 + 托管前端
    ├── pipeline.py              # 拼消息 → 调模型 → 校验 → 重试
    ├── schema.py                # 结构校验与规整
    ├── llm.py                   # 模型调用与错误分型
    ├── prompts/                 # 四份系统提示词
    ├── testdata/cases.json      # 22 个用例
    └── test_prompts.py          # 命令行测试台（支持 --dry-run 只打印提示词）
```

> `zhikazhan-backend` 与 `zhikazhan-frontend` **必须平级**：`config.py` 用 `Path(__file__).parent.parent / "zhikazhan-frontend"` 定位前端。除此之外代码里没有任何绝对路径。

## 关于提示词

四份提示词不是一次写完的，是九轮真实失败逼出来的：JSON 后面多一句「希望有帮助」、`\frac` 被 JSON 吃掉 `\f`、分类混进标签、选择题答错还给 45 分、题型软约束反复失效后把决定权收回程序。每一轮都是「先看到一处具体坏输出 → 判断属于提示词还是代码 → 只改一处 → 跑回归」。

想直接看提示词拼装结果，不需要密钥：

```bash
cd zhikazhan-backend
python test_prompts.py --dry-run
```

## 说明

- 本站不含任何密钥，`.env` 已被 `.gitignore` 排除；请使用自己的 API Key。
- 视觉方向为「学术手账」：米色纸底、发丝线、手写体只用于小标签与便签，正文用系统无衬线。
- 字体 LXGW WenKai（OFL-1.1）、KaTeX 与 Tailwind（MIT）均为本地引入，版权归原作者。

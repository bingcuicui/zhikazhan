/* ==========================================================================
   知卡栈 · AI 能力层
   --------------------------------------------------------------------------
   页面只调用下面这几个方法，不关心背后是真模型还是演示规则：

     ZKS_API.checkInput(title, text)                 -> { ok, message }
     ZKS_API.generateCard({ title, text, category }) -> Promise<卡片草稿>
     ZKS_API.makeQuiz({ card, avoid })               -> Promise<题目>
     ZKS_API.ask({ question, card, history })        -> Promise<{ segments } | { off_topic, reply }>
     ZKS_API.grade({ quiz, answer })                 -> Promise<{ score, verdict, feedback, hit, miss }>

   接入真实模型时把 AI_MODE 改成 "remote"，后端实现以下接口即可：

     POST {API_BASE}/generate   入参 { title, text, category }       出参 { card }
     POST {API_BASE}/quiz       入参 { card, avoid[] }               出参 { quiz }
     POST {API_BASE}/ask        入参 { question, card, history }     出参 { segments } 或 { off_topic, reply }
     POST {API_BASE}/grade      入参 { quiz, answer, cardTitle }     出参 { score, verdict, feedback, hit, miss }

   ⚠️ 后端不要把 API Key 写进前端代码，密钥只放在服务端环境变量里。
   ========================================================================== */

const ZKS_API = (function () {
  const cfg = ZKS_CONFIG;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (s) => (s || "").toLowerCase().replace(/\s+/g, "");

  function cut(s, n) {
    s = (s || "").trim();
    if (s.length <= n) return s;
    const head = s.slice(0, n);
    const stops = ["。", "；", "！", "？", "，"];
    let best = -1;
    stops.forEach(function (p) {
      const i = head.lastIndexOf(p);
      if (i > best) best = i;
    });
    if (best > n * 0.55) return head.slice(0, best + 1);
    return head + "…";
  }

  /* ============================ 输入体检 ============================ */

  /**
   * 明显无意义的输入直接拦下，不发请求。
   * 判断口径与后端 schema.input_sanity 保持一致（前后端都拦一遍）。
   */
  function checkInput(title, text) {
    const s = (title || "").trim();
    const body = (text || "").trim();
    if (!s) return { ok: true };

    const plain = s.replace(/\s+/g, "");
    if (plain.length < 2 && !/[\u4e00-\u9fff]/.test(plain)) {
      return { ok: false, message: "这个名称太短了，写完整一点更容易生成准确的卡片。" };
    }
    if (/[\u4e00-\u9fff]/.test(plain)) return { ok: true };

    const letters = plain.match(/[A-Za-z]/g) || [];
    const digits = plain.match(/\d/g) || [];
    const low = letters.join("").toLowerCase();

    // 有足够的粘贴材料时从宽：模型能从原文里提炼
    if (body.length >= 30) return { ok: true };

    if (!letters.length) {
      return {
        ok: false,
        message: "这里只有数字或符号。写一个概念名，或者把材料贴在下面的文本框里。",
      };
    }
    if (/[bcdfghjklmnpqrstvwxz]{5,}/.test(low)) {
      return {
        ok: false,
        message: "这串字母看起来不像一个术语。确认一下拼写，或换成中文概念名。",
      };
    }
    if (digits.length >= 2 && letters.length >= 2 && plain.length <= 14) {
      return {
        ok: false,
        message: "这看起来是随手敲的字符，不是一个知识点。换成「知识点名称」再试一次。",
      };
    }
    if (/(.)\1{2,}/.test(plain)) {
      return { ok: false, message: "这串字符重复得不像一个术语，确认一下是不是输错了。" };
    }
    if (low.length > 3 && new Set(low.match(/[aeiou]/g) || []).size < 2) {
      return {
        ok: false,
        message: "这串字母拼不出一个单词。如果它确实是术语，可以补上材料，模型会按材料整理。",
      };
    }
    return { ok: true };
  }

  /* ============================ 演示模式工具 ============================ */

  function sentences(text) {
    return (text || "")
      .split(/[。！？!?；;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 8);
  }

  function matchKB(text) {
    const t = norm(text);
    if (!t) return null;
    let best = null;
    let bestScore = 0;
    KB_ENTRIES.forEach((entry) => {
      let score = 0;
      if (t.includes(norm(entry.title))) score += 4;
      entry.key.forEach((k) => {
        if (t.includes(norm(k))) score += 2;
      });
      if (score > bestScore) {
        bestScore = score;
        best = entry;
      }
    });
    return bestScore > 0 ? best : null;
  }

  function fromKB(entry, category) {
    const cat = (category || "").trim();
    const card = {
      title: entry.title,
      category: cat,
      tags: (entry.tags || []).filter((t) => t && t !== cat).slice(),
      lead: entry.lead,
      blocks: entry.blocks.map((b, i) => Object.assign({ id: "b" + (i + 1) }, b)),
      summary: entry.summary,
      memo: entry.memo,
      quiz: JSON.parse(JSON.stringify(entry.quiz)),
      placeholder: false,
    };
    if (card.quiz && card.quiz.type === "single" && Array.isArray(card.quiz.options)) {
      card.quiz = shuffleOptions(card.quiz, entry.title.length % 4);
    }
    return card;
  }

  function shuffleOptions(quiz, targetIndex) {
    const correct = quiz.options[quiz.answerIndex];
    const others = quiz.options.filter((_, i) => i !== quiz.answerIndex);
    const out = others.slice(0, 3);
    out.splice(Math.min(targetIndex, out.length), 0, correct);
    return Object.assign({}, quiz, {
      options: out,
      answerIndex: out.indexOf(correct),
    });
  }

  /** 根据粘贴的文本生成卡片（规则提炼，仅演示用） */
  function fromText(title, text, category) {
    const ss = sentences(text);
    const lead = cut(ss[0] || text, 96);
    const rest = ss.slice(1, 6);
    const cat = (category || "").trim();

    const blocks = [
      {
        id: "b1",
        q: "这段材料的核心在说什么？",
        label: "核心定义",
        text: ss.slice(0, 2).join("。") + "。",
      },
      {
        id: "b2",
        q: "可以拆成哪几个关键点？",
        label: "关键要点",
        list: (rest.length ? rest : ss).slice(0, 4).map((s) => cut(s, 52)),
      },
      {
        id: "b3",
        q: "哪些地方最容易记混？",
        label: "易错点",
        text:
          "这段材料本身没有明确区分适用边界。复习时建议自己补一句「它不适用于什么情况」，这往往比多背一个定义更有用。",
      },
    ];

    const quiz = {
      type: "single",
      stem: "关于「" + title + "」，下列表述与材料最接近的是？",
      options: [
        cut(lead, 46),
        "它主要用于替代所有其他方法，适用范围没有限制",
        "它的关键在于提升硬件算力，与算法设计关系不大",
        "只要不断增加数据量，就能完全消除它的误差",
      ],
      answerIndex: 0,
      reference: lead,
    };

    return {
      title,
      category: cat,
      tags: ["来自粘贴文本"],
      lead,
      blocks,
      summary:
        "本卡由粘贴的文本自动整理：" + cut(lead, 40) + "。要点已按原文顺序拆分，建议自己重写一遍。",
      memo: "先用一句话说清它解决什么问题，再谈细节。",
      quiz: shuffleOptions(quiz, title.length % 4),
      placeholder: false,
      derived: true,
    };
  }

  /** 知识库没命中、也没粘贴文本：给一张明确标注的占位卡，引导用户自己补 */
  function placeholderCard(title, category) {
    const cat = (category || "").trim();
    return {
      title,
      category: cat,
      tags: ["待补充"],
      lead:
        "「" + title + "」还没有内容。预置知识库没有匹配到它，请点击右上角「编辑」用你自己的话补全。",
      blocks: [
        {
          id: "b1",
          q: "它解决的是什么问题？",
          label: "核心定义",
          text: "待补充：用一句不超过 40 字的话说明它为什么存在。",
        },
        {
          id: "b2",
          q: "它的关键组成或步骤有哪些？",
          label: "关键要点",
          list: ["待补充：第一条要点", "待补充：第二条要点", "待补充：第三条要点"],
        },
        {
          id: "b3",
          q: "最容易错的地方是什么？",
          label: "易错点",
          text: "待补充：写下你上一次做错或理解偏的地方。",
        },
      ],
      summary: "这张卡是空壳。填完之后，它才会真正变成你的东西。",
      memo: "先写下来，再谈记住。",
      quiz: {
        type: "input",
        stem: "用一句话解释「" + title + "」，并说明它的一个局限。",
        reference:
          "（占位）这里应当是整理后的参考答案。请在编辑模式下补全本卡内容，自测题的参考答案也会跟着更新。",
        points: ["说清它是什么", "说清一个局限"],
      },
      placeholder: true,
      unmatched: true,
    };
  }

  /* ============================ 生成卡 ============================ */

  /** 没填名称时，从原文里提取一个像标题的短语 */
  function deriveTitle(text) {
    const ss = sentences(text);
    let t = (ss[0] || text || "").trim();
    t = t.replace(/^[一二三四五六七八九十\d]+[、.．]\s*/, "");
    t = cut(t, 18).replace(/[。，、；：,.!?！？\s]+$/, "");
    return t || cut(text, 12);
  }

  async function generateCard({ title, text, category }) {
    let t = (title || "").trim();
    const body = (text || "").trim();
    const cat = (category || "").trim();

    if (!t && !body) {
      throw new Error("请至少填写知识点名称，或粘贴一段学习材料。");
    }
    if (!t) t = deriveTitle(body);

    const quality = checkInput(t, body);
    if (!quality.ok) throw new Error(quality.message);

    if (cfg.AI_MODE === "remote") {
      const res = await post("/generate", { title: t, text: body, category: cat });
      return res.card || res;
    }

    await sleep(1200 + Math.random() * 600);

    const matched = matchKB(t + " " + body);
    if (matched) {
      const card = fromKB(matched, cat);
      if (body.length > 60 && card.tags.indexOf("含粘贴材料") < 0) {
        card.tags = card.tags.concat("含粘贴材料");
      }
      return card;
    }
    if (body.length >= 40) return fromText(t, body, cat);
    return placeholderCard(t, cat);
  }

  /* ============================ 出题 ============================ */

  function mockQuiz(card, avoid) {
    const blocks = (card.blocks || []).filter((b) => b.text || (b.list || []).length);
    const seen = Array.isArray(card.quizSeen) ? card.quizSeen : [];
    const wantInput = seen.length % 4 === 3;
    const b = blocks[seen.length % Math.max(1, blocks.length)] || {};

    if (wantInput) {
      const ref = b.text || (b.list || []).join("；");
      return {
        type: "input",
        stem: "用自己的话说清：这张卡里的「" + (b.label || "核心内容") + "」在讲什么？",
        reference: ref || card.lead || "",
        points: ["说清核心含义", "提到一个限定条件"],
      };
    }

    const wrongPool = [
      "它主要用来替代其他方法，适用范围没有限制",
      "它只在极小规模的数据上成立，规模一大就失效",
      "它和相邻概念本质上是同一件事，只是叫法不同",
    ];
    const right = b.q ? "它能回答「" + cut(b.q, 26) + "」这个问题" : "它描述的是这张卡的核心机制";
    const options = [right].concat(wrongPool.slice(0, 3));
    const pos = seen.length % 4;
    const correct = options.shift();
    options.splice(pos, 0, correct);

    return {
      type: "single",
      stem: "关于「" + card.title + "」，下面哪一句最接近卡片的意思？",
      options: options,
      answerIndex: options.indexOf(correct),
      reference: "正确项概括了这张卡要回答的问题；其余三项分别把适用范围说成无限、把适用规模说反、和相邻概念混为一谈。",
    };
  }

  async function makeQuiz({ card, avoid }) {
    if (cfg.AI_MODE === "remote") {
      const res = await post("/quiz", { card: card, avoid: avoid || [] });
      return res.quiz;
    }
    await sleep(700 + Math.random() * 400);
    return mockQuiz(card, avoid);
  }

  /* ============================ 追问 ============================ */

  function bestBlock(question, card) {
    const q = norm(question);
    let best = null;
    let bestScore = 0;
    (card.blocks || []).forEach((b) => {
      const hay = norm((b.q || "") + (b.text || "") + (b.list || []).join(""));
      let score = 0;
      for (let i = 0; i < q.length - 1; i++) {
        if (hay.includes(q.slice(i, i + 2))) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
    });
    return bestScore >= 3 ? best : null;
  }

  function offTopicMock(question, card) {
    const q = norm(question);
    if (q.length > 16) return null;
    if (/例|为什么|怎么|如何|区别|解释|意思|关系|用|算|证明|再讲|不懂|没懂|为什/.test(q))
      return null;
    const hay = norm(
      (card.title || "") +
        (card.lead || "") +
        (card.blocks || []).map((b) => (b.q || "") + (b.text || "")).join("")
    );
    for (let i = 0; i < q.length - 1; i++) {
      if (hay.includes(q.slice(i, i + 2))) return null;
    }
    const sample = (card.blocks || [])[1] || (card.blocks || [])[0] || {};
    return (
      "这个问题和「" +
      card.title +
      "」没关系，我就不硬答了。这张卡能帮你理解 " +
      (sample.q ? "「" + sample.q.replace(/？$/, "") + "」这类问题" : "它的核心机制") +
      "，换个和卡片相关的问题试试？"
    );
  }

  async function ask({ question, card, history }) {
    if (cfg.AI_MODE === "remote") {
      const res = await post("/ask", { question, card, history: history || [] });
      if (res && res.off_topic) return { off_topic: true, reply: res.reply || "" };
      return { segments: res.segments || [] };
    }

    await sleep(800 + Math.random() * 500);

    const off = offTopicMock(question, card);
    if (off) return { off_topic: true, reply: off };

    const block = bestBlock(question, card);
    const label = block ? block.label : "核心内容";
    const bodyText = block ? block.text || (block.list || []).join("；") : card.lead;

    const segments = [
      {
        tag: "直接回答",
        text:
          "这张卡里和你的问题最接近的是「" +
          label +
          "」这一段：" +
          cut(bodyText, 220) +
          (block ? "" : "。如果你问的点不在这里，可以先把问题拆得更具体一些。"),
      },
      {
        tag: "举例说明",
        text:
          "放到具体场景里：本卡的自测题是「" +
          cut(card.quiz ? card.quiz.stem : "", 40) +
          "」。如果你能不翻资料把这个例子讲给同学听，并且说清理由，说明你已经能用了；只能背出结论，就还差一步。",
      },
      {
        tag: "一句话总结",
        text: card.memo || cut(card.lead, 46),
      },
    ];

    return { segments };
  }

  /* ============================ 评分 ============================ */

  function bigrams(s) {
    const t = (s || "").replace(/[\s，。、；：""''（）()【】\[\]!?！？.,;:/\\-]/g, "");
    const set = new Set();
    for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
    return set;
  }

  async function grade({ quiz, answer }) {
    if (cfg.AI_MODE === "remote") {
      return post("/grade", { quiz, answer, cardTitle: quiz.cardTitle || "" });
    }

    await sleep(500 + Math.random() * 400);

    if (quiz.type === "single") {
      const picked = Number(answer);
      const right = picked === quiz.answerIndex;
      const rightText = (quiz.options || [])[quiz.answerIndex] || "";
      return {
        score: right ? 100 : 0,
        verdict: right ? "答得扎实" : "需要复习",
        feedback: right
          ? "选对了。关键是能说清另外三个选项错在哪，而不只是记住正确项。"
          : "你选的是「" +
            ((quiz.options || [])[picked] || "") +
            "」，正确项是「" +
            rightText +
            "」。错误项通常是把相邻概念混为一谈，或者漏掉了限定条件。",
        hit: [],
        miss: right ? [] : ["正确项的关键区别"],
      };
    }

    const ref = quiz.reference || "";
    const A = bigrams(ref);
    const B = bigrams(answer || "");
    let hit = 0;
    A.forEach((g) => {
      if (B.has(g)) hit++;
    });
    const sim = A.size ? hit / A.size : 0;
    const score = Math.max(10, Math.min(100, Math.round(20 + sim * 90)));

    let verdict = "需要复习";
    let feedback = "和参考答案的重合度不高。先把关键词写出来，再补成句子。";
    if (score >= 78) {
      verdict = "答得扎实";
      feedback = "抓住了要点，可以对照参考答案看看有没有漏掉限定条件。";
    } else if (score >= 58) {
      verdict = "基本正确";
      feedback = "方向对了，但有一半的意思没说出来，对照参考答案补上缺失的那句。";
    }

    return { score, verdict, feedback, hit: [], miss: [] };
  }

  /* ============================ 远端 ============================ */

  async function post(path, body) {
    const url = cfg.API_BASE + path;
    let res;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (e) {
      // 相对路径 + file:// 打开：请求会发到 file:///api，浏览器直接拒绝
      if (location.protocol === "file:" && !/^https?:/i.test(url)) {
        throw new Error(
          "页面是用文件方式打开的，请求发不到后端。请先运行 python app.py，" +
            "再打开 http://127.0.0.1:8000/ 使用。"
        );
      }
      throw new Error("连不上后端服务（" + url + "），请确认 python app.py 已经启动。");
    }
    if (!res.ok) {
      // 后端出错时会带一句中文说明，优先把它显示给用户
      let msg = "";
      try {
        const data = await res.json();
        msg = data.error || data.message || "";
      } catch (e) {}
      throw new Error(msg || "接口返回 " + res.status + "，请稍后重试。");
    }
    return res.json();
  }

  return {
    checkInput,
    generateCard,
    makeQuiz,
    ask,
    grade,
    isMock: () => cfg.AI_MODE === "mock",
  };
})();

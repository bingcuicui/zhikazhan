/* ==========================================================================
   知卡栈 · 本地数据仓库
   --------------------------------------------------------------------------
   当前版本没有登录与后端，所有数据保存在浏览器 localStorage。
   页面只通过 Store 读写数据，将来换成后端 API 时，只需要替换这个文件的实现。

   数据结构（v3）：
   {
     version: 3,
     categories: ["大模型基础", …],          // 分类只有这些，可增删改
     cards: [{
       id, title,
       category,                            // 分类，必须来自 categories，""＝无分类
       tags: [],                            // 内容标签，AI 生成后可自由改
       lead, blocks[], summary, memo,
       quiz{ type, stem, options?, answerIndex?, reference, points? },
       highlights: { blockId: [{ text, nth }] }, // 用户自己划的高亮
       quizSeen: [题干],                     // 出过的题，下次出题避开
       source, favorite, mastered{}, note,
       tests: [{ at, score, type, stem }],
       edited, editAt, history[], createdAt, updatedAt
     }]
   }

   版本规则：人工修改直接覆盖当前内容，同时把上一版压进 history（栈底是最早的版本）。
   连续点「恢复上一版」＝第一次回到 AI 原稿，之后逐次回到上一次修改。
   ========================================================================== */

const Store = (function () {
  const KEY = ZKS_CONFIG.STORAGE_KEY;
  const VERSION = 3;
  const HISTORY_LIMIT = 8;
  const DEFAULT_CATEGORIES =
    typeof CHANNELS !== "undefined" ? CHANNELS.slice() : [];
  let memoryFallback = null;

  const clone = (v) => JSON.parse(JSON.stringify(v));

  /* ----------------------------- 初始化 ----------------------------- */

  function splitCard(raw) {
    const cats = DEFAULT_CATEGORIES;
    const channel = raw.channel || "";
    const category = cats.indexOf(channel) >= 0 ? channel : "";
    const tags = (raw.tags || []).filter(function (t) {
      return t && t !== channel && t !== category && cats.indexOf(t) < 0;
    });
    return { category: category, tags: tags };
  }

  function seed() {
    const now = new Date();
    const cards = [];

    PRESET_CARDS.forEach(function (raw) {
      const meta = raw._seed || {};
      const card = clone(raw);
      delete card._seed;
      card.id = card.id || "p-" + cards.length;
      const parts = splitCard(card);
      card.category = parts.category;
      card.tags = parts.tags;
      card.source = "preset";
      card.favorite = !!meta.favorite;
      card.mastered = meta.mastered ? clone(meta.mastered) : {};
      card.note = meta.note || "";
      card.tests = meta.tests ? clone(meta.tests) : [];
      card.quizSeen = [];
      card.highlights = {};
      card.edited = false;
      card.editAt = null;
      card.history = [];
      card.createdAt =
        meta.createdAt ||
        new Date(now.getTime() - (PRESET_CARDS.length - cards.length) * 86400000 * 6)
          .toISOString()
          .slice(0, 10);
      card.updatedAt = card.createdAt;
      cards.push(card);
    });

    (typeof SEED_MINE !== "undefined" ? SEED_MINE : []).forEach(function (raw, i) {
      const card = clone(raw);
      delete card._seed;
      card.id = card.id || "m-" + i;
      const parts = splitCard(card);
      card.category = parts.category;
      card.tags = parts.tags;
      card.source = "user";
      card.favorite = !!(raw._seed && raw._seed.favorite);
      card.mastered = {};
      card.note = (raw._seed && raw._seed.note) || "";
      card.tests = [];
      card.quizSeen = [];
      card.highlights = {};
      card.edited = !!(raw._seed && raw._seed.edited);
      card.editAt = card.edited ? new Date(now.getTime() - 86400000).toISOString() : null;
      card.history = [];
      card.createdAt =
        (raw._seed && raw._seed.createdAt) ||
        new Date(now.getTime() - (i + 2) * 86400000).toISOString().slice(0, 10);
      card.updatedAt = card.createdAt;
      cards.unshift(card);
    });

    return {
      version: VERSION,
      categories: DEFAULT_CATEGORIES.slice(),
      cards: cards,
      updatedAt: now.toISOString(),
    };
  }

  /** 老数据升级：把 channel 变成 category，从 tags 里剔掉学科名 */
  function migrate(d) {
    if (!d || !Array.isArray(d.cards)) return { state: seed(), changed: true };
    let changed = false;

    if (!Array.isArray(d.categories) || !d.categories.length) {
      d.categories = DEFAULT_CATEGORIES.slice();
      changed = true;
    }

    d.cards.forEach(function (c) {
      if (!c || typeof c !== "object") return;
      if (typeof c.category !== "string") {
        const ch = c.channel || "";
        c.category = d.categories.indexOf(ch) >= 0 ? ch : "";
        changed = true;
      }
      if (!Array.isArray(c.tags)) {
        c.tags = [];
        changed = true;
      }
      const cleaned = c.tags.filter(function (t) {
        return t && t !== c.category && t !== c.channel && d.categories.indexOf(t) < 0;
      });
      if (cleaned.length !== c.tags.length) {
        c.tags = cleaned;
        changed = true;
      }
      if (!Array.isArray(c.tests)) {
        c.tests = [];
        changed = true;
      }
      if (!Array.isArray(c.quizSeen)) {
        c.quizSeen = [];
        changed = true;
      }
      if (!c.highlights || typeof c.highlights !== "object") {
        c.highlights = {};
        changed = true;
      }
      if (c.channel !== undefined) {
        delete c.channel;
        changed = true;
      }
    });

    if (d.version !== VERSION) {
      d.version = VERSION;
      changed = true;
    }
    return { state: d, changed: changed };
  }

  function read() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) {
        const fresh = seed();
        localStorage.setItem(KEY, JSON.stringify(fresh));
        return fresh;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.cards)) return seed();
      const result = migrate(parsed);
      if (result.changed) localStorage.setItem(KEY, JSON.stringify(result.state));
      return result.state;
    } catch (e) {
      if (!memoryFallback) memoryFallback = seed();
      return memoryFallback;
    }
  }

  let state = null;

  function data() {
    if (!state) state = read();
    return state;
  }

  function persist() {
    data().updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {
      memoryFallback = state;
    }
    return state;
  }

  /* ----------------------------- 读 ----------------------------- */

  function all() {
    return data().cards.slice();
  }

  /** 卡片库可见范围：自己创建的 + 已收藏的预置卡 */
  function visible() {
    return data().cards.filter(function (c) {
      return c.source === "user" || c.favorite;
    });
  }

  function get(id) {
    return data().cards.find((c) => c.id === id) || null;
  }

  function byTag(tag) {
    return visible().filter(function (c) {
      return c.category === tag || (c.tags && c.tags.indexOf(tag) >= 0);
    });
  }

  function tagsInUse() {
    const set = [];
    visible().forEach(function (c) {
      (c.tags || []).forEach(function (t) {
        if (t && set.indexOf(t) < 0) set.push(t);
      });
    });
    return set;
  }

  /* ----------------------------- 分类 ----------------------------- */

  function categories() {
    return data().categories.slice();
  }

  function hasCategory(name) {
    return data().categories.indexOf(String(name || "").trim()) >= 0;
  }

  /** 每个分类下有多少张可见卡片，返回 { 分类名: 数量 } */
  function categoryCounts() {
    const map = {};
    data().categories.forEach((c) => (map[c] = 0));
    visible().forEach(function (c) {
      const key = c.category || "";
      if (key && map[key] === undefined) map[key] = 0;
      if (key) map[key] += 1;
    });
    return map;
  }

  function cardsInCategory(name) {
    return visible().filter(function (c) {
      return (c.category || "") === (name || "");
    });
  }

  function addCategory(name) {
    const n = String(name || "").trim().slice(0, 12);
    if (!n) return { ok: false, error: "分类名不能为空" };
    if (data().categories.indexOf(n) >= 0) return { ok: false, error: "已经有这个分类了" };
    data().categories.push(n);
    persist();
    return { ok: true, name: n };
  }

  function renameCategory(from, to) {
    const oldName = String(from || "").trim();
    const newName = String(to || "").trim().slice(0, 12);
    if (!oldName) return { ok: false, error: "找不到这个分类" };
    if (!newName) return { ok: false, error: "分类名不能为空" };
    if (newName === oldName) return { ok: false, error: "新名字和原来一样" };
    if (data().categories.indexOf(oldName) < 0) return { ok: false, error: "找不到这个分类" };
    if (data().categories.indexOf(newName) >= 0)
      return { ok: false, error: "已经有「" + newName + "」这个分类了" };

    data().categories = data().categories.map((c) => (c === oldName ? newName : c));
    let moved = 0;
    data().cards.forEach(function (c) {
      if (c.category === oldName) {
        c.category = newName;
        moved++;
      }
    });
    persist();
    return { ok: true, moved: moved, name: newName };
  }

  function removeCategory(name) {
    const n = String(name || "").trim();
    const idx = data().categories.indexOf(n);
    if (idx < 0) return { ok: false, error: "找不到这个分类" };
    data().categories.splice(idx, 1);
    let moved = 0;
    data().cards.forEach(function (c) {
      if (c.category === n) {
        c.category = "";
        moved++;
      }
    });
    persist();
    return { ok: true, moved: moved };
  }

  /* ----------------------------- 写 ----------------------------- */

  function snapshot(card) {
    return {
      title: card.title,
      lead: card.lead,
      blocks: clone(card.blocks || []),
      summary: card.summary,
      memo: card.memo,
      tags: (card.tags || []).slice(),
      category: card.category || "",
      savedAt: new Date().toISOString(),
    };
  }

  function add(card) {
    const now = new Date();
    const category = String(card.category || "").trim();
    const item = Object.assign(
      {
        id: "u-" + now.getTime().toString(36) + Math.random().toString(36).slice(2, 6),
        favorite: false,
        mastered: {},
        note: "",
        edited: false,
        editAt: null,
        history: [],
        tests: [],
        quizSeen: [],
        highlights: {},
        source: "user",
      },
      card,
      {
        category: category,
        tags: (card.tags || []).filter((t) => t && t !== category),
        createdAt: toDateStr(now),
        updatedAt: toDateStr(now),
      }
    );
    data().cards.unshift(item);
    persist();
    return item;
  }

  /**
   * 更新卡片
   * opts.markEdited：这是内容修改，把旧版本压栈、打上「已修改」标记
   */
  function update(id, patch, opts) {
    const card = get(id);
    if (!card) return null;

    if (opts && opts.markEdited) {
      if (!Array.isArray(card.history)) card.history = [];
      card.history.push(snapshot(card));
      if (card.history.length > HISTORY_LIMIT) card.history.shift();
    }

    Object.assign(card, patch);
    if (patch.tags) card.tags = patch.tags.filter((t) => t && t !== card.category);
    if (patch.category !== undefined) {
      card.category = String(patch.category || "").trim();
      // 分类改了以后，标签里如果混进同名项就清掉
      card.tags = (card.tags || []).filter((t) => t !== card.category);
    }
    card.updatedAt = toDateStr(new Date());
    if (opts && opts.markEdited) {
      card.edited = true;
      card.editAt = new Date().toISOString();
    }
    persist();
    return card;
  }

  function remove(id) {
    const idx = data().cards.findIndex((c) => c.id === id);
    if (idx < 0) return false;
    data().cards.splice(idx, 1);
    persist();
    return true;
  }

  function toggleFavorite(id) {
    const card = get(id);
    if (!card) return false;
    card.favorite = !card.favorite;
    persist();
    return card.favorite;
  }

  function toggleMastered(id, blockId) {
    const card = get(id);
    if (!card || !blockId) return false;
    if (!card.mastered) card.mastered = {};
    card.mastered[blockId] = !card.mastered[blockId];
    persist();
    return card.mastered[blockId];
  }

  function setNote(id, text, opts) {
    const card = get(id);
    if (!card) return null;
    card.note = text;
    card.updatedAt = toDateStr(new Date());
    // 笔记不算「内容修改」，只有第一次写才留一个修改标记
    if (opts && opts.firstFill) {
      card.edited = true;
      card.editAt = new Date().toISOString();
    }
    persist();
    return card;
  }

  function appendNote(id, text) {
    const card = get(id);
    if (!card) return null;
    const base = (card.note || "").trim();
    card.note = (base ? base + "\n\n" : "") + text;
    card.updatedAt = toDateStr(new Date());
    persist();
    return card;
  }

  /** 记录一次自测：分数 + 题型 + 题干（题干用于下次出题避开） */
  function recordTest(id, score, meta) {
    const card = get(id);
    if (!card) return null;
    if (!Array.isArray(card.tests)) card.tests = [];
    const m = meta || {};
    card.tests.push({
      at: new Date().toISOString(),
      score: score,
      type: m.type || "",
      stem: m.stem || "",
    });
    persist();
    return card;
  }

  /** 记住这道题已经出过，下一轮不再重复 */
  function pushQuizSeen(id, stem) {
    const card = get(id);
    if (!card || !stem) return;
    if (!Array.isArray(card.quizSeen)) card.quizSeen = [];
    if (card.quizSeen.indexOf(stem) < 0) card.quizSeen.push(stem);
    if (card.quizSeen.length > 16) card.quizSeen = card.quizSeen.slice(-16);
    persist();
  }

  /* ----------------------------- 高亮 ----------------------------- */

  function highlightsOf(card) {
    return (card && card.highlights) || {};
  }

  function addHighlight(id, blockId, text, nth) {
    const card = get(id);
    if (!card || !blockId || !text) return null;
    if (!card.highlights) card.highlights = {};
    const list = card.highlights[blockId] || (card.highlights[blockId] = []);
    const n = Math.max(0, Number(nth) || 0);
    if (!list.some((h) => h.text === text && h.nth === n)) {
      list.push({ text: text, nth: n });
      persist();
    }
    return card;
  }

  function removeHighlight(id, blockId, text, nth) {
    const card = get(id);
    if (!card || !card.highlights || !card.highlights[blockId]) return null;
    const n = Math.max(0, Number(nth) || 0);
    card.highlights[blockId] = card.highlights[blockId].filter(
      (h) => !(h.text === text && h.nth === n)
    );
    if (!card.highlights[blockId].length) delete card.highlights[blockId];
    persist();
    return card;
  }

  /** 恢复上一版：栈顶弹出并覆盖当前内容 */
  function restoreLast(id) {
    const card = get(id);
    if (!card || !Array.isArray(card.history) || !card.history.length) return null;
    const prev = card.history.pop();
    card.title = prev.title;
    card.lead = prev.lead;
    card.blocks = clone(prev.blocks);
    card.summary = prev.summary;
    card.memo = prev.memo;
    if (prev.tags) card.tags = prev.tags.slice();
    if (prev.category !== undefined) card.category = prev.category;
    card.updatedAt = toDateStr(new Date());
    card.editAt = card.history.length ? new Date().toISOString() : null;
    card.edited = card.history.length > 0;
    persist();
    return card;
  }

  function resetAll() {
    state = seed();
    persist();
    return state;
  }

  /* ----------------------------- 统计 ----------------------------- */

  function isMastered(card) {
    const blocks = card.blocks || [];
    if (!blocks.length) return false;
    return blocks.every((b) => card.mastered && card.mastered[b.id]);
  }

  function masteryCount(card) {
    const blocks = card.blocks || [];
    return blocks.filter((b) => card.mastered && card.mastered[b.id]).length;
  }

  function stats() {
    const mine = data().cards.filter((c) => c.source === "user");
    const vis = visible();
    const blocks = vis.reduce((n, c) => n + (c.blocks || []).length, 0);
    const doneBlocks = vis.reduce((n, c) => n + masteryCount(c), 0);
    return {
      created: mine.length,
      favorites: data().cards.filter((c) => c.favorite).length,
      tested: vis.filter((c) => Array.isArray(c.tests) && c.tests.length > 0).length,
      mastered: vis.filter((c) => isMastered(c)).length,
      notes: vis.filter((c) => c.note && c.note.trim()).length,
      visible: vis.length,
      total: data().cards.length,
      blocks: blocks,
      doneBlocks: doneBlocks,
      masteryPct: blocks ? Math.round((doneBlocks / blocks) * 100) : 0,
      categories: data().categories.length,
    };
  }

  /* ----------------------------- 工具 ----------------------------- */

  function toDateStr(d) {
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  return {
    all,
    visible,
    get,
    byTag,
    tagsInUse,
    categories,
    hasCategory,
    categoryCounts,
    cardsInCategory,
    addCategory,
    renameCategory,
    removeCategory,
    add,
    update,
    remove,
    toggleFavorite,
    toggleMastered,
    setNote,
    appendNote,
    recordTest,
    pushQuizSeen,
    highlightsOf,
    addHighlight,
    removeHighlight,
    restoreLast,
    resetAll,
    stats,
    isMastered,
    masteryCount,
  };
})();

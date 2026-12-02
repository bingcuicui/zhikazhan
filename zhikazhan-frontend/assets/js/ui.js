/* ==========================================================================
   知卡栈 · 公共 UI 工具
   图标 / 文本 / 轻提示 / 弹层 / 卡片缩略 / 分页
   ========================================================================== */

/* ----------------------------- 图标 ----------------------------- */

const ICONS = {
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20.5 20.5l-5-5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  heart:
    '<path d="M20 11.6 12 19.5l-8-7.9A4.7 4.7 0 0 1 12 5.1a4.7 4.7 0 0 1 8 6.5z"/>',
  heartFill:
    '<path d="M20 11.6 12 19.5l-8-7.9A4.7 4.7 0 0 1 12 5.1a4.7 4.7 0 0 1 8 6.5z" fill="currentColor" stroke="none"/>',
  check: '<path d="M5 12.5l4.4 4.4L19 6.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  edit:
    '<path d="M4 20h4L18.5 9.5a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5 17.5 10.5"/>',
  trash:
    '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6.5 7l.9 11.2A1.5 1.5 0 0 0 8.9 20h6.2a1.5 1.5 0 0 0 1.5-1.8L17.5 7"/><path d="M9.5 7V5h5v2"/>',
  spark:
    '<path d="M12 3.5l1.7 4.8 4.8 1.7-4.8 1.7L12 16.5l-1.7-4.8L5.5 10l4.8-1.7z"/><path d="M18 16.5l.7 1.9 1.8.6-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.6z"/>',
  arrowLeft: '<path d="M19 12H5.5"/><path d="M11 6l-5.5 6 5.5 6"/>',
  arrowRight: '<path d="M5 12h13.5"/><path d="M13 6l5.5 6-5.5 6"/>',
  clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 7.6V12l3 1.8"/>',
  book:
    '<path d="M4 5.6A1.6 1.6 0 0 1 5.6 4H11v16H5.6A1.6 1.6 0 0 1 4 18.4z"/><path d="M20 5.6A1.6 1.6 0 0 0 18.4 4H13v16h5.4a1.6 1.6 0 0 0 1.6-1.6z"/>',
  layers:
    '<path d="M12 3.2 3.2 7.6 12 12l8.8-4.4z"/><path d="M3.2 12.4 12 16.8l8.8-4.4"/><path d="M3.2 16.9 12 21.3l8.8-4.4"/>',
  refresh: '<path d="M20 11.2A8 8 0 1 0 18.4 17"/><path d="M20 4.5v6.7h-6.6"/>',
  send: '<path d="M4 12 20 4l-5.6 16-2.9-6.4z"/><path d="M11.5 13.6 20 4"/>',
  quiz:
    '<circle cx="12" cy="12" r="8.2"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.3 2.4c-.7.3-1 .8-1 1.5v.3"/><path d="M12 17h.01"/>',
  note:
    '<path d="M5 4h9.5L19 8.5V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M14.5 4v4.5H19"/>',
  eye: '<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.4"/>',
  restore: '<path d="M4 8.5V4.5h4"/><path d="M4.4 8.2A8 8 0 1 1 4.9 16"/>',
  filter: '<path d="M4 6.5h16l-6.2 7V20l-3.6 1.6V13.5z"/>',
  grid:
    '<rect x="4" y="4" width="7" height="7" rx=".8"/><rect x="13" y="4" width="7" height="7" rx=".8"/><rect x="4" y="13" width="7" height="7" rx=".8"/><rect x="13" y="13" width="7" height="7" rx=".8"/>',
  info: '<circle cx="12" cy="12" r="8.2"/><path d="M12 11v5.2"/><path d="M12 7.8h.01"/>',
  warning:
    '<path d="M12 4.2 3 20h18z"/><path d="M12 10v3.8"/><path d="M12 16.8h.01"/>',
  chevronDown: '<path d="M6.5 9.5 12 15l5.5-5.5"/>',
  chevronRight: '<path d="M9.5 6 15 12l-5.5 6"/>',
  chevronLeft: '<path d="M14.5 6 9 12l5.5 6"/>',
  empty:
    '<path d="M4 8.6 12 4l8 4.6v6.8L12 20l-8-4.6z"/><path d="M4 8.6 12 13.2l8-4.6"/><path d="M12 13.2V20"/>',
  print:
    '<path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="1"/><path d="M7 16h10v4H7z"/>',
  leaf:
    '<path d="M5 19c0-7 4.6-12 14-12 0 8-4.4 12.5-11 12.5"/><path d="M5 19c2-4.4 5-7 9-9"/>',
  bookmark:
    '<path d="M7 4h10v16l-5-3.6L7 20z"/>',
  stamp:
    '<path d="M9 4.5h6l-.6 5.2c-.1 1 .6 1.8 1.6 2.1l1.5.5c.9.3 1.5 1.1 1.5 2v.7H5v-.7c0-.9.6-1.7 1.5-2l1.5-.5c1-.3 1.7-1.1 1.6-2.1z"/><path d="M5 18h14"/>',
  tag: '<path d="M4 4h7l9 9-7 7-9-9z"/><circle cx="8.2" cy="8.2" r="1.2"/>',
  quote:
    '<path d="M9 7c-2.6 0-4 1.8-4 4.2 0 2 1.2 3.3 3 3.3 1.6 0 2.8-1.1 2.8-2.7 0-1.5-1-2.5-2.4-2.6.3-1 1.3-1.6 2.6-1.7z"/><path d="M18 7c-2.6 0-4 1.8-4 4.2 0 2 1.2 3.3 3 3.3 1.6 0 2.8-1.1 2.8-2.7 0-1.5-1-2.5-2.4-2.6.3-1 1.3-1.6 2.6-1.7z"/>',
  sort: '<path d="M7 5v14"/><path d="M3.5 8.5 7 5l3.5 3.5"/><path d="M17 19V5"/><path d="M13.5 15.5 17 19l3.5-3.5"/>',
  /* 以下取自 Lucide（ISC），用于装饰与标注 */
  feather:
    '<path d="M14.086 18.412A2 2 0 0 1 12.67 19H5v-7.672a2 2 0 0 1 .586-1.414L11.75 3.75a6 6 0 1 1 8.49 8.49z"/><path d="M16 8 2 22"/><path d="M17.488 15H9"/>',
  highlighter:
    '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  stickyNote:
    '<path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"/><path d="M15 3v5a1 1 0 0 0 1 1h5"/>',
  notebookPen:
    '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>',
  graduationCap:
    '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  sprout:
    '<path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3"/><path d="M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4"/><path d="M5 21h14"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  bookmarkCheck:
    '<path d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"/><path d="m9 10 2 2 4-4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  mousePointer:
    '<path d="M12.586 12.586 19 19"/><path d="M3.688 3.037a.497.497 0 0 0-.651.651l6.5 15.999a.501.501 0 0 0 .947-.062l1.569-6.083a2 2 0 0 1 1.448-1.479l6.124-1.579a.5.5 0 0 0 .063-.947z"/>',
};

function icon(name, size, extra) {
  const s = size || 16;
  const body = ICONS[name] || "";
  return (
    '<svg width="' +
    s +
    '" height="' +
    s +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ' +
    (extra || "") +
    ">" +
    body +
    "</svg>"
  );
}

/* ----------------------------- 文本 ----------------------------- */

function esc(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtMD(dateStr) {
  if (!dateStr) return "";
  const p = String(dateStr).slice(0, 10).split("-");
  return p[1] ? Number(p[1]) + "." + p[2] : dateStr;
}

function fmtCN(dateStr) {
  if (!dateStr) return "";
  const p = String(dateStr).slice(0, 10).split("-");
  if (p.length < 3) return dateStr;
  return p[0] + " 年 " + Number(p[1]) + " 月 " + Number(p[2]) + " 日";
}

function fmtRelative(iso) {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (isNaN(t)) return "";
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return min + " 分钟前";
  const h = Math.floor(min / 60);
  if (h < 24) return h + " 小时前";
  const d = Math.floor(h / 24);
  if (d < 30) return d + " 天前";
  return String(iso).slice(0, 10);
}

function debounce(fn, wait) {
  let timer = null;
  return function () {
    const args = arguments;
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(null, args), wait || 220);
  };
}

/** 分类：来自 Store.categories()，"" 表示无分类 */
function categoryOf(card) {
  return String((card && card.category) || "");
}

function catLabel(card) {
  return categoryOf(card) || "无分类";
}

/** 内容标签（不含分类） */
function tagListOf(card) {
  const cat = categoryOf(card);
  return ((card && card.tags) || []).filter(function (t) {
    return t && t !== cat;
  });
}

/** 分类排最前，后面跟内容标签：用于搜索与整体展示 */
function tagsOf(card) {
  const out = [];
  const c = categoryOf(card);
  if (c) out.push(c);
  tagListOf(card).forEach(function (t) {
    if (out.indexOf(t) < 0) out.push(t);
  });
  return out.length ? out : ["无分类"];
}

/** 取分类作为主色；没有分类就用第一个标签 */
function primaryTag(card) {
  const c = categoryOf(card);
  if (c) return c;
  const tags = tagListOf(card);
  return tags[0] || "无分类";
}

/**
 * 详情页 / 预览用的角标组：分类用胶带样式（实心），标签用轻描边样式。
 * 让「分类只能从固定列表里选」这件事在视觉上就能看出来。
 */
function chipsHTML(card, opts) {
  const o = opts || {};
  const cat = categoryOf(card);
  const tags = tagListOf(card);
  let html = "";
  if (cat || o.showNone !== false) {
    html +=
      '<span class="tape' +
      (cat ? "" : " is-none") +
      '" style="' +
      tagStyle(cat || "无分类") +
      '">' +
      esc(cat || "无分类") +
      "</span>";
  }
  html += tags
    .map(function (t) {
      return (
        '<span class="chip-tag" style="' + tagStyle(t) + '">' + esc(t) + "</span>"
      );
    })
    .join("");
  return html;
}

/**
 * 标签配色：预置学科固定一套莫兰迪色，自建标签按名字哈希落进同一套调色板，
 * 保证「同名同色、不同名尽量不同色」。
 */
const TAG_PALETTE = [
  ["#5d7a94", "#e9f0f5"],
  ["#756b98", "#eeecf6"],
  ["#5d7452", "#e8efe2"],
  ["#a56a60", "#f7e8e4"],
  ["#48827a", "#e4f0ed"],
  ["#a07f3a", "#f8efda"],
  ["#94684f", "#f6e9e1"],
  ["#77783f", "#f1f1dc"],
  ["#4f757a", "#e6f0f1"],
  ["#a06f66", "#f7eae6"],
];
const TAG_INDEX = {
  大模型基础: 0,
  深度学习: 1,
  提示工程: 2,
  知识增强: 3,
  智能体: 4,
  多模态: 5,
  评估与安全: 6,
  计算机核心: 7,
  通用理科: 8,
  文科类: 9,
};

/** 返回可直接塞进 style="" 的两条 CSS 变量 */
function tagStyle(name) {
  const key = String(name || "未分类");
  let i = TAG_INDEX[key];
  if (i == null) {
    let h = 11;
    for (let k = 0; k < key.length; k++) h = (h * 29 + key.charCodeAt(k)) % 9973;
    i = h % TAG_PALETTE.length;
  }
  const pair = TAG_PALETTE[i % TAG_PALETTE.length];
  return "--tag:" + pair[0] + ";--tag-soft:" + pair[1];
}

/**
 * 卡片底色：米 / 绿 / 粉 三种极淡色，按 id 稳定分配。
 * 同一张卡在首页、卡片库、详情页拿到同一个颜色。
 */
function tintOf(card) {
  const key = String((card && (card.id || card.title)) || "");
  let h = 7;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) % 9973;
  }
  return ["cream", "green", "pink"][h % 3];
}

/** 段落标题：把「易错点」统一显示成「易错提醒」 */
function blockLabel(b) {
  const l = (b && b.label) || "要点";
  return l.indexOf("易错") >= 0 ? "易错提醒" : l;
}

/* ----------------------------- 公式与正文 ----------------------------- */

/**
 * 正文渲染：转义 + LaTeX 公式。
 * 公式写在 $...$（行内）或 $$...$$（独占一行）里，交给本地 KaTeX 渲染；
 * KaTeX 不可用时退回原样显示，不让整段文字消失。
 */
const MATH_RE = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;

function mathHTML(src, display) {
  const code = String(src == null ? "" : src).trim();
  if (!code) return "";
  if (typeof katex === "undefined") {
    return '<code class="math-src">' + esc(code) + "</code>";
  }
  try {
    return katex.renderToString(code, {
      displayMode: !!display,
      throwOnError: false,
      strict: false,
      errorColor: "#a5705f",
      output: "html",
    });
  } catch (err) {
    return '<code class="math-src">' + esc(code) + "</code>";
  }
}

function renderText(text) {
  const raw = String(text == null ? "" : text);
  let out = "";
  let last = 0;
  let m;
  MATH_RE.lastIndex = 0;
  while ((m = MATH_RE.exec(raw))) {
    out += esc(raw.slice(last, m.index));
    const display = m[1] != null;
    out += mathHTML(display ? m[1] : m[2], display);
    last = m.index + m[0].length;
  }
  out += esc(raw.slice(last));
  return out;
}

/* ----------------------------- 用户高亮 ----------------------------- */

/** 在 hay 里数 needle 出现了几次（含重叠不计，按不重叠算） */
function countOccurrences(hay, needle) {
  if (!needle) return 0;
  let n = 0;
  let i = 0;
  while ((i = hay.indexOf(needle, i)) >= 0) {
    n++;
    i += needle.length;
  }
  return n;
}

/**
 * 把 root 里第 nth 次出现的 text 包成 <mark class="user-hl">。
 * 只处理落在单个文本节点里的情况（跨节点的极少见，跳过不影响阅读）。
 */
function wrapNthOccurrence(root, text, nth) {
  if (!text) return null;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: function (node) {
      if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
      const p = node.parentNode;
      if (!p) return NodeFilter.FILTER_REJECT;
      if (p.closest && (p.closest(".katex") || p.closest("mark")))
        return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let seen = 0;
  let node;
  while ((node = walker.nextNode())) {
    let from = 0;
    let at;
    while ((at = node.nodeValue.indexOf(text, from)) >= 0) {
      if (seen === nth) {
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + text.length);
        const mk = document.createElement("mark");
        mk.className = "user-hl";
        mk.title = "点一下取消高亮";
        mk.dataset.hlText = text;
        mk.dataset.hlNth = String(nth);
        try {
          range.surroundContents(mk);
          return mk;
        } catch (err) {
          return null;
        }
      }
      seen++;
      from = at + text.length;
    }
  }
  return null;
}

/** 按存储的 { text, nth } 列表给一段 DOM 打上高亮 */
function applyHighlights(root, specs) {
  (specs || []).forEach(function (sp) {
    if (sp && sp.text) wrapNthOccurrence(root, sp.text, sp.nth || 0);
  });
}

/* ----------------------------- 轻提示 ----------------------------- */

/**
 * 搜索命中：把查询词原样标出来（先转义再配，避免破坏标签）
 * 只用于卡片库里展示，不影响数据
 */
function hlQuery(text, q) {
  const raw = String(text == null ? "" : text);
  const needle = String(q == null ? "" : q).trim();
  const safe = esc(raw);
  if (!needle) return safe;
  const n = esc(needle).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!n) return safe;
  return safe.replace(new RegExp(n, "gi"), '<mark class="mark-hit">$&</mark>');
}

/**
 * 搜索命中：返回卡片上「看得见」的那处文字与位置。
 * 列表只收有命中的卡，并且一定指得出命中在哪，避免出现「点进去找不到这个词」。
 * 顺序＝用户在卡片上看到的顺序：标题 → 一句话 → 标签 → 正文 → 小结 → 便签 → 笔记。
 */
function searchHit(card, q) {
  const needle = String(q == null ? "" : q).trim().toLowerCase();
  if (!needle || !card) return null;
  const has = function (s) {
    return String(s == null ? "" : s).toLowerCase().indexOf(needle) >= 0;
  };

  if (has(card.title)) return { scope: "title", text: card.title };
  if (has(card.lead)) return { scope: "lead", text: card.lead };

  const cat = categoryOf(card);
  if (cat && has(cat))
    return { scope: "category", label: "分类", text: cat, tag: cat };

  const tags = tagListOf(card);
  for (let t = 0; t < tags.length; t++) {
    if (has(tags[t])) return { scope: "tag", label: "标签", text: tags[t], tag: tags[t] };
  }

  const blocks = card.blocks || [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const body = String(b.text || (b.list || []).join("｜"));
    if (has(body))
      return { scope: "body", label: "第 " + (i + 1) + " 段", text: body, target: b.id };
    if (has(b.q)) return { scope: "body", label: "提问", text: b.q, target: b.id };
  }
  if (has(card.summary))
    return { scope: "summary", label: "本卡小结", text: card.summary };
  if (has(card.memo)) return { scope: "memo", label: "One line", text: card.memo };
  if (has(card.note)) return { scope: "note", label: "我的笔记", text: card.note };
  return null;
}

function ensureToastWrap() {
  let w = document.querySelector(".toast-wrap");
  if (!w) {
    w = document.createElement("div");
    w.className = "toast-wrap";
    document.body.appendChild(w);
  }
  return w;
}

function toast(msg) {
  const wrap = ensureToastWrap();
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = icon("check", 15) + "<span>" + esc(msg) + "</span>";
  wrap.appendChild(el);
  setTimeout(() => {
    el.classList.add("is-out");
    setTimeout(() => el.remove(), 320);
  }, 2100);
}

/* ----------------------------- 弹层 ----------------------------- */

function openModal(opts) {
  const mask = document.createElement("div");
  mask.className = "modal-mask";
  mask.innerHTML =
    '<div class="modal-panel" role="dialog" aria-modal="true" aria-label="' +
    esc(opts.title || "对话框") +
    '">' +
    '<div class="modal-head"><h3>' +
    esc(opts.title || "") +
    "</h3>" +
    '<button class="icon-btn" data-close aria-label="关闭">' +
    icon("x", 16) +
    "</button></div>" +
    '<div class="modal-body">' +
    (opts.body || "") +
    "</div>" +
    (opts.footer ? '<div class="modal-foot">' + opts.footer + "</div>" : "") +
    "</div>";

  document.body.appendChild(mask);
  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  function close() {
    mask.remove();
    document.body.style.overflow = prevOverflow;
    document.removeEventListener("keydown", onKey);
    if (opts.onClose) opts.onClose();
  }
  function onKey(e) {
    if (e.key === "Escape") close();
  }
  mask.addEventListener("click", (e) => {
    if (e.target === mask) close();
    if (e.target.closest("[data-close]")) close();
  });
  document.addEventListener("keydown", onKey);

  const panel = mask.querySelector(".modal-panel");
  const focusable = panel.querySelector("input,textarea,button");
  if (focusable) setTimeout(() => focusable.focus(), 60);

  return { el: mask, panel: panel, close: close };
}

function confirmDialog(opts) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => {
      if (settled) return;
      settled = true;
      resolve(v);
    };
    const m = openModal({
      title: opts.title || "确认操作",
      body:
        '<p style="margin:0;font-size:13.5px;line-height:1.9;color:var(--ink-2)">' +
        esc(opts.text || "") +
        "</p>",
      footer:
        '<button class="btn btn-sm" data-close>取消</button>' +
        '<button class="btn btn-sm ' +
        (opts.danger ? "btn-danger" : "btn-primary") +
        '" data-ok>' +
        esc(opts.okText || "确定") +
        "</button>",
      onClose: () => done(false),
    });
    m.panel.querySelector("[data-ok]").addEventListener("click", () => {
      done(true);
      m.close();
    });
  });
}

/* ----------------------------- 卡片缩略 ----------------------------- */

/** 首页 / 标签弹层用的小卡（带收藏） */
function miniCardHTML(card) {
  const cat = catLabel(card);
  const none = !categoryOf(card);
  const total = (card.blocks || []).length;
  return (
    '<div class="m-card' +
    (card.favorite ? " is-fav" : "") +
    '" data-id="' +
    esc(card.id) +
    '" data-tint="' +
    tintOf(card) +
    '" style="--tilt:' +
    (card.favorite ? "-0.6deg" : "-1deg") +
    ";" +
    tagStyle(cat) +
    '">' +
    '<a href="card.html?id=' +
    encodeURIComponent(card.id) +
    '" aria-label="' +
    esc(card.title) +
    '" style="position:absolute;inset:0;z-index:1;border-radius:3px"></a>' +
    '<span class="tape' +
    (none ? " is-none" : "") +
    '" data-tag="' +
    esc(cat) +
    '" style="' +
    tagStyle(cat) +
    '">' +
    esc(cat) +
    "</span>" +
    '<button class="fav' +
    (card.favorite ? " is-on" : "") +
    '" data-fav="' +
    esc(card.id) +
    '" aria-label="' +
    (card.favorite ? "取消收藏" : "收藏") +
    '" aria-pressed="' +
    (card.favorite ? "true" : "false") +
    '" style="z-index:2">' +
    icon(card.favorite ? "heartFill" : "heart", 14) +
    "</button>" +
    '<h3 class="m-title">' +
    esc(card.title) +
    "</h3>" +
    '<p class="m-lead">' +
    esc(card.lead) +
    "</p>" +
    '<div class="m-meta"><span>' +
    total +
    " 个问题</span><span style=\"color:#ddd5c5\">·</span><span>" +
    fmtMD(card.createdAt) +
    "</span>" +
    "</div></div>"
  );
}

/** 详情页链接：搜索状态下带上关键词与命中段落，点进去能直接落到那一段 */
function cardHref(card, q) {
  let url = "card.html?id=" + encodeURIComponent(card.id);
  const needle = String(q == null ? "" : q).trim();
  if (!needle) return url;
  const hit = searchHit(card, q);
  url += "&q=" + encodeURIComponent(needle);
  if (hit && hit.target) url += "&b=" + encodeURIComponent(hit.target);
  return url;
}

/** 卡片库用的便签卡 */
function libCardHTML(card, q) {
  const cat = catLabel(card);
  const none = !categoryOf(card);
  const total = (card.blocks || []).length;
  const done = Store.masteryCount(card);
  const mastered = Store.isMastered(card);
  const tags = tagListOf(card).slice(0, 3);
  const tested = Array.isArray(card.tests) && card.tests.length
    ? card.tests[card.tests.length - 1].score
    : null;

  return (
    '<article class="lib-card" data-id="' +
    esc(card.id) +
    '" data-tint="' +
    tintOf(card) +
    '" data-tag="' +
    esc(cat) +
    '" style="' +
    tagStyle(cat) +
    '">' +
    '<div class="acts">' +
    '<button class="icon-btn' +
    (card.favorite ? " is-on" : "") +
    '" data-act="fav" title="' +
    (card.favorite ? "取消收藏" : "收藏") +
    '" aria-label="' +
    (card.favorite ? "取消收藏" : "收藏") +
    '">' +
    icon(card.favorite ? "heartFill" : "heart", 16) +
    "</button>" +
    '<button class="icon-btn" data-act="edit" title="编辑" aria-label="编辑">' +
    icon("edit", 16) +
    "</button>" +
    '<button class="icon-btn" data-act="del" title="删除" aria-label="删除">' +
    icon("trash", 16) +
    "</button></div>" +
    '<button class="tape tag-link lib-tag' +
    (none ? " is-none" : "") +
    '" data-tag-jump="' +
    esc(cat) +
    '">' +
    hlQuery(cat, q) +
    "</button>" +
    '<a class="lib-title" href="' +
    cardHref(card, q) +
    '">' +
    hlQuery(card.title, q) +
    "</a>" +
    '<p class="lib-lead">' +
    hlQuery(card.lead, q) +
    "</p>" +
    (tags.length
      ? '<div class="lib-tags">' +
        tags
          .map(function (t) {
            return (
              '<button class="chip-tag" data-tag-jump="' +
              esc(t) +
              '" style="' +
              tagStyle(t) +
              '">' +
              hlQuery(t, q) +
              "</button>"
            );
          })
          .join("") +
        "</div>"
      : "") +
    hitSnippetHTML(card, q) +
    '<div class="lib-foot">' +
    "<span>" +
    fmtMD(card.createdAt) +
    " 建卡</span>" +
    '<span class="dot">·</span>' +
    '<span class="lib-state ' +
    (mastered ? "is-done" : "") +
    '">' +
    (mastered ? "已掌握" : "掌握 " + done + "/" + total) +
    "</span>" +
    '<span class="dot">·</span>' +
    '<span class="lib-state ' +
    (tested !== null ? "is-done" : "is-todo") +
    '">' +
    (tested !== null ? "自测 " + tested + " 分" : "待自测") +
    "</span>" +
    (card.note && card.note.trim()
      ? '<span class="dot">·</span><span>有笔记</span>'
      : "") +
    (card.edited
      ? '<span class="dot">·</span><span style="color:var(--sage-deep)">已修改</span>'
      : "") +
    "</div></article>"
  );
}

/** 搜索命中在正文里时，抽一小段带高亮的上下文，让用户知道"为什么这张卡被搜出来" */
function hitSnippetHTML(card, q) {
  const hit = searchHit(card, q);
  if (!hit) return "";
  // 标题 / 一句话里已经高亮，不必再引一遍
  if (hit.scope === "title" || hit.scope === "lead") return "";
  // 标签 / 分类就是卡片上那枚角标，已经高亮了
  if (hit.scope === "category") return "";
  if (hit.scope === "tag" && hit.tag === primaryTag(card)) return "";

  const needle = String(q).trim();
  const src = String(hit.text || "");
  const at = src.toLowerCase().indexOf(needle.toLowerCase());
  const from = Math.max(0, at - 14);
  const to = Math.min(src.length, at + needle.length + 24);
  const excerpt =
    (from > 0 ? "…" : "") + src.slice(from, to) + (to < src.length ? "…" : "");
  return (
    '<p class="lib-hit">' +
    icon("search", 11) +
    "<span>" +
    '<i class="lib-hit-where">' +
    esc(hit.label || "") +
    "</i>" +
    hlQuery(excerpt, q) +
    "</span></p>"
  );
}

function emptyHTML(title, text, actionHTML, iconName) {
  return (
    '<div class="empty-state">' +
    '<div style="color:#cfc7b6;display:flex;justify-content:center;margin-bottom:12px">' +
    icon(iconName || "empty", 34) +
    "</div>" +
    '<p style="margin:0;font-size:14px;color:var(--ink-2);font-weight:600">' +
    esc(title) +
    "</p>" +
    '<p style="margin:6px 0 0;font-size:12.5px;color:var(--ink-4);line-height:1.8">' +
    esc(text || "") +
    "</p>" +
    (actionHTML ? '<div style="margin-top:16px">' + actionHTML + "</div>" : "") +
    "</div>"
  );
}

/* ----------------------------- 分页 ----------------------------- */

function pageNumbers(current, total) {
  const out = [];
  if (total <= 7) {
    for (let i = 1; i <= total; i++) out.push(i);
    return out;
  }
  out.push(1);
  let start = Math.max(2, current - 1);
  let end = Math.min(total - 1, current + 1);
  if (current <= 3) {
    start = 2;
    end = 5;
  }
  if (current >= total - 2) {
    start = total - 4;
    end = total - 1;
  }
  if (start > 2) out.push("…");
  for (let i = start; i <= end; i++) out.push(i);
  if (end < total - 1) out.push("…");
  out.push(total);
  return out;
}

function pagerHTML(current, total) {
  if (total <= 1) return "";
  const nums = pageNumbers(current, total)
    .map(function (n) {
      if (n === "…")
        return '<span class="pager-btn" style="cursor:default">…</span>';
      return (
        '<button class="pager-btn' +
        (n === current ? " is-on" : "") +
        '" data-page="' +
        n +
        '" aria-label="第 ' +
        n +
        ' 页"' +
        (n === current ? ' aria-current="page"' : "") +
        ">" +
        n +
        "</button>"
      );
    })
    .join("");
  return (
    '<nav class="pager" aria-label="分页">' +
    '<button class="pager-btn" data-page="' +
    (current - 1) +
    '"' +
    (current <= 1 ? " disabled" : "") +
    ' aria-label="上一页">' +
    icon("chevronLeft", 14) +
    "</button>" +
    nums +
    '<button class="pager-btn" data-page="' +
    (current + 1) +
    '"' +
    (current >= total ? " disabled" : "") +
    ' aria-label="下一页">' +
    icon("chevronRight", 14) +
    "</button>" +
    '<span class="pager-jump">跳至<input type="number" min="1" max="' +
    total +
    '" value="' +
    current +
    '" data-pager-jump aria-label="跳转页码">页</span>' +
    "</nav>"
  );
}

/* ==========================================================================
   知卡栈 · 卡片详情
   一张 A4 感的手写卡：左提问栏（霞鹜文楷）/ 右笔记栏 / 底部小结 + 便签
   交互：定位高亮 / 掌握勾选 / 我的笔记 / 编辑与版本回退 / 划词设答案 /
         追问（批注纸）/ 测一测 / 打印 / 删除
   ========================================================================== */

(function () {
  const params = new URLSearchParams(location.search);
  const cardId = params.get("id");
  let card = cardId ? Store.get(cardId) : null;

  const $root = document.getElementById("card-root");
  const $ask = document.getElementById("ask-section");

  if (!card) {
    $root.innerHTML =
      '<div style="padding:80px 0">' +
      emptyHTML(
        "没有找到这张卡片",
        "可能是链接不对，或者它已经被删除了。",
        '<a href="library.html" class="btn btn-sm">回卡片库</a>'
      ) +
      "</div>";
    return;
  }

  document.title = card.title + " · 知卡栈";

  let chat = [];
  let sending = false;
  let selTool = null;

  /* ----------------------------- 小工具 ----------------------------- */

  function pad(n) {
    return String(n).padStart(2, "0");
  }

  function fmtTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return (
      d.getFullYear() +
      " 年 " +
      (d.getMonth() + 1) +
      " 月 " +
      d.getDate() +
      " 日 " +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes())
    );
  }

  function masteryOf() {
    const total = (card.blocks || []).length;
    return { done: Store.masteryCount(card), total: total };
  }

  function plain(block) {
    return block.text || (block.list || []).join("；");
  }

  /* ----------------------------- 结构 ----------------------------- */

  function actionBar() {
    return (
      '<div class="no-print" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0 14px">' +
      '<div class="crumb">' +
      '<a href="library.html">' +
      icon("arrowLeft", 14) +
      "返回卡片库</a>" +
      '<span aria-hidden="true">·</span>' +
      "<span>卡片详情</span>" +
      "</div>" +
      '<div class="detail-actions">' +
      '<button class="icon-btn' +
      (card.favorite ? " is-on" : "") +
      '" data-act="fav" title="' +
      (card.favorite ? "取消收藏" : "加入收藏") +
      '" aria-label="' +
      (card.favorite ? "取消收藏" : "加入收藏") +
      '">' +
      icon(card.favorite ? "heartFill" : "heart", 17) +
      "</button>" +
      '<button class="btn btn-sm" data-act="quiz">' +
      icon("quiz", 14) +
      "测一测</button>" +
      '<button class="btn btn-sm" data-act="edit">' +
      icon("edit", 14) +
      "编辑</button>" +
      '<button class="icon-btn" data-act="print" title="打印这张卡" aria-label="打印">' +
      icon("print", 16) +
      "</button>" +
      '<button class="icon-btn" data-act="del" title="删除这张卡" aria-label="删除">' +
      icon("trash", 16) +
      "</button>" +
      "</div></div>"
    );
  }

  function headHTML() {
    const badge = card.edited
      ? '<span class="badge-edited" title="在 ' +
        esc(fmtTime(card.editAt)) +
        ' 修改过">' +
        icon("check", 10) +
        "已修改" +
        (card.history && card.history.length
          ? " · " + card.history.length + " 个历史版本"
          : "") +
        "</span>"
      : "";
    const sourceTag =
      card.source === "user"
        ? '<span class="tag-plain">我创建的</span>'
        : '<span class="tag-plain">预置卡片</span>';

    return (
      '<div class="sheet-head">' +
      '<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">' +
      '<div class="flex flex-wrap items-center gap-1.5">' +
      chipsHTML(card) +
      sourceTag +
      badge +
      "</div>" +
      '<div class="flex items-center gap-1.5" style="font-size:10.5px;color:var(--ink-4)">' +
      "<span>" +
      fmtMD(card.createdAt) +
      " 建卡</span>" +
      '<span style="color:#ddd5c5">·</span>' +
      "<span>" +
      fmtMD(card.updatedAt) +
      " 更新</span>" +
      "</div></div>" +
      '<h1 class="sheet-title">' +
      esc(card.title) +
      "</h1>" +
      '<p class="sheet-lead">' +
      renderText(card.lead) +
      "</p></div>"
    );
  }

  function qRailHTML() {
    const m = masteryOf();
    return (
      '<aside class="q-rail">' +
      '<div class="q-rail-head"><b>提问清单</b><span id="q-progress">' +
      m.done +
      " / " +
      m.total +
      "</span></div>" +
      '<div class="q-list">' +
      (card.blocks || [])
        .map(function (b, i) {
          const on = card.mastered && card.mastered[b.id];
          const linked = b.anchor && b.anchor !== b.id;
          return (
            '<div class="q-item' +
            (i === 0 ? " is-active" : "") +
            (on ? " is-mastered" : "") +
            '" data-qblock="' +
            b.id +
            '" data-target="' +
            (b.anchor || b.id) +
            '">' +
            '<span class="q-dot' +
            (on ? " is-on" : "") +
            '" data-dot="' +
            b.id +
            '" role="checkbox" aria-checked="' +
            (on ? "true" : "false") +
            '" aria-label="标记「' +
            esc(b.q) +
            '」为已掌握" tabindex="0">' +
            (on ? icon("check", 9) : "") +
            "</span>" +
            '<span class="q-text">' +
            renderText(b.q) +
            "</span>" +
            (linked
              ? '<span class="q-link" title="答案取自另一段正文">' +
                icon("link", 11) +
                "</span>"
              : "") +
            "</div>"
          );
        })
        .join("") +
      "</div>" +
      '<p class="q-hint">点击问题快速定位对应内容，圆圈可标记是否掌握。</p>' +
      "</aside>"
    );
  }

  function blocksHTML() {
    return (card.blocks || [])
      .map(function (b) {
        const pit = blockLabel(b) === "易错提醒";
        let inner;
        if (b.list && b.list.length) {
          inner =
            '<ul class="block-list">' +
            b.list
              .map(function (li) {
                return "<li>" + renderText(li) + "</li>";
              })
              .join("") +
            "</ul>";
        } else {
          inner =
            '<p class="block-body" style="margin:0">' +
            renderText(b.text || "") +
            "</p>";
        }
        const label =
          '<div class="block-label">' +
          icon(pit ? "warning" : "leaf", 13) +
          esc(blockLabel(b)) +
          "</div>";

        if (pit) {
          return (
            '<div class="sticky-pitfall scroll-mt-24" id="blk-' +
            b.id +
            '" data-block-id="' +
            b.id +
            '">' +
            label +
            '<div style="position:relative">' +
            inner +
            "</div></div>"
          );
        }
        return (
          '<div class="block scroll-mt-24" id="blk-' +
          b.id +
          '" data-block-id="' +
          b.id +
          '">' +
          label +
          inner +
          "</div>"
        );
      })
      .join("");
  }

  function noteHTML() {
    return (
      '<div class="my-note">' +
      '<div class="my-note-head">' +
      '<span class="note-label">' +
      icon("notebookPen", 13) +
      "我的笔记</span>" +
      '<span class="note-state" id="note-state">' +
      (card.note ? "已保存" : "还没写") +
      "</span></div>" +
      '<div class="note-sheet">' +
      '<textarea id="note-input" class="note-area" rows="3" aria-label="我的笔记" placeholder="写下自己的想法、一个例子，或还没想通的地方…">' +
      esc(card.note || "") +
      "</textarea></div>" +
      "</div>"
    );
  }

  function footHTML() {
    return (
      '<div class="sheet-foot">' +
      '<div class="summary-block"><div class="block-label">' +
      icon("bookmark", 13) +
      "本卡小结</div>" +
      '<p class="block-body" style="margin:0">' +
      renderText(card.summary) +
      "</p></div>" +
      '<div class="summary-foot">' +
      '<p class="field-hint" style="margin:0;max-width:24em">这张卡的内容可以随时改；每次保存都会留下上一版，随时能退回去。</p>' +
      '<div class="memo"><span class="memo-label">One line</span>' +
      renderText(card.memo) +
      "</div></div></div>"
    );
  }

  function renderCard() {
    $root.innerHTML =
      actionBar() +
      '<article class="sheet" id="card-sheet" data-tint="' +
      tintOf(card) +
      '">' +
      headHTML() +
      '<div class="sheet-body">' +
      qRailHTML() +
      '<div class="notes" id="notes-area">' +
      blocksHTML() +
      noteHTML() +
      "</div></div>" +
      footHTML() +
      "</article>";
    document.title = card.title + " · 知卡栈";
    const note = document.getElementById("note-input");
    if (note) autoGrow(note);
    // 用户自己划的高亮，重绘后按存储的 {text, nth} 补回去
    applyStoredHighlights();
    // 重绘后（存笔记、保存编辑）把搜索高亮补回去
    if (findQuery && findBar) paintHits();
  }

  /** 把 Store 里记的高亮重新画到正文上 */
  function applyStoredHighlights() {
    const specs = Store.highlightsOf(card);
    Object.keys(specs).forEach(function (bid) {
      const el = document.getElementById("blk-" + bid);
      if (el) applyHighlights(el, specs[bid]);
    });
  }

  function autoGrow(el) {
    el.style.height = "auto";
    el.style.height = Math.max(84, el.scrollHeight) + "px";
  }

  /* ----------------------------- 卡片交互 ----------------------------- */

  function clearPickFlash() {
    document.querySelectorAll("mark.pick-flash").forEach(function (mk) {
      const p = mk.parentNode;
      if (!p) return;
      while (mk.firstChild) p.insertBefore(mk.firstChild, mk);
      p.removeChild(mk);
      p.normalize();
    });
  }

  /** 把某段文字包成高亮，找不到（跨节点）就返回 null */
  function wrapText(root, text) {
    const t = (text || "").trim();
    if (!t) return null;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      const i = node.nodeValue.indexOf(t);
      if (i < 0) continue;
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + t.length);
      const mk = document.createElement("mark");
      mk.className = "pick-flash";
      try {
        range.surroundContents(mk);
        return mk;
      } catch (err) {
        return null;
      }
    }
    return null;
  }

  function focusBlock(qid) {
    const b = (card.blocks || []).filter(function (x) {
      return x.id === qid;
    })[0];
    const target = (b && b.anchor) || qid;

    document.querySelectorAll(".q-item").forEach(function (el) {
      el.classList.toggle("is-active", el.getAttribute("data-qblock") === qid);
    });

    const blk = document.getElementById("blk-" + target);
    if (!blk) return;

    clearPickFlash();
    const mk = b && b.anchorText ? wrapText(blk, b.anchorText) : null;
    if (mk) {
      mk.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    blk.classList.remove("flash");
    void blk.offsetWidth;
    blk.classList.add("flash");
    blk.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function toggleMastered(id) {
    const on = Store.toggleMastered(card.id, id);
    const dot = document.querySelector('[data-dot="' + id + '"]');
    const row = document.querySelector('[data-qblock="' + id + '"]');
    if (dot) {
      dot.classList.toggle("is-on", on);
      dot.setAttribute("aria-checked", on ? "true" : "false");
      dot.innerHTML = on ? icon("check", 9) : "";
    }
    if (row) row.classList.toggle("is-mastered", on);

    const m = masteryOf();
    const p = document.getElementById("q-progress");
    if (p) p.textContent = m.done + " / " + m.total;
    if (m.total && m.done === m.total) toast("这张卡已经全部掌握");
  }

  $root.addEventListener("click", function (e) {
    const dot = e.target.closest("[data-dot]");
    if (dot) {
      e.preventDefault();
      e.stopPropagation();
      toggleMastered(dot.getAttribute("data-dot"));
      return;
    }
    const q = e.target.closest("[data-qblock]");
    if (q) {
      focusBlock(q.getAttribute("data-qblock"));
      return;
    }
    const act = e.target.closest("[data-act]");
    if (!act) return;
    const a = act.getAttribute("data-act");
    if (a === "fav") {
      const on = Store.toggleFavorite(card.id);
      toast(on ? "已加入收藏" : "已取消收藏");
      renderCard();
    } else if (a === "quiz") {
      openQuiz();
    } else if (a === "edit") {
      openEditor();
    } else if (a === "print") {
      window.print();
    } else if (a === "del") {
      removeCard();
    }
  });

  $root.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    const dot = e.target.closest("[data-dot]");
    if (!dot) return;
    e.preventDefault();
    toggleMastered(dot.getAttribute("data-dot"));
  });

  /* 我的笔记：输入时提示未保存，失焦自动保存 */
  $root.addEventListener("input", function (e) {
    if (e.target.id !== "note-input") return;
    autoGrow(e.target);
    const state = document.getElementById("note-state");
    const dirty = e.target.value !== (card.note || "");
    if (state) {
      state.textContent = dirty ? "未保存…" : "已保存";
      state.classList.toggle("is-dirty", dirty);
      state.classList.toggle("is-saved", !dirty);
    }
  });

  $root.addEventListener("focusout", function (e) {
    if (e.target.id !== "note-input") return;
    const val = e.target.value;
    if (val === (card.note || "")) return;
    Store.setNote(card.id, val, { firstFill: !card.note });
    const state = document.getElementById("note-state");
    if (state) {
      state.textContent = "已保存";
      state.classList.remove("is-dirty");
      state.classList.add("is-saved");
    }
    autoGrow(e.target);
    toast("笔记已保存");
  });

  function removeCard() {
    confirmDialog({
      title: "删除这张卡片？",
      text:
        "「" + card.title + "」会被永久删除，笔记、修改历史与自测记录也会一起消失，无法恢复。",
      okText: "删除",
      danger: true,
    }).then(function (ok) {
      if (!ok) return;
      Store.remove(card.id);
      toast("已删除");
      setTimeout(function () {
        location.href = "library.html";
      }, 400);
    });
  }

  /* ----------------------------- 划词：设答案 / 高亮 ----------------------------- */

  function hideSelTool() {
    if (selTool) {
      selTool.remove();
      selTool = null;
    }
  }

  /** 取当前选区：落在哪一段、原文、是这一段里第几次出现 */
  function selectionInfo() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const text = sel.toString();
    if (!text || text.trim().length < 2) return null;

    const range = sel.getRangeAt(0);
    let node = range.commonAncestorContainer;
    const el = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!el || !el.closest || !el.closest("#notes-area")) return null;
    if (el.closest(".katex")) return null; // 公式里不切高亮，免得把渲染拆坏

    const block = el.closest("[data-block-id]");
    if (!block) return null;

    const pre = document.createRange();
    pre.selectNodeContents(block);
    try {
      pre.setEnd(range.startContainer, range.startOffset);
    } catch (err) {
      return null;
    }
    const nth = countOccurrences(pre.toString(), text);
    return {
      blockId: block.getAttribute("data-block-id"),
      text: text,
      nth: nth,
      rect: range.getBoundingClientRect(),
    };
  }

  function addHighlight(info) {
    Store.addHighlight(card.id, info.blockId, info.text, info.nth);
    const block = document.getElementById("blk-" + info.blockId);
    if (block) wrapNthOccurrence(block, info.text, info.nth);
    const sel = window.getSelection();
    if (sel) sel.removeAllRanges();
    toast("已高亮，点一下荧光处可以取消");
  }

  function removeHighlightMark(mk) {
    const block = mk.closest("[data-block-id]");
    const bid = block && block.getAttribute("data-block-id");
    const text = mk.dataset.hlText || mk.textContent;
    const nth = Number(mk.dataset.hlNth || 0);
    if (bid) Store.removeHighlight(card.id, bid, text, nth);
    const p = mk.parentNode;
    if (!p) return;
    while (mk.firstChild) p.insertBefore(mk.firstChild, mk);
    p.removeChild(mk);
    p.normalize();
    toast("已取消高亮");
  }

  function showSelTool(info, mark) {
    hideSelTool();
    selTool = document.createElement("div");
    selTool.className = "sel-tool";

    let inner;
    if (pickState) {
      inner =
        '<button type="button" class="sel-btn is-pick" data-sel="answer">' +
        icon("check", 12) +
        "用这段做答案</button>";
    } else if (mark) {
      inner =
        '<button type="button" class="sel-btn" data-sel="unhl">' +
        icon("x", 12) +
        "取消高亮</button>";
    } else {
      inner =
        '<button type="button" class="sel-btn is-hl" data-sel="hl">' +
        icon("highlighter", 12) +
        "高亮这段</button>";
    }
    selTool.innerHTML = inner;

    const w = 132;
    selTool.style.left =
      Math.min(
        Math.max(12, info.rect.left + info.rect.width / 2 - w / 2),
        window.innerWidth - w - 12
      ) + "px";
    selTool.style.top = info.rect.bottom + 8 + "px";
    document.body.appendChild(selTool);

    selTool.addEventListener("mousedown", function (e) {
      e.preventDefault();
    });
    selTool.addEventListener("click", function (e) {
      const b = e.target.closest("[data-sel]");
      if (!b) return;
      const act = b.getAttribute("data-sel");
      hideSelTool();
      if (act === "answer") {
        if (pickState && pickState.finish) pickState.finish(info.text, info.blockId);
      } else if (act === "hl") {
        addHighlight(info);
      } else if (act === "unhl" && mark) {
        removeHighlightMark(mark);
      }
    });
  }

  document.addEventListener("mouseup", function (e) {
    const target = e.target;
    if (
      target &&
      target.closest &&
      (target.closest(".modal-mask") ||
        target.closest(".sel-tool") ||
        target.closest(".pick-bar"))
    )
      return;
    setTimeout(function () {
      const info = selectionInfo();
      if (!info) return hideSelTool();
      const sel = window.getSelection();
      const node = sel && sel.anchorNode;
      const el = node && (node.nodeType === 1 ? node : node.parentElement);
      const mark = el && el.closest ? el.closest("mark.user-hl") : null;
      showSelTool(info, mark);
    }, 10);
  });

  /* 点一下已有的荧光标记就取消 */
  document.addEventListener("click", function (e) {
    const mk = e.target.closest && e.target.closest("mark.user-hl");
    if (!mk) return;
    e.preventDefault();
    removeHighlightMark(mk);
  });

  document.addEventListener("scroll", hideSelTool, true);

  /* ----------------------------- 测一测 ----------------------------- */

  /* 每次点「测一测」都现出一道新题：把出过的题干一起发过去，让模型避开 */

  function seenCount() {
    return Array.isArray(card.quizSeen) ? card.quizSeen.length : 0;
  }

  function quizLoadingHTML() {
    return (
      '<div class="quiz-loading">' +
      '<div class="quiz-dots"><span class="thinking-dot"></span><span class="thinking-dot"></span><span class="thinking-dot"></span></div>' +
      '<p class="quiz-loading-text">正在按这张卡出一道新题…</p>' +
      '<p class="field-hint" style="margin:6px 0 0">这张卡已经出过 ' +
      seenCount() +
      " 道，这次会避开它们；题型在选择题和简答题之间轮换</p>" +
      "</div>"
    );
  }

  function quizFailHTML(msg) {
    return (
      '<div class="quiz-loading">' +
      '<p class="quiz-loading-text" style="color:#8c5a4c">题目没出出来</p>' +
      '<p class="field-hint" style="margin:6px 0 0">' +
      esc(msg || "模型暂时没有响应，过一会儿再试。") +
      "</p></div>"
    );
  }

  function openQuiz() {
    const m = openModal({
      title: "测一测 · " + card.title,
      body: quizLoadingHTML(),
      footer: '<button class="btn btn-sm" data-close>先不测</button>',
    });
    loadQuiz(m);
  }

  /** 拉一道新题；实在拉不到，才退回卡片自带的那道 */
  async function loadQuiz(m) {
    let quiz = null;
    let warn = "";
    try {
      quiz = await ZKS_API.makeQuiz({
        card: card,
        avoid: (card.quizSeen || []).slice(),
      });
    } catch (err) {
      warn = (err && err.message) || "出题失败";
    }

    if (!quiz || !quiz.stem) {
      if (card.quiz && card.quiz.stem) {
        quiz = card.quiz;
        warn = "新题没出来（" + warn + "），先用这张卡自带的那道。";
      } else {
        const body = m.panel.querySelector(".modal-body");
        const foot = m.panel.querySelector(".modal-foot");
        body.innerHTML = quizFailHTML(warn);
        foot.innerHTML =
          '<button class="btn btn-sm" data-close>关闭</button>' +
          '<button class="btn btn-sm btn-primary" id="quiz-retry">再试一次</button>';
        foot.querySelector("#quiz-retry").addEventListener("click", function () {
          body.innerHTML = quizLoadingHTML();
          foot.innerHTML = '<button class="btn btn-sm" data-close>先不测</button>';
          loadQuiz(m);
        });
        return;
      }
    } else {
      // 记住这道题，下一轮不再出一样的
      Store.pushQuizSeen(card.id, quiz.stem);
    }

    paintQuiz(m, quiz, warn);
  }

  function paintQuiz(m, quiz, warn) {
    const type = quiz.type === "input" ? "input" : "single";
    const opts = Array.isArray(quiz.options) ? quiz.options : [];
    const passed = Array.isArray(card.tests) ? card.tests.length : 0;
    const body = m.panel.querySelector(".modal-body");
    const foot = m.panel.querySelector(".modal-foot");

    let html =
      '<div class="quiz-top">' +
      '<span class="quiz-kind">' +
      (type === "single" ? "单项选择" : "简答") +
      "</span>" +
      '<span class="field-hint">' +
      (passed ? "已测 " + passed + " 次" : "第一次测这张卡") +
      " · 答对才给满分</span></div>" +
      '<p class="quiz-stem">' +
      renderText(quiz.stem) +
      "</p>";

    if (warn) {
      html += '<p class="quiz-note">' + icon("info", 12) + esc(warn) + "</p>";
    }

    if (type === "single") {
      html +=
        '<div class="quiz-opts">' +
        opts
          .map(function (o, i) {
            return (
              '<label class="quiz-opt">' +
              '<input type="radio" name="quiz-opt" value="' +
              i +
              '">' +
              '<span class="quiz-opt-idx">' +
              "ABCD".charAt(i) +
              "</span>" +
              '<span class="quiz-opt-text">' +
              renderText(o) +
              "</span></label>"
            );
          })
          .join("") +
        "</div>";
    } else {
      html +=
        '<textarea id="quiz-input" class="field rule-field" rows="5" placeholder="用自己的话写，不用长篇大论。写出关键点比写长句子更重要"></textarea>' +
        '<p class="field-hint" style="margin-top:7px">简答题按要点给分：答到几条算几条，写错事实会扣分</p>';
    }

    body.innerHTML = html;
    foot.innerHTML =
      '<button class="btn btn-sm" data-close>取消</button>' +
      '<button class="btn btn-sm btn-primary" id="quiz-submit">提交答案</button>';

    const submit = foot.querySelector("#quiz-submit");
    submit.addEventListener("click", async function () {
      let answer;
      if (type === "single") {
        const picked = body.querySelector('input[name="quiz-opt"]:checked');
        if (!picked) {
          toast("先选一个选项");
          return;
        }
        answer = Number(picked.value);
      } else {
        answer = (body.querySelector("#quiz-input").value || "").trim();
        if (answer.length < 6) {
          toast("再写详细一点，至少一句话");
          return;
        }
      }

      submit.disabled = true;
      submit.textContent = "批改中…";

      let res;
      try {
        res = await ZKS_API.grade({ quiz: quiz, answer: answer });
      } catch (err) {
        res = localGrade(quiz, answer, err);
      }
      if (!res) res = localGrade(quiz, answer, null);

      // 选择题：对就是 100，错就是 0。模型和前端都不给安慰分
      if (type === "single") {
        const right = Number(answer) === Number(quiz.answerIndex);
        res = Object.assign({}, res, {
          score: right ? 100 : 0,
          hit: Array.isArray(res.hit) ? res.hit : [],
          miss: Array.isArray(res.miss) ? res.miss : [],
        });
      }

      Store.recordTest(card.id, res.score, { type: type, stem: quiz.stem });
      showQuizResult(m, quiz, res, answer);
    });
  }

  /** 批改请求挂了：选择题本地就能判，简答题如实说没批成 */
  function localGrade(quiz, answer, err) {
    const why = (err && err.message) || "批改服务暂时不可用";
    if (quiz.type === "single") {
      const right = Number(answer) === Number(quiz.answerIndex);
      return {
        score: right ? 100 : 0,
        verdict: right ? "选对了" : "选错了",
        feedback: right
          ? "正确。能说清其他三个选项错在哪，才算真的掌握。"
          : "正确项是「" + ((quiz.options || [])[quiz.answerIndex] || "") + "」。",
        hit: [],
        miss: right ? [] : ["正确项的关键区别"],
      };
    }
    return {
      score: null,
      verdict: "这次没批成",
      feedback: why + "。参考答案在下面，可以先自己对照一遍。",
      hit: [],
      miss: [],
    };
  }

  /** 简答题的「答到的点 / 漏掉的点」 */
  function pointsHTML(res) {
    const hit = Array.isArray(res.hit) ? res.hit.filter(Boolean) : [];
    const miss = Array.isArray(res.miss) ? res.miss.filter(Boolean) : [];
    if (!hit.length && !miss.length) return "";
    const row = function (list, cls, tag) {
      return (
        '<div class="qp-row ' +
        cls +
        '"><span class="qp-tag">' +
        tag +
        '</span><ul class="qp-list">' +
        list
          .map(function (t) {
            return "<li>" + renderText(t) + "</li>";
          })
          .join("") +
        "</ul></div>"
      );
    };
    return (
      '<div class="quiz-points">' +
      (hit.length ? row(hit, "is-hit", "答到的点") : "") +
      (miss.length ? row(miss, "is-miss", "漏掉的点") : "") +
      "</div>"
    );
  }

  function showQuizResult(m, quiz, res, answer) {
    const score = res.score;
    const hasScore = typeof score === "number" && !isNaN(score);
    const scoreColor = !hasScore
      ? "#a09a8d"
      : score >= 78
      ? "#5F7057"
      : score >= 55
      ? "#a68b5b"
      : "#a5705f";
    const yourAnswer =
      quiz.type === "single"
        ? (quiz.options || [])[Number(answer)] || ""
        : answer;

    const body = m.panel.querySelector(".modal-body");
    const foot = m.panel.querySelector(".modal-foot");

    body.innerHTML =
      '<div class="quiz-result-top">' +
      '<div class="quiz-score" style="border-color:' +
      scoreColor +
      ";color:" +
      scoreColor +
      '">' +
      (hasScore ? score : "—") +
      "</div>" +
      '<div class="quiz-verdict"><b>' +
      esc(res.verdict || "") +
      "</b><p>" +
      renderText(res.feedback || "") +
      "</p></div></div>" +
      pointsHTML(res) +
      '<div class="quiz-ref"><div class="block-label">' +
      icon("leaf", 12) +
      "参考答案</div>" +
      '<p class="block-body" style="margin:0">' +
      renderText(quiz.reference || "这道题没有附参考答案。") +
      "</p></div>" +
      '<div class="quiz-mine"><div class="block-label">' +
      icon("edit", 12) +
      "你的作答</div>" +
      '<p class="quiz-mine-text">' +
      renderText(String(yourAnswer || "（空）")) +
      "</p></div>";

    foot.innerHTML =
      '<button class="btn btn-sm" data-close>关闭</button>' +
      '<button class="btn btn-sm" id="quiz-to-note">' +
      icon("note", 13) +
      "一键收入笔记</button>" +
      '<button class="btn btn-sm btn-primary" id="quiz-again">' +
      icon("quiz", 13) +
      "再测一题</button>";

    foot.querySelector("#quiz-again").addEventListener("click", function () {
      m.close();
      openQuiz();
    });

    const toNote = foot.querySelector("#quiz-to-note");
    toNote.addEventListener("click", function () {
      const snippet =
        "【自测】" +
        quiz.stem +
        "\n参考答案：" +
        (quiz.reference || "") +
        "\n我的作答：" +
        yourAnswer +
        "（" +
        (hasScore ? score + " 分" : "未评分") +
        "）";
      Store.appendNote(card.id, snippet);
      toNote.disabled = true;
      toNote.innerHTML = icon("check", 13) + "已收入笔记";
      toast("已追加到「我的笔记」");
      renderCard();
    });
  }

  /* ----------------------------- 编辑 ----------------------------- */

  /* 编辑：提问清单（可改问题、可到卡片里划选答案）+ 正文段落 */
  let pickState = null;

  function draftFromCard() {
    return {
      title: card.title || "",
      lead: card.lead || "",
      category: categoryOf(card) || "",
      tags: tagListOf(card).join("、"),
      summary: card.summary || "",
      memo: card.memo || "",
      blocks: (card.blocks || []).map(function (b) {
        const isList = !!(b.list && b.list.length);
        return {
          id: b.id,
          label: b.label || "",
          q: b.q || "",
          kind: isList ? "list" : "text",
          body: isList ? b.list.join("\n") : b.text || "",
          answer: b.answer || "",
          anchor: b.anchor || "",
          anchorText: b.anchorText || "",
        };
      }),
      answerOwner: "",
    };
  }

  function endPick() {
    pickState = null;
    document.body.classList.remove("is-picking");
    const bar = document.getElementById("pick-bar");
    if (bar) bar.remove();
    hideSelTool();
  }

  /** 顶部的「正在选取答案」提示条 */
  function showPickBar(q) {
    const old = document.getElementById("pick-bar");
    if (old) old.remove();
    const bar = document.createElement("div");
    bar.className = "pick-bar no-print";
    bar.id = "pick-bar";
    const short = (q || "").length > 26 ? (q || "").slice(0, 26) + "…" : q || "";
    bar.innerHTML =
      '<span>为「<b>' +
      esc(short) +
      "</b>」选取答案：在正文里划选一段文字，再点浮动按钮确认</span>" +
      '<button type="button" id="pick-cancel">取消</button>';
    document.body.appendChild(bar);
    bar.querySelector("#pick-cancel").addEventListener("click", function () {
      if (pickState && pickState.cancel) pickState.cancel();
    });
  }

  function openEditor(keep) {
    const draft = keep || draftFromCard();
    if (!keep) endPick();

    const label = function (t) {
      return (
        '<label style="display:block;margin-bottom:4px;font-size:11.5px;color:var(--ink-3)">' +
        esc(t) +
        "</label>"
      );
    };

    const idxOf = function (id) {
      for (let i = 0; i < draft.blocks.length; i++) {
        if (draft.blocks[i].id === id) return i;
      }
      return -1;
    };

    /* —— 提问清单 —— */
    const qRows = draft.blocks
      .map(function (b, i) {
        const from = b.anchor ? idxOf(b.anchor) : -1;
        const src =
          from >= 0 && from !== i ? " · 取自第 " + (from + 1) + " 段" : "";
        const ansHTML = b.answer
          ? esc(b.answer) +
            '<span style="color:#b3a894;font-style:normal">' +
            src +
            "</span>"
          : "<em>还没选：点右边按钮，到卡片正文里划一段</em>";
        return (
          '<div class="edit-q">' +
          '<span class="qi">' +
          pad(i + 1) +
          "</span>" +
          '<input id="e-b' +
          i +
          '-q" value="' +
          esc(b.q) +
          '" placeholder="左侧提问栏里的问题">' +
          '<div class="q-ans">' +
          '<span class="q-ans-text">' +
          ansHTML +
          "</span>" +
          '<button type="button" class="q-pick' +
          (b.answer ? " is-set" : "") +
          '" data-pick-q="' +
          i +
          '">' +
          icon("mousePointer", 11) +
          (b.answer ? "重选" : "选取") +
          "</button></div></div>"
        );
      })
      .join("");

    /* —— 正文段落 —— */
    const rows = draft.blocks
      .map(function (b, i) {
        return (
          '<div class="edit-block">' +
          '<div class="flex items-center justify-between gap-2" style="margin-bottom:6px">' +
          '<span style="font-size:11px;color:var(--ink-3)">第 ' +
          (i + 1) +
          " 段 · 小标题</span>" +
          '<span style="font-size:10px;color:var(--ink-4)">' +
          (b.kind === "list" ? "每行一条要点" : "写成一段话") +
          "</span></div>" +
          '<input id="e-b' +
          i +
          '-label" class="field" style="margin-bottom:8px" value="' +
          esc(b.label) +
          '" placeholder="如：核心定义">' +
          '<textarea id="e-b' +
          i +
          '-body" class="field rule-field" rows="3" data-kind="' +
          b.kind +
          '">' +
          esc(b.body) +
          "</textarea></div>"
        );
      })
      .join("");

    let body = '<div style="display:flex;flex-direction:column;gap:14px">';
    body +=
      '<div class="notice notice-info">' +
      icon("info", 14) +
      "<span>保存后会覆盖当前内容，上一次的版本会自动留档，随时可以恢复。</span></div>";

    body +=
      "<div>" +
      label("知识点名称") +
      '<input id="e-title" class="field" value="' +
      esc(draft.title) +
      '"></div>';

    body +=
      "<div>" +
      label("一句话解释") +
      '<textarea id="e-lead" class="field" rows="2">' +
      esc(draft.lead) +
      "</textarea></div>";

    /* 分类只能从已有列表里选（输入一个字就会把候选列在下面），标签随便写 */
    body +=
      '<div class="edit-meta">' +
      '<div class="edit-col">' +
      label("分类（从已有分类里选）") +
      '<div class="cat-pick">' +
      '<input id="e-cat" class="field" value="' +
      esc(draft.category) +
      '" placeholder="留空就是「无分类」" autocomplete="off" role="combobox" aria-expanded="false" aria-autocomplete="list">' +
      '<div class="cat-menu" id="e-cat-menu" role="listbox" hidden></div>' +
      "</div>" +
      '<p class="field-hint">分类是全站共用的固定列表；新增、改名、删除都在卡片库的「管理分类」里。</p>' +
      "</div>" +
      '<div class="edit-col">' +
      label("标签（自由写，用空格或顿号分隔）") +
      '<input id="e-tags" class="field" value="' +
      esc(draft.tags) +
      '" placeholder="如：注意力机制、并行计算">' +
      '<p class="field-hint">标签跟着内容走，随便起，只用来筛卡片。</p>' +
      "</div></div>";

    body +=
      '<div class="edit-sect">' +
      '<div class="edit-sect-head"><b>提问清单</b><span>问题可以改；答案点「选取」后，到卡片正文里划一段</span></div>' +
      qRows +
      "</div>";

    body +=
      '<div class="edit-sect">' +
      '<div class="edit-sect-head"><b>正文段落</b><span>小标题显示在段落上方，正文是要背的内容</span></div>' +
      rows +
      "</div>";

    body +=
      "<div>" +
      label("本卡小结") +
      '<textarea id="e-summary" class="field" rows="2">' +
      esc(draft.summary) +
      "</textarea></div>";

    body +=
      "<div>" +
      label("一句话记忆（右下角便签）") +
      '<input id="e-memo" class="field" value="' +
      esc(draft.memo) +
      '"></div>';
    body += "</div>";

    const canRestore = card.history && card.history.length;
    const footer =
      (canRestore
        ? '<button class="btn btn-sm btn-quiet" id="e-restore" style="margin-right:auto">' +
          icon("restore", 13) +
          (card.history.length === 1
            ? "恢复到生成时的原稿"
            : "回到上一版") +
          "</button>"
        : "") +
      '<button class="btn btn-sm" data-close>取消</button>' +
      '<button class="btn btn-sm btn-primary" id="e-save">保存修改</button>';

    const m = openModal({
      title: "编辑这张卡 · " + card.title,
      body: body,
      footer: footer,
    });
    m.panel.style.maxWidth = "700px";

    /* 表单值随时同步进草稿，关掉弹层也不丢 */
    function syncDom() {
      const q = function (id) {
        const el = m.panel.querySelector("#" + id);
        return el ? el.value : null;
      };
      const t = q("e-title");
      if (t !== null) draft.title = t.trim();
      const l = q("e-lead");
      if (l !== null) draft.lead = l.trim();
      const tg = q("e-tags");
      if (tg !== null) draft.tags = tg.trim();
      const ct = q("e-cat");
      if (ct !== null) draft.category = ct.trim();
      const s = q("e-summary");
      if (s !== null) draft.summary = s.trim();
      const mm = q("e-memo");
      if (mm !== null) draft.memo = mm.trim();
      draft.blocks.forEach(function (b, i) {
        const a = q("e-b" + i + "-q");
        if (a !== null) b.q = a;
        const c = q("e-b" + i + "-label");
        if (c !== null) b.label = c;
        const d = q("e-b" + i + "-body");
        if (d !== null) b.body = d;
      });
    }
    m.panel.addEventListener("input", syncDom);

    /* —— 分类输入联想：只提示已有分类，输错也能马上看出来 —— */
    const catInput = m.panel.querySelector("#e-cat");
    const catMenu = m.panel.querySelector("#e-cat-menu");
    let catAt = -1;

    function paintCatMenu() {
      const kw = catInput.value.trim();
      const all = Store.categories();
      const list = (kw ? all.filter((c) => c.indexOf(kw) >= 0) : all).slice(0, 8);
      let html = "";
      if (!kw) {
        html +=
          '<button type="button" class="cat-opt' +
          (draft.category ? "" : " is-on") +
          '" data-cat="">无分类</button>';
      }
      html += list
        .map(function (c) {
          return (
            '<button type="button" class="cat-opt' +
            (c === kw ? " is-on" : "") +
            '" data-cat="' +
            esc(c) +
            '">' +
            esc(c) +
            "</button>"
          );
        })
        .join("");
      if (kw && !Store.hasCategory(kw)) {
        html +=
          '<button type="button" class="cat-opt is-new" data-cat-new="' +
          esc(kw) +
          '">＋ 新建分类「' +
          esc(kw) +
          "」</button>";
      }
      if (!html) {
        html =
          '<span class="cat-opt-empty">还没有别的分类，先去卡片库建一个</span>';
      }
      catMenu.innerHTML = html;
      catMenu.hidden = false;
      catInput.setAttribute("aria-expanded", "true");
      catAt = -1;
    }

    function closeCatMenu() {
      catMenu.hidden = true;
      catInput.setAttribute("aria-expanded", "false");
      catAt = -1;
    }

    function chooseCat(v) {
      catInput.value = v;
      draft.category = v;
      syncDom();
      closeCatMenu();
    }

    catInput.addEventListener("focus", paintCatMenu);
    catInput.addEventListener("click", paintCatMenu);
    catInput.addEventListener("input", paintCatMenu);
    catInput.addEventListener("keydown", function (e) {
      const opts = Array.prototype.slice.call(
        catMenu.querySelectorAll(".cat-opt")
      );
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (catMenu.hidden) {
          paintCatMenu();
          return;
        }
        if (!opts.length) return;
        e.preventDefault();
        catAt =
          e.key === "ArrowDown"
            ? (catAt + 1) % opts.length
            : (catAt - 1 + opts.length) % opts.length;
        opts.forEach(function (o, i) {
          o.classList.toggle("is-active", i === catAt);
        });
      } else if (e.key === "Enter") {
        if (!catMenu.hidden && catAt >= 0 && opts[catAt]) {
          e.preventDefault();
          opts[catAt].click();
        }
      } else if (e.key === "Escape" && !catMenu.hidden) {
        e.stopPropagation();
        closeCatMenu();
      }
    });
    catMenu.addEventListener("mousedown", function (e) {
      e.preventDefault();
    });
    catMenu.addEventListener("click", function (e) {
      const b = e.target.closest("[data-cat],[data-cat-new]");
      if (!b) return;
      if (b.hasAttribute("data-cat-new")) {
        const r = Store.addCategory(b.getAttribute("data-cat-new"));
        if (!r.ok) {
          toast(r.error);
          return;
        }
        toast("已新建分类「" + r.name + "」");
        chooseCat(r.name);
        return;
      }
      chooseCat(b.getAttribute("data-cat"));
    });
    m.panel.addEventListener("mousedown", function (e) {
      if (e.target === catInput || catMenu.contains(e.target)) return;
      closeCatMenu();
    });

    /* 点「选取」：先收起弹层，回到卡片里划词，选完再回到这里 */
    m.panel.addEventListener("click", function (e) {
      const pick = e.target.closest("[data-pick-q]");
      if (!pick) return;
      e.preventDefault();
      syncDom();
      const i = Number(pick.getAttribute("data-pick-q"));
      const target = draft.blocks[i];

      pickState = {
        i: i,
        draft: draft,
        finish: function (text, sourceBlockId) {
          target.answer = text;
          target.anchor = sourceBlockId;
          target.anchorText = text;
          draft.answerOwner = target.id;
          const keepDraft = draft;
          endPick();
          toast("答案已更新，保存后生效");
          setTimeout(function () {
            openEditor(keepDraft);
          }, 140);
        },
        cancel: function () {
          const keepDraft = draft;
          endPick();
          openEditor(keepDraft);
        },
      };

      m.close();
      document.body.classList.add("is-picking");
      showPickBar(target.q);
    });

    if (canRestore) {
      m.panel.querySelector("#e-restore").addEventListener("click", function () {
        m.close();
        endPick();
        restorePrev();
      });
    }

    m.panel.querySelector("#e-save").addEventListener("click", function () {
      syncDom();
      const title = (draft.title || "").trim();
      if (!title) {
        toast("标题不能为空");
        return;
      }

      const blocks = draft.blocks.map(function (b) {
        const nb = {
          id: b.id,
          label: (b.label || "").trim() || "要点",
          q: (b.q || "").trim() || "这一段在讲什么？",
        };
        if (b.kind === "list") {
          nb.list = b.body
            .split("\n")
            .map(function (s) {
              return s.trim();
            })
            .filter(Boolean);
        } else {
          nb.text = b.body.trim();
        }
        if (b.answer) {
          nb.answer = b.answer;
          if (b.anchor) {
            nb.anchor = b.anchor;
            nb.anchorText = b.anchorText || b.answer;
          }
        }
        return nb;
      });

      const tags = (draft.tags || "")
        .split(/[\s、,，]+/)
        .map(function (s) {
          return s.trim();
        })
        .filter(Boolean);

      // 分类只认已有列表；写了个不存在的名字就归「无分类」，不悄悄新建
      const typedCat = (draft.category || "").trim();
      let cat = "";
      if (typedCat) {
        if (Store.hasCategory(typedCat)) cat = typedCat;
        else toast("「" + typedCat + "」不是已有分类，已归入「无分类」");
      }

      const patch = {
        title: title,
        lead: draft.lead || card.lead,
        category: cat,
        tags: tags.length ? tags : tagListOf(card),
        blocks: blocks,
        summary: draft.summary || card.summary,
        memo: draft.memo || card.memo,
      };

      if (card.quiz && draft.answerOwner) {
        const owner = blocks.filter(function (b) {
          return b.id === draft.answerOwner;
        })[0];
        if (owner && owner.answer) {
          patch.quiz = Object.assign({}, card.quiz, {
            reference: owner.answer,
          });
        }
      }

      Store.update(card.id, patch, { markEdited: true });
      endPick();
      m.close();
      renderCard();
      toast("已保存，上一版已留档");
    });
  }

  function restorePrev() {
    const n = card.history ? card.history.length : 0;
    confirmDialog({
      title: n === 1 ? "恢复到生成时的原稿？" : "回到上一版？",
      text:
        n === 1
          ? "当前的人工修改会被原始版本覆盖。这一步也会留下记录，之后仍可再改。"
          : "当前内容会被上一版覆盖；再点一次可以继续往前退。",
      okText: "恢复",
    }).then(function (ok) {
      if (!ok) return;
      const before = card.history.length;
      Store.restoreLast(card.id);
      renderCard();
      toast(
        before === 1 ? "已恢复到生成时的原稿" : "已回到上一版（还剩 " + (before - 1) + " 个历史版本）"
      );
    });
  }

  /* ----------------------------- 追问 ----------------------------- */

  let sampleSeed = 1;

  /** 按种子洗牌，同一个状态下顺序固定，不会每帧跳 */
  function seededShuffle(arr, seed) {
    const a = arr.slice();
    let s = (seed || 1) % 2147483647;
    for (let i = a.length - 1; i > 0; i--) {
      s = (s * 1103515245 + 12345) % 2147483647;
      const j = s % (i + 1);
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  /**
   * 示例问题池：全部由这张卡的内容生成，不写死一句话。
   * 段落问题 / 易错点 / 标签关系 / 举例 / 边界，最后按种子洗牌取前几条。
   */
  function samplePool() {
    const blocks = card.blocks || [];
    const title = card.title || "这个知识点";
    const tags = tagListOf(card);
    const out = [];

    blocks.forEach(function (b) {
      if (b.q) out.push(b.q);
    });

    blocks.forEach(function (b) {
      const flag = (b.label || "") + (b.q || "");
      if (/易错|误区|混淆|混|区别|坑/.test(flag)) {
        out.push("为什么「" + (b.label || title) + "」最容易记混？");
      }
    });

    blocks.forEach(function (b) {
      if (b.label) out.push("「" + b.label + "」这部分能再展开讲讲吗？");
    });

    out.push("能用一个具体例子说明「" + title + "」吗？");
    out.push("「" + title + "」在什么条件下会失效？");
    if (tags[0]) out.push("「" + title + "」和「" + tags[0] + "」是怎么联系起来的？");

    return out;
  }

  function pickSamples(n) {
    const pool = [];
    samplePool().forEach(function (q) {
      const t = String(q || "").trim();
      if (t && t.length <= 42 && pool.indexOf(t) < 0) pool.push(t);
    });
    if (!pool.length) return [];
    // 种子 + 已问轮数：每问完一轮，这一批就换掉
    return seededShuffle(pool, sampleSeed + chat.length * 7).slice(0, n || 4);
  }

  function renderSamples() {
    const box = document.getElementById("ask-samples");
    if (!box) return;
    const list = pickSamples(4);
    box.innerHTML = list.length
      ? list
          .map(function (q) {
            return (
              '<button type="button" class="ask-sample" data-fill="' +
              esc(q) +
              '">' +
              esc(q) +
              "</button>"
            );
          })
          .join("")
      : '<span class="field-hint">这张卡还没有内容，可以直接从下面输入。</span>';
  }

  function initAsk() {
    $ask.className = "annotation";
    $ask.innerHTML =
      '<img src="./assets/img/leaf.png" alt="" class="annotation-leaf" aria-hidden="true">' +
      '<img src="./assets/img/paperclip.png" alt="" class="clip-link" aria-hidden="true">' +
      '<div class="annotation-head">' +
      "<div>" +
      '<h2>追问</h2>' +
      "<p>回答固定三段：直接回答 · 举例说明 · 一句话总结。提问会自动带上这张卡的内容和你写的笔记；问的和这张卡无关时，它会直接说明，不硬编。</p>" +
      "</div>" +
      '<button class="btn btn-sm" id="chat-clear">' +
      icon("restore", 13) +
      "清空对话</button></div>" +

      '<div class="ask-zone">' +
      '<div class="ask-zone-head">' +
      icon("quote", 12) +
      "示例问题 · 都出自这张卡，点一下只填入输入框，不会直接发送" +
      '<button type="button" class="ask-shuffle" id="ask-shuffle">换一批</button></div>' +
      '<div class="ask-samples" id="ask-samples"></div>' +
      "</div>" +

      '<div class="ask-input-zone">' +
      '<div class="ask-zone-head">' +
      icon("edit", 12) +
      "在这里输入你的问题</div>" +
      '<div class="ask-input-row">' +
      '<input id="chat-input" placeholder="' +
      esc("想问关于「" + (card.title || "这张卡") + "」的什么？") +
      '" aria-label="输入你的追问">' +
      '<button class="btn btn-primary btn-sm" id="chat-send">' +
      icon("send", 13) +
      "追问</button>" +
      "</div>" +
      '<p class="field-hint" style="margin-top:7px">只保留最近 3 轮对话 · ' +
      (ZKS_API.isMock() ? "演示模式：回答由内置规则拼装" : "已连接模型服务") +
      "</p></div>" +

      '<div class="chat-list" id="chat-list"></div>';

    /* 示例问题全部由这张卡的内容生成，每次进来、每问完一轮都换一批 */
    sampleSeed = Math.floor(Math.random() * 100000) + 1;
    renderSamples();

    document.getElementById("ask-shuffle").addEventListener("click", function () {
      sampleSeed += 37;
      renderSamples();
    });

    const input = document.getElementById("chat-input");

    document.getElementById("ask-samples").addEventListener("click", function (e) {
      const b = e.target.closest("[data-fill]");
      if (!b) return;
      input.value = b.getAttribute("data-fill");
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        send(input.value.trim());
      }
    });
    document.getElementById("chat-send").addEventListener("click", function () {
      send(input.value.trim());
    });
    document.getElementById("chat-clear").addEventListener("click", function () {
      if (!chat.length) {
        toast("对话已经是空的");
        return;
      }
      chat = [];
      renderChat();
      renderSamples();
      toast("已清空对话");
    });

    renderChat();
  }

  function emptyChatHTML() {
    return (
      '<div class="chat-empty">' +
      '<img class="chat-empty-art" src="./assets/img/quest.webp" alt="" aria-hidden="true">' +
      "<p>还没有追问。上面点一个示例，或者直接写下你的问题。</p>" +
      "</div>"
    );
  }

  function aiBubbleHTML(m) {
    if (m.loading) {
      return (
        '<div class="chat-ai" style="display:flex;align-items:center;gap:7px;color:var(--ink-4);font-size:12px">' +
        '<span class="thinking-dot"></span><span class="thinking-dot"></span><span class="thinking-dot"></span>' +
        "<span style=\"margin-left:4px\">正在按三段式整理…</span></div>"
      );
    }
    if (m.error) {
      return (
        '<div class="chat-ai" style="border-color:#eddcd6;background:#fbf3f1;color:#8c5a4c;font-size:12px">' +
        esc(m.error) +
        "</div>"
      );
    }
    if (m.off_topic) {
      return (
        '<div class="chat-ai is-off">' +
        '<div class="seg"><span class="seg-tag is-off">' +
        icon("info", 11) +
        "离题说明</span>" +
        '<p style="margin:0;line-height:1.9">' +
        renderText(m.reply || "这个问题和这张卡没什么关系，我就不硬答了。") +
        "</p></div></div>"
      );
    }
    return (
      '<div class="chat-ai">' +
      (m.segments || [])
        .map(function (s) {
          return (
            '<div class="seg"><span class="seg-tag">' +
            esc(s.tag) +
            '</span><p style="margin:0;line-height:1.9">' +
            renderText(s.text) +
            "</p></div>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function renderChat() {
    const list = document.getElementById("chat-list");
    if (!list) return;
    list.innerHTML = chat.length
      ? chat
          .map(function (m) {
            if (m.role === "user") {
              return (
                '<div class="chat-row is-user"><div class="chat-user">' +
                esc(m.text) +
                '</div><span class="chat-ava" aria-hidden="true">我</span></div>'
              );
            }
            return (
              '<div class="chat-row is-ai"><span class="chat-ava" aria-hidden="true">' +
              icon("feather", 13) +
              "</span>" +
              aiBubbleHTML(m) +
              "</div>"
            );
          })
          .join("")
      : emptyChatHTML();
  }

  function historyPairs() {
    const pairs = [];
    for (let i = 0; i < chat.length - 1; i++) {
      const a = chat[i];
      const b = chat[i + 1];
      if (a.role === "user" && b && b.segments) {
        pairs.push({
          q: a.text,
          a: b.segments
            .map(function (s) {
              return s.text;
            })
            .join(" "),
        });
      }
    }
    return pairs.slice(-3);
  }

  async function send(text) {
    if (!text || sending) return;
    const input = document.getElementById("chat-input");
    sending = true;
    if (input) input.value = "";

    chat.push({ role: "user", text: text });
    chat.push({ role: "ai", loading: true });
    renderChat();
    const $list = document.getElementById("chat-list");
    if ($list.lastElementChild)
      $list.lastElementChild.scrollIntoView({ block: "nearest" });

    const history = historyPairs();

    try {
      const res = await ZKS_API.ask({
        question: text,
        card: card,
        history: history,
      });
      if (res && res.off_topic) {
        chat[chat.length - 1] = {
          role: "ai",
          off_topic: true,
          reply: res.reply || "",
        };
      } else {
        chat[chat.length - 1] = {
          role: "ai",
          segments: (res && res.segments) || [],
        };
      }
    } catch (err) {
      chat[chat.length - 1] = {
        role: "ai",
        error: err.message || "回答失败，请再试一次。",
      };
    }

    if (chat.length > 6) chat = chat.slice(chat.length - 6);

    sending = false;
    renderChat();
    // 问完一轮，换一批示例问题
    renderSamples();
    if ($list.lastElementChild)
      $list.lastElementChild.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
  }

  /* ----------------------------- 搜索定位 ----------------------------- */

  let findQuery = (params.get("q") || "").trim();
  let findBar = null;
  let findMarks = [];
  let findAt = 0;

  /** 把已标的高亮还原成普通文字 */
  function clearHits() {
    document.querySelectorAll("#card-sheet mark.hit-mark").forEach(function (mk) {
      const p = mk.parentNode;
      if (!p) return;
      while (mk.firstChild) p.insertBefore(mk.firstChild, mk);
      p.removeChild(mk);
      p.normalize();
    });
    findMarks = [];
  }

  /** 在整张卡里标出所有命中 */
  function paintHits() {
    clearHits();
    const needle = findQuery.toLowerCase();
    const root = document.getElementById("card-sheet");
    if (!needle || !root) return;

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const p = node.parentNode;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.nodeName;
        if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA")
          return NodeFilter.FILTER_REJECT;
        return node.nodeValue.toLowerCase().indexOf(needle) >= 0
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    });

    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);

    nodes.forEach(function (node) {
      const text = node.nodeValue;
      const lower = text.toLowerCase();
      const frag = document.createDocumentFragment();
      let i = 0;
      let at;
      while ((at = lower.indexOf(needle, i)) >= 0) {
        if (at > i) frag.appendChild(document.createTextNode(text.slice(i, at)));
        const mk = document.createElement("mark");
        mk.className = "hit-mark";
        mk.textContent = text.slice(at, at + needle.length);
        frag.appendChild(mk);
        findMarks.push(mk);
        i = at + needle.length;
      }
      if (i < text.length) frag.appendChild(document.createTextNode(text.slice(i)));
      node.parentNode.replaceChild(frag, node);
    });

    updateFindBar();
  }

  function updateFindBar() {
    if (!findBar) return;
    const c = findBar.querySelector(".fb-count");
    if (!c) return;
    if (!findMarks.length) {
      c.textContent = "没找到";
      return;
    }
    if (findAt >= findMarks.length) findAt = 0;
    c.textContent = findAt + 1 + " / " + findMarks.length + " 处";
  }

  function focusHit(i, smooth) {
    if (!findMarks.length) return;
    findAt = (i + findMarks.length * 2) % findMarks.length;
    findMarks.forEach(function (m, k) {
      m.classList.toggle("is-current", k === findAt);
    });
    findMarks[findAt].scrollIntoView({
      block: "center",
      behavior: smooth === false ? "auto" : "smooth",
    });
    updateFindBar();
  }

  function ensureFindBar() {
    if (findBar) return findBar;
    findBar = document.createElement("div");
    findBar.className = "find-bar";
    findBar.setAttribute("role", "search");
    findBar.innerHTML =
      '<span class="fb-ico">' +
      icon("search", 13) +
      "</span>" +
      '<span class="fb-text">本卡内含「<b class="fb-q">' +
      esc(findQuery) +
      "</b>」</span>" +
      '<em class="fb-count"></em>' +
      '<span class="fb-sep" aria-hidden="true"></span>' +
      '<button class="fb-btn fb-nav" type="button" data-fb="prev" title="上一处" aria-label="上一处">' +
      icon("chevronLeft", 14) +
      "</button>" +
      '<button class="fb-btn fb-nav" type="button" data-fb="next" title="下一处" aria-label="下一处">' +
      icon("chevronRight", 14) +
      "</button>" +
      '<span class="fb-sep" aria-hidden="true"></span>' +
      '<a class="fb-btn is-primary" href="library.html?q=' +
      encodeURIComponent(findQuery) +
      '">' +
      icon("arrowLeft", 13) +
      "返回搜索结果</a>" +
      '<button class="fb-btn" type="button" data-fb="exit">' +
      icon("x", 13) +
      "退出搜索</button>";

    findBar.addEventListener("click", function (e) {
      const b = e.target.closest("[data-fb]");
      if (!b) return;
      const act = b.getAttribute("data-fb");
      if (act === "prev") focusHit(findAt - 1);
      else if (act === "next") focusHit(findAt + 1);
      else if (act === "exit") exitFind();
    });

    document.body.appendChild(findBar);
    return findBar;
  }

  function exitFind() {
    findQuery = "";
    clearHits();
    const noteEl = document.getElementById("note-input");
    if (noteEl) noteEl.classList.remove("is-note-hit");
    if (findBar) {
      findBar.remove();
      findBar = null;
    }
    try {
      history.replaceState(null, "", "card.html?id=" + encodeURIComponent(card.id));
    } catch (err) {}
    toast("已退出搜索，回到卡片正文");
  }

  function initFind() {
    if (!findQuery) return;
    ensureFindBar();
    paintHits();

    // 笔记是 textarea，标不了高亮：滚到笔记并描一圈，别让用户以为没命中
    if (!findMarks.length) {
      const noteEl = document.getElementById("note-input");
      const inNote =
        noteEl &&
        String(card.note || "")
          .toLowerCase()
          .indexOf(findQuery.toLowerCase()) >= 0;
      if (inNote) {
        noteEl.classList.add("is-note-hit");
        noteEl.scrollIntoView({ block: "center", behavior: "smooth" });
        const c = findBar && findBar.querySelector(".fb-count");
        if (c) c.textContent = "命中在笔记";
      }
      return;
    }

    let start = 0;
    const jump = params.get("b");
    if (jump) {
      const block = document.querySelector(
        '#notes-area [data-block-id="' + jump + '"]'
      );
      if (block) {
        const k = findMarks.findIndex(function (m) {
          return block.contains(m);
        });
        if (k >= 0) start = k;
      }
    }
    setTimeout(function () {
      focusHit(start, false);
    }, 140);
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && findQuery) exitFind();
  });

  /* ----------------------------- 启动 ----------------------------- */

  renderCard();
  initAsk();
  initFind();
  if (params.get("edit") === "1") setTimeout(openEditor, 280);
})();

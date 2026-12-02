/* ==========================================================================
   知卡栈 · 创建卡片
   输入材料 → 选分类 → 生成 → 确认预览 → 存入卡片库
   分类只有固定几类（可现场新建），标签由模型按内容生成，入库后还能改。
   ========================================================================== */

(function () {
  const $title = document.getElementById("title-input");
  const $text = document.getElementById("text-input");
  const $count = document.getElementById("char-count");
  const $picker = document.getElementById("tag-picker");
  const $btn = document.getElementById("generate-btn");
  const $btnLabel = document.getElementById("gen-label");
  const $btnIcon = document.getElementById("gen-icon");
  const $error = document.getElementById("form-error");
  const $result = document.getElementById("result-area");
  const $hint = document.getElementById("mode-hint");
  const $autoNote = document.getElementById("title-auto-note");

  let selectedCat = "";
  let draft = null;
  let busy = false;
  let statusTimer = null;

  $btnIcon.innerHTML = icon("spark", 15);
  $hint.textContent = ZKS_API.isMock()
    ? "演示模式：用内置规则生成，约 2 秒返回，可离线使用。"
    : "已连接模型服务，生成可能需要 5–10 秒。";

  /* ----------------------------- 分类选择 ----------------------------- */

  const TICK =
    '<span class="tick">' +
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l4.6 4.6L19.5 6.8"/></svg>' +
    "</span>";

  function renderPicker() {
    const cats = Store.categories();
    if (selectedCat && cats.indexOf(selectedCat) < 0) selectedCat = "";
    $picker.innerHTML =
      cats
        .map(function (t, i) {
          const on = selectedCat === t;
          return (
            '<button type="button" class="stamp-chip' +
            (on ? " is-on" : "") +
            '" data-cat="' +
            esc(t) +
            '" style="--tilt:' +
            (i % 3 === 0 ? "-0.7deg" : i % 3 === 1 ? "0.5deg" : "0deg") +
            ";" +
            tagStyle(t) +
            '" aria-pressed="' +
            (on ? "true" : "false") +
            '">' +
            TICK +
            '<i class="chip-dot" aria-hidden="true"></i>' +
            esc(t) +
            "</button>"
          );
        })
        .join("") +
      '<button type="button" class="stamp-chip is-new" data-new-cat>+ 新建分类</button>';
  }

  $picker.addEventListener("click", function (e) {
    const add = e.target.closest("[data-new-cat]");
    if (add) {
      newCategory();
      return;
    }
    const chip = e.target.closest("[data-cat]");
    if (!chip) return;
    const t = chip.getAttribute("data-cat");
    selectedCat = selectedCat === t ? "" : t;
    renderPicker();
  });

  function newCategory() {
    const m = openModal({
      title: "新建分类",
      body:
        '<label style="display:block;font-size:11.5px;color:var(--ink-3);margin-bottom:6px">分类名称</label>' +
        '<input id="new-cat-input" class="field" maxlength="12" placeholder="例如：期末重点 / 英语词汇">' +
        '<p class="field-hint" style="margin-top:8px">分类会加进卡片库的分类列表，之后所有卡片都能选它。</p>',
      footer:
        '<button class="btn btn-sm" data-close>取消</button>' +
        '<button class="btn btn-sm btn-primary" id="new-cat-ok">创建并选中</button>',
    });
    const input = m.panel.querySelector("#new-cat-input");
    const ok = function () {
      const v = input.value.trim();
      const res = Store.addCategory(v);
      if (!res.ok) {
        toast(res.error);
        return;
      }
      selectedCat = res.name;
      m.close();
      renderPicker();
      toast("已新建分类「" + res.name + "」");
    };
    m.panel.querySelector("#new-cat-ok").addEventListener("click", ok);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        ok();
      }
    });
  }

  renderPicker();

  /* ----------------------------- 输入联动 ----------------------------- */

  $text.addEventListener("input", function () {
    $count.textContent = $text.value.length + " / " + ZKS_CONFIG.MAX_INPUT_CHARS;
    $autoNote.style.display = !$title.value.trim() && $text.value.trim() ? "block" : "none";
  });

  $title.addEventListener("input", function () {
    $autoNote.style.display = !$title.value.trim() && $text.value.trim() ? "block" : "none";
    clearError();
  });

  document.querySelectorAll("[data-sample]").forEach(function (b) {
    b.addEventListener("click", function () {
      $title.value = b.getAttribute("data-sample");
      $title.focus();
      $autoNote.style.display = "none";
      clearError();
    });
  });

  function showError(msg) {
    $error.style.display = "flex";
    $error.className = "notice notice-error";
    $error.innerHTML = icon("warning", 14) + "<span>" + esc(msg) + "</span>";
  }

  function clearError() {
    $error.style.display = "none";
    $error.innerHTML = "";
  }

  /* ----------------------------- 生成 ----------------------------- */

  const STEPS = [
    "正在读懂你给的材料…",
    "在整理一句话解释…",
    "正在提炼要点…",
    "正在找一个易错点…",
    "正在出一道自测题…",
  ];

  function setBusy(v) {
    busy = v;
    $btn.disabled = v;
    $btnLabel.textContent = v ? "正在整理…" : "生成卡片";
    $btnIcon.innerHTML = v
      ? '<svg class="animate-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/></svg>'
      : icon("spark", 15);
  }

  function skeletonLines(n, base) {
    let html = "";
    for (let k = 0; k < n; k++) {
      html +=
        '<div class="skeleton" style="height:12px;margin-bottom:11px;width:' +
        (base + ((k * 9) % 24)) +
        '%"></div>';
    }
    return html;
  }

  function renderLoading() {
    let i = 0;
    $result.innerHTML =
      '<div class="flex items-center gap-2" style="font-size:12px;color:var(--ink-3);margin-bottom:12px">' +
      '<span class="thinking-dot"></span><span class="thinking-dot"></span><span class="thinking-dot"></span>' +
      '<span id="loading-text" style="margin-left:4px">AI 正在整理中…</span></div>' +
      '<div class="sheet" style="overflow:hidden">' +
      '<div class="sheet-head">' +
      '<div class="skeleton" style="height:16px;width:84px"></div>' +
      '<div class="skeleton" style="height:26px;width:44%;margin-top:16px"></div>' +
      '<div class="skeleton" style="height:12px;width:90%;margin-top:14px"></div>' +
      "</div>" +
      '<div class="sheet-body">' +
      '<div style="background:#faf7ef;padding:24px;border-right:1px dashed #e5ddcd">' +
      skeletonLines(4, 56) +
      "</div>" +
      '<div style="padding:26px">' +
      skeletonLines(7, 70) +
      "</div></div></div>";

    clearInterval(statusTimer);
    statusTimer = setInterval(function () {
      const el = document.getElementById("loading-text");
      if (!el) return clearInterval(statusTimer);
      i = (i + 1) % STEPS.length;
      el.style.opacity = 0;
      setTimeout(function () {
        el.textContent = STEPS[i];
        el.style.opacity = 1;
      }, 160);
    }, 900);
  }

  function renderError(msg) {
    $result.innerHTML =
      '<div class="paper" style="padding:22px">' +
      '<div class="flex items-start gap-2.5">' +
      '<span style="color:#a5705f;margin-top:2px">' +
      icon("warning", 18) +
      "</span>" +
      '<div><p style="margin:0;font-size:13.5px;color:var(--ink)">生成没有成功</p>' +
      '<p style="margin:4px 0 0;font-size:12.5px;color:var(--ink-3)">' +
      esc(msg) +
      "</p></div></div>" +
      '<div class="flex gap-2" style="margin-top:16px">' +
      '<button class="btn btn-primary btn-sm" id="retry-btn">重试一次</button>' +
      '<button class="btn btn-sm" id="back-btn">先改一改输入</button>' +
      "</div></div>";
    document.getElementById("retry-btn").onclick = generate;
    document.getElementById("back-btn").onclick = function () {
      $title.focus();
      window.scrollTo({ top: 0, behavior: "smooth" });
    };
  }

  /* ----------------------------- 预览 ----------------------------- */

  function previewBlocks(card) {
    return (card.blocks || [])
      .map(function (b) {
        const pit = blockLabel(b) === "易错提醒";
        let inner;
        if (b.list && b.list.length) {
          inner =
            '<ul class="block-list">' +
            b.list.map((li) => "<li>" + renderText(li) + "</li>").join("") +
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
            '<div class="sticky-pitfall">' +
            label +
            '<div style="position:relative">' +
            inner +
            "</div></div>"
          );
        }
        return '<div class="block">' + label + inner + "</div>";
      })
      .join("");
  }

  function renderPreview(card) {
    const notice = card.placeholder
      ? '<div class="notice notice-warm" style="margin-bottom:14px">' +
        icon("info", 14) +
        "<span>预置知识库没有匹配到「" +
        esc(card.title) +
        "」，下面是一张空壳卡。建议点「编辑后入库」，用自己的话把它补全——补全的过程本身就是复习。</span></div>"
      : card.derived
      ? '<div class="notice notice-info" style="margin-bottom:14px">' +
        icon("info", 14) +
        "<span>以下内容由你粘贴的原文按句整理，不是模型独立生成。入库前请扫一眼有没有断句错误。</span></div>"
      : "";

    $result.innerHTML =
      notice +
      '<div class="flex flex-wrap items-center justify-between gap-2" style="margin-bottom:10px">' +
      '<span class="eyebrow" style="letter-spacing:.16em">预览 · 还未入库</span>' +
      '<span class="field-hint">' +
      (ZKS_API.isMock() ? "演示模式生成" : "模型生成") +
      "</span></div>" +

      '<article class="sheet" style="overflow:hidden">' +
      '<div class="sheet-head">' +
      '<div class="flex flex-wrap items-center justify-between gap-2">' +
      '<div class="flex flex-wrap items-center gap-1.5">' +
      chipsHTML(card) +
      '<span class="tag-plain">草稿</span>' +
      "</div>" +
      '<span class="field-hint">' +
      fmtCN(new Date().toISOString()) +
      "</span></div>" +
      '<h2 class="sheet-title">' +
      esc(card.title) +
      "</h2>" +
      '<p class="sheet-lead">' +
      renderText(card.lead) +
      "</p></div>" +

      '<div class="sheet-body">' +
      '<aside class="q-rail">' +
      '<div class="q-rail-head"><b>这张卡要回答</b><span>' +
      (card.blocks || []).length +
      " 个问题</span></div>" +
      '<div class="q-list">' +
      (card.blocks || [])
        .map(function (b) {
          return (
            '<div class="q-item" style="cursor:default">' +
            '<span class="q-dot"></span>' +
            '<span class="q-text">' +
            renderText(b.q) +
            "</span></div>"
          );
        })
        .join("") +
      "</div>" +
      '<p class="q-hint">入库后，点问题可以跳到右边对应内容。</p>' +
      "</aside>" +
      '<div class="notes">' +
      previewBlocks(card) +
      "</div></div>" +

      '<div class="sheet-foot">' +
      '<div class="summary-block"><div class="block-label">' +
      icon("bookmark", 13) +
      "本卡小结</div>" +
      '<p class="block-body" style="margin:0">' +
      renderText(card.summary) +
      "</p></div>" +
      '<div class="summary-foot"><div>' +
      '<p class="field-hint">入库后可继续：追问、自测、写笔记</p></div>' +
      '<div class="memo"><span class="memo-label">One line</span>' +
      renderText(card.memo) +
      "</div></div></div>" +
      "</article>" +

      '<div class="flex flex-wrap items-center gap-2.5" style="margin-top:18px">' +
      '<button class="btn btn-primary" id="save-btn">' +
      icon("check", 14) +
      "存入卡片库</button>" +
      '<button class="btn" id="save-edit-btn">' +
      icon("edit", 14) +
      "编辑后入库</button>" +
      '<button class="btn btn-quiet" id="regen-btn">' +
      icon("refresh", 14) +
      "重新生成</button>" +
      "</div>";

    document.getElementById("save-btn").onclick = function () {
      saveCard(false);
    };
    document.getElementById("save-edit-btn").onclick = function () {
      saveCard(true);
    };
    document.getElementById("regen-btn").onclick = generate;

    $result.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function saveCard(openEditor) {
    if (!draft) return;
    const saved = Store.add({
      title: draft.title,
      category: draft.category || selectedCat || "",
      tags: (draft.tags || []).slice(),
      lead: draft.lead,
      blocks: (draft.blocks || []).map(function (b, i) {
        return Object.assign({ id: b.id || "b" + (i + 1) }, b);
      }),
      summary: draft.summary,
      memo: draft.memo,
      quiz: draft.quiz,
      note: "",
    });
    toast("已存入卡片库");
    setTimeout(function () {
      location.href =
        "card.html?id=" + encodeURIComponent(saved.id) + (openEditor ? "&edit=1" : "");
    }, 420);
  }

  /* ----------------------------- 主流程 ----------------------------- */

  async function generate() {
    if (busy) return;
    const title = $title.value.trim();
    const text = $text.value.trim();

    if (!title && !text) {
      showError("请至少写下知识点名称，或粘贴一段材料。");
      $title.focus();
      return;
    }
    if (!title && text.length < 24) {
      showError("只有一小段文字时，建议补一个知识点名称，卡片会更准确。");
      $title.focus();
      return;
    }

    // 明显无意义的输入不发请求，省一次调用，也不生成废卡
    const quality = ZKS_API.checkInput(title, text);
    if (!quality.ok) {
      showError(quality.message);
      $title.focus();
      return;
    }

    clearError();
    setBusy(true);
    $result.style.display = "block";
    renderLoading();

    try {
      draft = await ZKS_API.generateCard({
        title: title,
        text: text,
        category: selectedCat,
      });
      if (!title && draft.title) {
        $title.value = draft.title;
        $autoNote.style.display = "none";
      }
      // 模型给的分类以用户选的为准；用户没选就看返回里带没带
      if (selectedCat) draft.category = selectedCat;
      renderPreview(draft);
      const step = document.getElementById("step-preview");
      if (step) step.classList.add("is-on");
    } catch (err) {
      renderError(err.message || "未知错误，请重试。");
    } finally {
      clearInterval(statusTimer);
      setBusy(false);
    }
  }

  $btn.addEventListener("click", generate);

  $text.addEventListener("keydown", function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") generate();
  });
})();

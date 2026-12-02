/* ==========================================================================
   知卡栈 · 我的卡片库
   搜索 / 分类筛选 / 状态筛选 / 排序 / 收藏 / 编辑 / 删除 / 分类管理 / 分页
   ========================================================================== */

(function () {
  const PER_PAGE = 12;
  const state = { q: "", filter: "all", cat: "all", sort: "updated", page: 1 };

  const $grid = document.getElementById("lib-grid");
  const $stats = document.getElementById("lib-stats");
  const $filters = document.getElementById("lib-filters");
  const $cats = document.getElementById("lib-cats");
  const $search = document.getElementById("lib-search");
  const $sort = document.getElementById("lib-sort");
  const $count = document.getElementById("lib-count");
  const $pager = document.getElementById("lib-pager");
  const $progress = document.getElementById("lib-progress");

  /* 从详情页「返回搜索结果」回来时，关键词与滚动位置都还原 */
  const params = new URLSearchParams(location.search);
  const initQ = (params.get("q") || "").trim();
  const initCat = (params.get("cat") || "").trim();
  if (initQ) {
    state.q = initQ;
    $search.value = initQ;
  }
  if (initCat) state.cat = initCat;

  document.getElementById("lib-search-icon").innerHTML = icon("search", 17);

  const FILTERS = [
    { key: "all", label: "全部" },
    { key: "favorite", label: "已收藏" },
    { key: "mastered", label: "已掌握" },
    { key: "untested", label: "待自测" },
    { key: "noted", label: "有笔记" },
  ];

  /* ----------------------------- 统计 ----------------------------- */

  function renderStats() {
    const s = Store.stats();
    const base = Math.max(1, s.visible);
    const items = [
      { n: s.created, l: "已创建", all: Math.max(1, s.total) },
      { n: s.favorites, l: "已收藏", all: base },
      { n: s.tested, l: "已自测", all: base },
      { n: s.mastered, l: "已掌握", all: base },
    ];
    $stats.innerHTML = items
      .map(function (it) {
        const pct = Math.max(it.n ? 4 : 0, Math.round((it.n / it.all) * 100));
        return (
          '<div class="stamp-stat"><b>' +
          it.n +
          "</b><span>" +
          it.l +
          '</span><i class="stat-bar" aria-hidden="true"><i style="width:' +
          Math.min(100, pct) +
          '%"></i></i></div>'
        );
      })
      .join("");

    const pct = s.blocks ? Math.round((s.doneBlocks / s.blocks) * 100) : 0;
    const fill = s.doneBlocks ? Math.max(pct, 2) : 0;
    $progress.innerHTML =
      '<div class="sp-row"><span>提问清单掌握情况</span><b>' +
      s.doneBlocks +
      " / " +
      s.blocks +
      '</b></div><div class="sp-track" role="progressbar" aria-valuemin="0" aria-valuemax="' +
      s.blocks +
      '" aria-valuenow="' +
      s.doneBlocks +
      '" aria-valuetext="已掌握 ' +
      s.doneBlocks +
      " 个问题，共 " +
      s.blocks +
      '" aria-label="提问清单掌握情况"><i class="sp-fill" style="width:' +
      fill +
      '%"></i></div><div class="sp-note">在卡片里勾选圆圈即算掌握 · ' +
      (s.blocks ? pct + "%" : "还没有提问") +
      "</div>";
  }

  /* ----------------------------- 分类条 ----------------------------- */

  function catChip(label, n, on, val, extra) {
    return (
      '<button class="cat-chip' +
      (on ? " is-on" : "") +
      (extra ? " " + extra : "") +
      '" data-cat="' +
      esc(val) +
      '" aria-pressed="' +
      (on ? "true" : "false") +
      '">' +
      esc(label) +
      '<em>' +
      n +
      "</em></button>"
    );
  }

  function renderCats() {
    const counts = Store.categoryCounts();
    const vis = Store.visible();
    const noneCount = vis.filter((c) => !c.category).length;
    const cats = Store.categories();

    if (state.cat !== "all" && state.cat !== "__none__" && cats.indexOf(state.cat) < 0) {
      state.cat = "all";
    }

    let html = catChip("全部分类", vis.length, state.cat === "all", "all");
    html += cats
      .map(function (c) {
        return catChip(c, counts[c] || 0, state.cat === c, c);
      })
      .join("");
    html += catChip("无分类", noneCount, state.cat === "__none__", "__none__", "is-none");
    html +=
      '<button class="cat-chip is-manage" id="cat-manage" type="button">' +
      icon("tag", 12) +
      "管理分类</button>";
    $cats.innerHTML = html;
  }

  /* ----------------------------- 筛选 ----------------------------- */

  function counts() {
    const vis = Store.visible();
    return {
      all: vis.length,
      favorite: vis.filter((c) => c.favorite).length,
      mastered: vis.filter((c) => Store.isMastered(c)).length,
      untested: vis.filter((c) => !c.tests || !c.tests.length).length,
      noted: vis.filter((c) => c.note && c.note.trim()).length,
    };
  }

  function renderFilters() {
    const c = counts();
    $filters.innerHTML = FILTERS.map(function (f, i) {
      return (
        (i ? '<span class="filter-sep" aria-hidden="true"></span>' : "") +
        '<button class="filter-btn' +
        (state.filter === f.key ? " is-on" : "") +
        '" data-filter="' +
        f.key +
        '" aria-pressed="' +
        (state.filter === f.key ? "true" : "false") +
        '">' +
        esc(f.label) +
        "<em>" +
        c[f.key] +
        "</em></button>"
      );
    }).join("");
  }

  /* ----------------------------- 取数 ----------------------------- */

  /** 只收「找得到、也指得出」的卡：命中位置由 searchHit 统一判定 */
  function matches(card, q) {
    return !!searchHit(card, q);
  }

  function filtered() {
    let arr = Store.visible();

    if (state.cat === "__none__") arr = arr.filter((c) => !c.category);
    else if (state.cat !== "all") arr = arr.filter((c) => c.category === state.cat);

    if (state.filter === "favorite") arr = arr.filter((c) => c.favorite);
    else if (state.filter === "mastered") arr = arr.filter((c) => Store.isMastered(c));
    else if (state.filter === "untested")
      arr = arr.filter((c) => !c.tests || !c.tests.length);
    else if (state.filter === "noted")
      arr = arr.filter((c) => c.note && c.note.trim());

    if (state.q) {
      const q = state.q.toLowerCase();
      arr = arr.filter((c) => matches(c, q));
    }

    if (state.sort === "created") {
      arr.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    } else {
      arr.sort((a, b) =>
        String(b.updatedAt || b.createdAt).localeCompare(
          String(a.updatedAt || a.createdAt)
        )
      );
    }
    return arr;
  }

  /* ----------------------------- 列表 ----------------------------- */

  function renderList() {
    const arr = filtered();
    const pages = Math.max(1, Math.ceil(arr.length / PER_PAGE));
    if (state.page > pages) state.page = pages;

    const start = (state.page - 1) * PER_PAGE;
    const slice = arr.slice(start, start + PER_PAGE);

    if (!arr.length) {
      $count.textContent = "";
      const filteredByCat = state.cat !== "all";
      $grid.innerHTML = emptyHTML(
        state.q ? "没有匹配的卡片" : filteredByCat ? "这个分类下还没有卡片" : "这里还没有卡片",
        state.q
          ? "换个关键词试试，或者把筛选条件改回「全部」。"
          : filteredByCat
          ? "可以在创建卡片时选这个分类，或者编辑已有卡片的分类。"
          : "去创建第一张，或者先在首页收藏几张预置卡。",
        '<a href="create.html" class="btn btn-primary btn-sm">创建卡片</a>',
        state.q || filteredByCat ? "search" : "empty"
      );
      $pager.innerHTML = "";
      return;
    }

    $count.textContent =
      "共 " +
      arr.length +
      " 张 · 第 " +
      state.page +
      " / " +
      pages +
      " 页";

    $grid.innerHTML = slice
      .map(function (c) {
        return libCardHTML(c, state.q);
      })
      .join("");
    $pager.innerHTML = pagerHTML(state.page, pages);
  }

  function refresh() {
    renderStats();
    renderCats();
    renderFilters();
    renderList();
  }

  /* ----------------------------- 分类管理 ----------------------------- */

  function openCatManager() {
    const cats = Store.categories();
    const counts = Store.categoryCounts();

    const rows = cats.length
      ? cats
          .map(function (name) {
            return (
              '<div class="cat-manage-row" data-cat-name="' +
              esc(name) +
              '">' +
              '<span class="cat-manage-name" style="' +
              tagStyle(name) +
              '">' +
              esc(name) +
              "</span>" +
              '<span class="cat-manage-n">' +
              (counts[name] || 0) +
              " 张</span>" +
              '<span class="cat-manage-acts">' +
              '<button class="icon-btn" data-cat-act="rename" title="重命名" aria-label="重命名">' +
              icon("edit", 14) +
              "</button>" +
              '<button class="icon-btn" data-cat-act="del" title="删除" aria-label="删除">' +
              icon("trash", 14) +
              "</button>" +
              "</span></div>"
            );
          })
          .join("")
      : emptyHTML("还没有分类", "新建一个，创建卡片时就能选到它。", "", "tag");

    const body =
      '<p class="field-hint" style="margin:0 0 12px;line-height:1.9">' +
      "分类是固定的几个大类，每张卡只能归到一个分类；卡片的具体主题放在「标签」里，由模型生成、可以随便改。" +
      "</p>" +
      '<div class="cat-manage-list">' +
      rows +
      "</div>" +
      '<div class="cat-manage-add"><input id="cat-new" class="field" maxlength="12" placeholder="新分类名称，例如：英语词汇"><button class="btn btn-sm btn-primary" id="cat-add">添加</button></div>';

    const m = openModal({
      title: "管理分类",
      body: body,
      footer: '<button class="btn btn-sm" data-close>关闭</button>',
    });
    m.panel.style.maxWidth = "620px";

    m.panel.addEventListener("click", function (e) {
      const row = e.target.closest("[data-cat-name]");
      const act = e.target.closest("[data-cat-act]");
      if (row && act) {
        const name = row.getAttribute("data-cat-name");
        if (act.getAttribute("data-cat-act") === "rename") askRename(m, name);
        else askDelete(m, name);
        return;
      }
      if (e.target.closest("#cat-add")) {
        const input = m.panel.querySelector("#cat-new");
        const res = Store.addCategory(input.value);
        if (!res.ok) {
          toast(res.error);
          return;
        }
        toast("已新建分类「" + res.name + "」");
        m.close();
        refresh();
        openCatManager();
      }
    });

    const input = m.panel.querySelector("#cat-new");
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        m.panel.querySelector("#cat-add").click();
      }
    });
  }

  function askRename(parent, name) {
    const count = Store.cardsInCategory(name).length;
    const m = openModal({
      title: "重命名「" + name + "」",
      body:
        '<label style="display:block;font-size:11.5px;color:var(--ink-3);margin-bottom:6px">新名称</label>' +
        '<input id="cat-rename" class="field" maxlength="12" value="' +
        esc(name) +
        '">' +
        '<p class="field-hint" style="margin-top:9px;line-height:1.9">改名后，这个分类下的 ' +
        count +
        " 张卡片会一起改到新名字下。</p>",
      footer:
        '<button class="btn btn-sm" data-close>取消</button>' +
        '<button class="btn btn-sm btn-primary" id="cat-rename-ok">确认改名</button>',
    });
    const input = m.panel.querySelector("#cat-rename");
    input.focus();
    input.select();
    m.panel.querySelector("#cat-rename-ok").addEventListener("click", function () {
      const res = Store.renameCategory(name, input.value);
      if (!res.ok) {
        toast(res.error);
        return;
      }
      m.close();
      parent.close();
      toast("已改名，「" + name + "」下的 " + res.moved + " 张卡片已跟着更新");
      refresh();
      openCatManager();
    });
  }

  function askDelete(parent, name) {
    const cards = Store.cardsInCategory(name);
    const list = cards
      .slice(0, 8)
      .map(function (c) {
        return (
          '<li><a href="card.html?id=' +
          encodeURIComponent(c.id) +
          '&edit=1" target="_blank" rel="noopener">' +
          esc(c.title) +
          "</a></li>"
        );
      })
      .join("");
    const body = cards.length
      ? '<p style="margin:0 0 8px;font-size:13px;color:var(--ink-2)">「' +
        esc(name) +
        "」下面还有 <b>" +
        cards.length +
        "</b> 张卡片：</p>" +
        '<ul class="cat-del-list">' +
        list +
        "</ul>" +
        (cards.length > 8
          ? '<p class="field-hint">还有 ' + (cards.length - 8) + " 张没列出来。</p>"
          : "") +
        '<p class="field-hint" style="margin-top:10px;line-height:1.9">删除分类后，这些卡片会变成「无分类」。' +
        "点上面的标题可以进卡片改分类，改完再回来删也可以。</p>"
      : '<p style="margin:0;font-size:13px;color:var(--ink-2)">「' +
        esc(name) +
        "」下面没有卡片，可以放心删除。</p>";

    const m = openModal({
      title: "删除分类「" + name + "」",
      body: body,
      footer:
        '<button class="btn btn-sm" data-close>取消</button>' +
        '<button class="btn btn-sm btn-danger" id="cat-del-ok">删除分类</button>',
    });
    m.panel.querySelector("#cat-del-ok").addEventListener("click", function () {
      const res = Store.removeCategory(name);
      if (!res.ok) {
        toast(res.error);
        return;
      }
      m.close();
      parent.close();
      toast(
        res.moved
          ? "已删除分类，" + res.moved + " 张卡片变成了无分类"
          : "已删除分类"
      );
      refresh();
      openCatManager();
    });
  }

  /* ----------------------------- 标签弹层 ----------------------------- */

  function openTag(tag) {
    const list = Store.byTag(tag);
    const isCat = Store.hasCategory(tag) || tag === "无分类";
    const body = list.length
      ? '<p style="margin:0 0 12px;font-size:11.5px;color:var(--ink-4)">' +
        list.length +
        " 张卡片带这个" +
        (isCat ? "分类" : "标签") +
        ' · 点标题进详情</p><div class="tag-modal-grid">' +
        list.map(miniCardHTML).join("") +
        "</div>"
      : emptyHTML(
          "这个" + (isCat ? "分类" : "标签") + "下还没有卡片",
          "换一个再看看，或先创建一张。",
          "",
          "tag"
        );

    const m = openModal({
      title: (isCat ? "分类 · " : "标签 · ") + tag,
      body: body,
      footer: '<button class="btn btn-sm" data-close>关闭</button>',
    });
    m.panel.style.maxWidth = "720px";

    m.panel.addEventListener("click", function (e) {
      const b = e.target.closest("[data-fav]");
      if (!b) return;
      e.preventDefault();
      const on = Store.toggleFavorite(b.getAttribute("data-fav"));
      b.classList.toggle("is-on", on);
      b.innerHTML = icon(on ? "heartFill" : "heart", 14);
      const card = b.closest(".m-card");
      if (card) card.classList.toggle("is-fav", on);
      toast(on ? "已收藏" : "已取消收藏");
      refresh();
    });
  }

  /* ----------------------------- 事件 ----------------------------- */

  $search.addEventListener(
    "input",
    debounce(function () {
      state.q = $search.value.trim();
      state.page = 1;
      renderList();
      syncUrl();
    }, 180)
  );

  /** 搜索词 / 分类写进地址栏，刷新、后退、从详情页返回都能回到同一批结果 */
  function syncUrl() {
    const parts = [];
    if (state.q) parts.push("q=" + encodeURIComponent(state.q));
    if (state.cat !== "all") parts.push("cat=" + encodeURIComponent(state.cat));
    const url =
      location.pathname + (parts.length ? "?" + parts.join("&") : "") + location.hash;
    try {
      history.replaceState(null, "", url);
    } catch (err) {}
  }

  $filters.addEventListener("click", function (e) {
    const b = e.target.closest("[data-filter]");
    if (!b) return;
    state.filter = b.getAttribute("data-filter");
    state.page = 1;
    renderFilters();
    renderList();
  });

  $cats.addEventListener("click", function (e) {
    if (e.target.closest("#cat-manage")) {
      openCatManager();
      return;
    }
    const b = e.target.closest("[data-cat]");
    if (!b) return;
    state.cat = b.getAttribute("data-cat");
    state.page = 1;
    renderCats();
    renderList();
    syncUrl();
  });

  $sort.addEventListener("change", function () {
    state.sort = $sort.value;
    state.page = 1;
    renderList();
  });

  $grid.addEventListener("click", function (e) {
    const titleLink = e.target.closest("a.lib-title");
    if (titleLink) {
      // 记下位置，从详情页「返回搜索结果」时接着看
      try {
        sessionStorage.setItem("zk:lib-scroll", String(window.scrollY));
      } catch (err) {}
      return;
    }

    const tagBtn = e.target.closest("[data-tag-jump]");
    if (tagBtn) {
      e.preventDefault();
      openTag(tagBtn.getAttribute("data-tag-jump"));
      return;
    }

    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const cardEl = btn.closest("[data-id]");
    const id = cardEl.getAttribute("data-id");
    const card = Store.get(id);
    if (!card) return;
    const act = btn.getAttribute("data-act");

    if (act === "fav") {
      const on = Store.toggleFavorite(id);
      toast(on ? "已加入收藏" : "已取消收藏");
      refresh();
    } else if (act === "edit") {
      location.href = "card.html?id=" + encodeURIComponent(id) + "&edit=1";
    } else if (act === "del") {
      confirmDialog({
        title: "删除这张卡片？",
        text:
          "「" + card.title + "」会被永久删除，笔记、修改历史与自测记录一并消失。",
        okText: "删除",
        danger: true,
      }).then(function (ok) {
        if (!ok) return;
        Store.remove(id);
        toast("已删除");
        refresh();
      });
    }
  });

  $pager.addEventListener("click", function (e) {
    const b = e.target.closest("[data-page]");
    if (!b || b.disabled) return;
    const p = Number(b.getAttribute("data-page"));
    if (!p || p === state.page) return;
    state.page = p;
    renderList();
    document.querySelector(".lib-toolbar").scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  });

  $pager.addEventListener("keydown", function (e) {
    if (!e.target.matches("[data-pager-jump]") || e.key !== "Enter") return;
    const total = Math.max(1, Math.ceil(filtered().length / PER_PAGE));
    let p = Number(e.target.value);
    if (!p || p < 1) p = 1;
    if (p > total) p = total;
    state.page = p;
    renderList();
  });

  window.addEventListener("focus", refresh);

  refresh();

  if (initQ) {
    let y = 0;
    try {
      y = Number(sessionStorage.getItem("zk:lib-scroll") || 0);
    } catch (err) {}
    if (y > 0) {
      setTimeout(function () {
        window.scrollTo(0, y);
      }, 60);
    }
  }
})();

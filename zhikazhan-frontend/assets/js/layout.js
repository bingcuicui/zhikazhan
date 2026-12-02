/* ==========================================================================
   知卡栈 · 页头 / 页脚
   四个页面共用，改这里即可全局生效。
   页面通过 <body data-page="home|create|card|library"> 指定当前高亮项。
   ========================================================================== */

(function () {
  const NAV = [
    { key: "home", label: "首页", href: "index.html" },
    { key: "library", label: "我的卡片库", href: "library.html" },
  ];

  function brandMark(size) {
    const s = size || 20;
    return (
      '<svg width="' +
      s +
      '" height="' +
      s +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M8 3.5h8.5A1.5 1.5 0 0 1 18 5v15.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5z"/>' +
      '<path d="M6.5 15.5H3.8a1.3 1.3 0 0 1-1.3-1.3V4.8a1.3 1.3 0 0 1 1.3-1.3H8"/>' +
      '<path d="M10 8h4.6M10 11.2h4.6M10 14.4h2.8"/>' +
      "</svg>"
    );
  }

  const brandSvg = brandMark(20);

  function navHTML(page, cls) {
    return (
      '<nav class="' +
      cls +
      '" aria-label="主导航">' +
      NAV.map(function (n) {
        return (
          '<a class="nav-link' +
          (n.key === page ? " is-active" : "") +
          '" href="' +
          n.href +
          '"' +
          (n.key === page ? ' aria-current="page"' : "") +
          ">" +
          n.label +
          "</a>"
        );
      }).join("") +
      "</nav>"
    );
  }

  function mount() {
    const page = document.body.dataset.page || "home";
    const mountHead = document.getElementById("site-header");
    const mountFoot = document.getElementById("site-footer");

    if (mountHead) {
      if (page === "home") {
        mountHead.innerHTML =
          '<header class="masthead">' +
          '<a href="index.html" class="brand" aria-label="知卡栈 首页">' +
          '<span class="brand-cn">知卡栈</span>' +
          '<span class="brand-en">Knowledge Card Stack</span>' +
          "</a>" +
          navHTML(page, "masthead-nav") +
          "</header>";
      } else {
        const action =
          page === "create"
            ? '<a href="library.html" class="btn btn-sm">' +
              icon("layers", 14) +
              "去我的卡片库</a>"
            : '<a href="create.html" class="btn btn-sm btn-primary">' +
              icon("plus", 14) +
              "创建卡片</a>";

        mountHead.innerHTML =
          '<header class="topbar">' +
          '<div class="topbar-inner">' +
          '<a href="index.html" class="brand" aria-label="知卡栈 首页">' +
          '<span class="brand-mark">' +
          brandSvg +
          "</span>" +
          '<span class="brand-cn">知卡栈</span></a>' +
          navHTML(page, "topbar-nav") +
          '<div class="topbar-actions">' +
          action +
          "</div></div></header>";
      }
    }

    // 移动端底部导航（详情页用返回指引，不重复放）
    if (page !== "card" && document.querySelector(".tabbar-mount")) {
      document.body.classList.add("has-tabbar");
      document.querySelector(".tabbar-mount").innerHTML =
        '<nav class="tabbar" aria-label="移动导航">' +
        NAV.map(function (n) {
          return (
            '<a class="' +
            (n.key === page ? "is-active" : "") +
            '" href="' +
            n.href +
            '">' +
            icon(n.key === "home" ? "grid" : "layers", 18) +
            "<span>" +
            n.label +
            "</span></a>"
          );
        }).join("") +
        '<a class="' +
        (page === "create" ? "is-active" : "") +
        '" href="create.html">' +
        icon("plus", 18) +
        "<span>创建</span></a>" +
        "</nav>";
    }

    if (mountFoot && page !== "home") {
      mountFoot.innerHTML =
        '<footer class="site-foot">' +
        '<div class="foot-inner">' +
        "<div>" +
        '<p style="margin:0"><span class="font-wenkai" style="color:var(--ink-3)">知卡栈</span> · 把一节课，折成一张卡片。</p>' +
        '<p style="margin:4px 0 0">大规模语言模型课程 · 综合实践大作业</p>' +
        "</div>" +
        "</div></footer>";
    }
  }

  document.addEventListener("DOMContentLoaded", mount);
})();

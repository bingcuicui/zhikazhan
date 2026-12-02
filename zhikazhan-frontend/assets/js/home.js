/* ==========================================================================
   知卡栈 · 首页
   右侧三列瀑布流：自动纵向滚动，悬停暂停；卡片轻微倾斜，悬浮回正上浮
   ========================================================================== */

(function () {
  const $stream = document.getElementById("stream");
  const SPEEDS = ["slow", "mid"];

  /* ------------------------------------------------------------------------
     照片角标：问候语 + 系统当前时间
     早上好 / 上午好 / 中午好 / 下午好 / 晚上好 / 夜深了
     ------------------------------------------------------------------------ */
  (function stamp() {
    const cap = document.querySelector(".hero-photo figcaption");
    if (!cap) return;

    function greet(h, m) {
      if (h < 5) return "夜深了";
      if (h < 9) return "早上好";
      if (h < 11 || (h === 11 && m < 30)) return "上午好";
      if (h < 13 || (h === 13 && m < 30)) return "中午好";
      if (h < 18) return "下午好";
      if (h < 23) return "晚上好";
      return "夜深了";
    }

    function paint() {
      const now = new Date();
      const h = now.getHours();
      const m = now.getMinutes();
      const hh = h < 10 ? "0" + h : String(h);
      const mm = m < 10 ? "0" + m : String(m);
      cap.textContent = greet(h, m) + " · " + hh + ":" + mm;
    }

    paint();
    setInterval(paint, 20000);
  })();

  function feed() {
    const all = Store.all().slice();
    const mine = all
      .filter((c) => c.source === "user")
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const presets = all
      .filter((c) => c.source !== "user")
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    // 自己刚整理的排在最前面，其余按日期铺开
    return mine.concat(presets);
  }

  function render() {
    const cards = feed();
    if (!cards.length) {
      $stream.innerHTML =
        '<p style="grid-column:1/-1;color:var(--ink-4);font-size:12.5px">还没有卡片。</p>';
      return;
    }

    const cols = [[], []];
    cards.forEach(function (c, i) {
      cols[i % 2].push(c);
    });

    // 每列补到 7 张，保证滚动时不断层
    cols.forEach(function (col) {
      if (!col.length) return;
      let k = 0;
      while (col.length < 8) {
        col.push(col[k % (col.length || 1)]);
        k++;
      }
    });

    $stream.innerHTML = cols
      .map(function (col, i) {
        const set = col.map(miniCardHTML).join("");
        return (
          '<div class="stream-col" data-speed="' +
          SPEEDS[i] +
          '" data-dir="up">' +
          '<div class="stream-track">' +
          '<div class="stream-set">' +
          set +
          "</div>" +
          '<div class="stream-set" inert aria-hidden="true">' +
          set +
          "</div>" +
          "</div></div>"
        );
      })
      .join("");
  }

  $stream.addEventListener("click", function (e) {
    const btn = e.target.closest("[data-fav]");
    if (!btn) return;
    e.preventDefault();
    const id = btn.getAttribute("data-fav");
    const on = Store.toggleFavorite(id);
    btn.classList.toggle("is-on", on);
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.setAttribute("aria-label", on ? "取消收藏" : "收藏");
    btn.innerHTML = icon(on ? "heartFill" : "heart", 14);
    const card = btn.closest(".m-card");
    if (card) card.classList.toggle("is-fav", on);
    toast(on ? "已收藏" : "已取消收藏");
  });

  // 滚动暂停：鼠标悬停会自动暂停，这里给键盘与触屏用户一个显式开关
  const shell = document.getElementById("stream-shell");
  const toggle = document.getElementById("stream-toggle");
  const toggleLabel = document.getElementById("stream-toggle-label");
  const toggleIcon = document.getElementById("stream-toggle-icon");
  let paused = false;

  function paintToggle() {
    toggle.setAttribute("aria-pressed", paused ? "true" : "false");
    toggleLabel.textContent = paused ? "继续滚动" : "暂停滚动";
    toggleIcon.innerHTML = paused
      ? '<svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg>'
      : '<svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';
  }

  toggle.addEventListener("click", function () {
    paused = !paused;
    shell.classList.toggle("is-paused", paused);
    paintToggle();
  });
  paintToggle();

  window.addEventListener("focus", render);
  render();
})();

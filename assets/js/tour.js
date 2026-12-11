/*
 * 遊戲需求單：網站內導覽（使用教學）
 * 不依賴外部套件。由 app.js 呼叫 AppTour.init(hooks)、AppTour.maybeAuto(stepId)、AppTour.start(kind)。
 * 導覽期間整個頁面被透明遮罩擋住，不會觸發任何真正的動作（不呼叫後端、不改選項、不送出）。
 */
(function () {
  "use strict";

  var hooks = {};
  var AUTO_STEP = { main: "purpose", summary: "summary" };
  var MOBILE_MAX = 640;
  var PAD = 8;     // 光圈比目標多留的邊
  var GAP = 14;    // 說明卡與光圈的距離

  /* ---------- 各站內容 ---------- */

  var TOURS = {
    main: [
      { target: "#progress", title: "上面是進度條",
        body: "一共 10 步，目前在哪一步會亮起來。已經完成的步驟可以直接點回去修改。" },
      { target: ".cards .card:not(.card-designer)", title: "點卡片就是選它",
        body: "每個選項都是一張卡片。看示意圖，再看「一般遊戲」和「課堂用法」的例子，就比較好懂。" },
      { target: ".cards .card:not(.card-designer) .card-more summary", title: "想知道更多？",
        body: "卡片下方的「適合／不適合」點開，會說明這個選項適合什麼情況、什麼時候不建議。" },
      { target: [".card-designer", ".chip-designer"], title: "拿不定主意就交給設計師",
        body: "看不懂、或不確定要選哪個，就選「交給設計師決定」，完全沒關係，設計師會幫你判斷。" },
      { target: "#bottomNav .beer-meter", title: "🍺 啤酒數是「費工程度」",
        body: "啤酒越多代表製作越費工，不是價錢。下面會一直顯示目前的總瓶數，最後以設計師評估為準。" },
      { target: "#aiFab", title: "不懂就問 AI",
        body: "任何看不懂的地方，按右下角的「問 AI」就能直接問。我們打開來看看。" },
      { target: ["#aiPanel .ai-examples", "#aiLog"], panel: true, title: "點一下範例就能問",
        body: "這裡有幾個提問範例，點一下就會直接問 AI（現在是教學，所以不會真的送出）。" },
      { target: "#aiForm", panel: true, title: "也可以自己打字問",
        body: "在這裡輸入問題再按送出。AI 只給建議，不會幫你勾選；提問有次數上限，面板上方會顯示還能問幾次。" },
      { target: ["#bottomNav [data-action=prev]", "#bottomNav [data-action=next]", "#bottomNav [data-action=back-summary]"], title: "填好就按「下一步」",
        body: "這一步填好就按「下一步」；想回去看就按「上一步」。必填的沒填，會有紅字提示你。" },
      { target: "#tourBtn", always: true, title: "就是這樣，開始吧！",
        body: "填的內容會自動存在這台裝置，中途關掉也能接著填。想再看一次教學，隨時按右上角的「❓ 使用教學」。" }
    ],
    summary: [
      { target: ".sum-table tbody .check-pill", title: "逐列確認",
        body: "每一列都看過，沒問題就勾「沒問題」。全部勾完才能進下一段。" },
      { target: ".sum-table tbody [data-action=edit-step]", title: "要改就按「修改」",
        body: "按「修改」會帶你回到那一步，改好後按「回到統整表」就會回來，改過的列要重新勾一次。" },
      { target: "#sec-2", title: "AI 幫你檢查",
        body: "AI 會看你全部的選擇，對不清楚或互相矛盾的地方提出追問。每題可以回答、回去修改，或交給設計師決定。" },
      { target: "#sec-3", always: true, title: "全部處理完才能送出",
        body: "統整表勾完、AI 追問也都處理好，最後一段才會打開，可以寫補充說明再送出。" }
    ]
  };

  /* ---------- 狀態 ---------- */

  var ui = null;        // 導覽用的 DOM
  var cur = null;       // { kind, steps, i, lastFocus, panelOpened }
  var rafId = 0;
  var handTimer = 0;

  function reduced() {
    return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }
  function isMobile() { return window.innerWidth <= MOBILE_MAX; }

  function seenKey(kind) { return "gameReq.tour." + (hooks.code ? hooks.code() : "demo") + "." + kind; }
  function hasSeen(kind) { try { return localStorage.getItem(seenKey(kind)) === "1"; } catch (e) { return true; } }
  function markSeen(kind) { try { localStorage.setItem(seenKey(kind), "1"); } catch (e) { /* 略過 */ } }

  function visible(el) {
    if (!el || el.closest("[hidden]")) return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function findEls(step) {
    var sels = [].concat(step.target || []);
    if (step.panel) {
      var first = null;
      sels.some(function (s) { var el = document.querySelector(s); if (el) { first = el; return true; } return false; });
      return first ? [first] : [];
    }
    var out = [];
    sels.forEach(function (s) {
      var el = Array.prototype.filter.call(document.querySelectorAll(s), visible)[0];
      if (el) out.push(el);
    });
    return out;
  }

  function unionRect(els) {
    var r = null;
    els.forEach(function (el) {
      var b = el.getBoundingClientRect();
      if (!r) r = { top: b.top, left: b.left, right: b.right, bottom: b.bottom };
      else {
        r.top = Math.min(r.top, b.top); r.left = Math.min(r.left, b.left);
        r.right = Math.max(r.right, b.right); r.bottom = Math.max(r.bottom, b.bottom);
      }
    });
    if (r) { r.width = r.right - r.left; r.height = r.bottom - r.top; }
    return r;
  }

  function isFixed(el) {
    for (var n = el; n && n !== document.body; n = n.parentElement) {
      var p = getComputedStyle(n).position;
      if (p === "fixed" || p === "sticky") return true;
    }
    return false;
  }

  /* 這一站在目前畫面能不能用：找不到目標就跳過（panel 站只要「問 AI」按鈕在就可以） */
  function usable(step) {
    if (step.always) return true;
    if (step.panel) return visible(document.getElementById("aiFab")) || !!(hooks.panelOpen && hooks.panelOpen());
    return findEls(step).length > 0;
  }

  /* ---------- DOM ---------- */

  function build() {
    if (ui) return ui;
    var root = document.createElement("div");
    root.className = "tour";
    root.hidden = true;
    root.innerHTML =
      '<div class="tour-blocker"></div>' +
      '<div class="tour-spot" aria-hidden="true"><span class="tour-pulse"></span></div>' +
      '<div class="tour-hand" aria-hidden="true"><span class="tour-ripple"></span><span class="tour-finger">👆</span></div>' +
      '<div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tourTitle" aria-describedby="tourBody" tabindex="-1">' +
      '<div aria-live="polite" aria-atomic="true">' +
      '<p class="tour-count" id="tourCount"></p>' +
      '<h2 class="tour-title" id="tourTitle"></h2>' +
      '<p class="tour-body" id="tourBody"></p></div>' +
      '<div class="tour-actions">' +
      '<button type="button" class="tour-skip" data-tour="skip">跳過教學</button>' +
      '<span class="tour-nav">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-tour="prev">上一個</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-tour="next">下一個</button>' +
      "</span></div></div>";
    document.body.appendChild(root);
    ui = {
      root: root,
      blocker: root.querySelector(".tour-blocker"),
      spot: root.querySelector(".tour-spot"),
      hand: root.querySelector(".tour-hand"),
      card: root.querySelector(".tour-card"),
      count: root.querySelector("#tourCount"),
      title: root.querySelector("#tourTitle"),
      body: root.querySelector("#tourBody"),
      prev: root.querySelector("[data-tour=prev]"),
      next: root.querySelector("[data-tour=next]")
    };
    root.addEventListener("click", function (e) {
      var b = e.target.closest("[data-tour]");
      if (!b) return;
      var a = b.getAttribute("data-tour");
      if (a === "skip") end();
      else if (a === "prev") go(cur.p - 1);
      else if (a === "next") { if (cur.p >= cur.order.length - 1) end(); else go(cur.p + 1); }
    });
    return ui;
  }

  /* ---------- 開始／結束 ---------- */

  function start(kind) {
    if (cur) end(true);
    var steps = TOURS[kind];
    if (!steps) return;
    build();
    // 只有在會自動開始的那一步看過，才算看過（例如在歡迎頁按「使用教學」看不到卡片，之後仍會自動導覽）
    if (hooks.step && hooks.step() === AUTO_STEP[kind]) markSeen(kind);
    cur = { kind: kind, steps: steps, p: -1, i: -1, lastFocus: document.activeElement, panelOpened: false, panelWasOpen: hooks.panelOpen ? hooks.panelOpen() : false };
    ui.root.hidden = false;
    document.body.classList.add("tour-open");
    ui.root.classList.toggle("tour-reduced", reduced());
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    // 開始時決定這次會走哪幾站（找不到目標的站直接略過）
    cur.order = [];
    steps.forEach(function (st, i) { if (usable(st)) cur.order.push(i); });
    if (!cur.order.length) { end(); return; }
    go(0);
    requestAnimationFrame(function () { ui.root.classList.add("tour-in"); });
  }

  function end(silent) {
    if (!cur) return;
    var c = cur;
    if (c.panelOpened && !c.panelWasOpen && hooks.closePanel) hooks.closePanel();
    cur = null;
    clearTimeout(handTimer);
    cancelAnimationFrame(rafId);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", schedule);
    window.removeEventListener("scroll", schedule, true);
    ui.root.classList.remove("tour-in");
    document.body.classList.remove("tour-open");
    ui.root.hidden = true;
    if (!silent) {
      var f = c.lastFocus;
      if (!f || f === document.body || !document.contains(f)) f = document.getElementById("stepTitle") || document.getElementById("main");
      if (f && f.focus) f.focus({ preventScroll: true });
    }
  }

  /* 切換到這次導覽的第 p 站 */
  function go(p) {
    if (!cur || p < 0 || p >= cur.order.length) return;
    var idx = cur.order[p];
    var step = cur.steps[idx];
    cur.p = p;
    cur.i = idx;

    // AI 面板：panel 站打開，離開 panel 站就關掉
    if (step.panel && !(hooks.panelOpen && hooks.panelOpen())) {
      if (hooks.openPanel) { hooks.openPanel(); cur.panelOpened = true; }
    } else if (!step.panel && cur.panelOpened && !cur.panelWasOpen && hooks.panelOpen && hooks.panelOpen()) {
      hooks.closePanel();
      cur.panelOpened = false;
    }

    var isLast = p === cur.order.length - 1;
    ui.count.textContent = (p + 1) + "／" + cur.order.length;
    ui.title.textContent = step.title;
    ui.body.textContent = step.body;
    ui.prev.disabled = p === 0;
    ui.next.textContent = isLast ? "開始使用" : "下一個";

    ui.card.focus({ preventScroll: true });
    bringIntoView(step);
    layout(true);
  }

  /* ---------- 定位 ---------- */

  function freeArea() {
    var top = 0, bottom = window.innerHeight;
    var bar = document.querySelector(".topbar");
    if (bar) top = Math.max(0, bar.getBoundingClientRect().bottom);
    var nav = document.getElementById("bottomNav");
    if (nav && !nav.hidden) bottom = Math.min(bottom, nav.getBoundingClientRect().top);
    if (isMobile()) {
      // 手機：卡片固定在底部（或頂部），要扣掉它的高度
      var ch = ui.card.offsetHeight + 16;
      bottom = Math.min(bottom, window.innerHeight - ch);
    }
    return { top: top + 8, bottom: bottom - 8 };
  }

  function bringIntoView(step) {
    var els = findEls(step);
    if (!els.length || isFixed(els[0])) return;
    var r = unionRect(els);
    var a = freeArea();
    var room = a.bottom - a.top;
    var delta = 0;
    if (r.top < a.top || r.bottom > a.bottom) {
      delta = r.height <= room ? (r.top + r.height / 2) - (a.top + room / 2) : r.top - a.top;
    }
    if (Math.abs(delta) > 2) window.scrollBy({ top: delta, behavior: reduced() ? "auto" : "smooth" });
  }

  function schedule() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(function () { layout(false); });
  }

  function layout(restartHand) {
    if (!cur) return;
    var step = cur.steps[cur.i];
    var els = findEls(step);
    var vw = window.innerWidth, vh = window.innerHeight;
    var r = els.length ? unionRect(els) : null;
    if (r && (r.width === 0 || r.height === 0)) r = null;

    // 光圈
    if (r) {
      var s = { left: r.left - PAD, top: r.top - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
      // 只亮在畫面內的部分
      var t = Math.max(s.top, 4), b = Math.min(s.top + s.height, vh - 4);
      var l = Math.max(s.left, 4), rr = Math.min(s.left + s.width, vw - 4);
      ui.spot.style.cssText = "left:" + l + "px;top:" + t + "px;width:" + Math.max(0, rr - l) + "px;height:" + Math.max(0, b - t) + "px";
      ui.spot.classList.remove("tour-spot-none");
    } else {
      ui.spot.style.cssText = "left:" + vw / 2 + "px;top:" + vh / 2 + "px;width:0;height:0";
      ui.spot.classList.add("tour-spot-none");
    }

    placeCard(r, vw, vh);
    // 好幾個目標時（例如上一步／下一步），小手指向最後一個
    placeHand(r && els.length > 1 ? unionRect([els[els.length - 1]]) : r, restartHand);
  }

  function overlap(a, b) {
    var x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    var y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return x * y;
  }

  function placeCard(r, vw, vh) {
    var card = ui.card;
    var mobile = isMobile();
    card.classList.toggle("tour-card-dock", mobile);
    if (mobile) {
      // 手機：固定在底部；目標在畫面下半就改放頂部
      var lower = r && (r.top + r.height / 2) > vh * 0.5;
      card.classList.toggle("tour-card-top", !!lower);
      card.style.left = card.style.top = "";
      return;
    }
    card.classList.remove("tour-card-top");
    var cw = card.offsetWidth, ch = card.offsetHeight, m = 12;
    var x, y;
    if (!r) {
      x = (vw - cw) / 2; y = (vh - ch) / 2;
    } else {
      var hole = { left: r.left - PAD, top: r.top - PAD, right: r.right + PAD, bottom: r.bottom + PAD };
      var cx = r.left + r.width / 2 - cw / 2, cy = r.top + r.height / 2 - ch / 2;
      var cands = [
        { x: cx, y: hole.bottom + GAP },
        { x: cx, y: hole.top - GAP - ch },
        { x: hole.right + GAP, y: cy },
        { x: hole.left - GAP - cw, y: cy }
      ];
      var best = null;
      cands.forEach(function (c) {
        var cxx = Math.min(Math.max(c.x, m), vw - cw - m);
        var cyy = Math.min(Math.max(c.y, m), vh - ch - m);
        var box = { left: cxx, top: cyy, right: cxx + cw, bottom: cyy + ch };
        var score = overlap(box, hole) * 10 + Math.abs(cxx - c.x) + Math.abs(cyy - c.y);
        if (!best || score < best.score) best = { x: cxx, y: cyy, score: score };
      });
      // 目標太大放不下：放到離目標中心最遠的角落
      if (best.score > 1e5) {
        var corners = [[m, m], [vw - cw - m, m], [m, vh - ch - m], [vw - cw - m, vh - ch - m]];
        corners.forEach(function (c) {
          var box = { left: c[0], top: c[1], right: c[0] + cw, bottom: c[1] + ch };
          var sc = overlap(box, hole) * 10;
          if (sc < best.score) best = { x: c[0], y: c[1], score: sc };
        });
      }
      x = best.x; y = best.y;
    }
    card.style.left = Math.round(x) + "px";
    card.style.top = Math.round(y) + "px";
  }

  function placeHand(r, restart) {
    var hand = ui.hand;
    if (!r || reduced()) { hand.classList.add("tour-hand-off"); return; }
    hand.classList.remove("tour-hand-off");
    var vh = window.innerHeight, vw = window.innerWidth;
    // 指尖落點：目標中央偏下，但留在畫面內
    var tx = Math.min(Math.max(r.left + Math.min(r.width / 2, 120), 16), vw - 40);
    var ty = Math.min(Math.max(r.top + Math.min(r.height / 2, 80), 16), vh - 40);
    if (!restart) {
      hand.style.transform = "translate(" + tx + "px," + ty + "px)";
      return;
    }
    clearTimeout(handTimer);
    hand.classList.remove("tour-hand-tap", "tour-hand-move");
    // 從旁邊（右下或左上）滑進來
    var sx = tx + (tx > vw - 140 ? -110 : 110);
    var sy = ty + (ty > vh - 140 ? -90 : 90);
    hand.style.transform = "translate(" + sx + "px," + sy + "px)";
    hand.style.opacity = "0";
    void hand.offsetWidth;
    hand.classList.add("tour-hand-move");
    hand.style.transform = "translate(" + tx + "px," + ty + "px)";
    hand.style.opacity = "1";
    handTimer = setTimeout(function () { if (cur) hand.classList.add("tour-hand-tap"); }, 750);
  }

  /* ---------- 鍵盤 ---------- */

  function onKey(e) {
    if (!cur) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); return; }
    if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); if (cur.p >= cur.order.length - 1) end(); else go(cur.p + 1); return; }
    if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); go(cur.p - 1); return; }
    if (e.key === "Tab") {
      // 焦點留在說明卡內
      var f = Array.prototype.filter.call(ui.card.querySelectorAll("button"), function (b) { return !b.disabled; });
      if (!f.length) return;
      var a = document.activeElement, i = f.indexOf(a);
      if (!ui.card.contains(a)) { e.preventDefault(); f[0].focus(); return; }
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  }

  /* ---------- 對外 ---------- */

  window.AppTour = {
    init: function (h) { hooks = h || {}; },
    start: start,
    end: function () { end(); },
    isOpen: function () { return !!cur; },
    /* 第一次進到「遊戲目的」或「統整確認」時自動開始 */
    maybeAuto: function (stepId) {
      if (cur) return;
      var kind = stepId === "purpose" ? "main" : stepId === "summary" ? "summary" : null;
      if (!kind || hasSeen(kind)) return;
      setTimeout(function () { if (!cur && hooks.step && hooks.step() === stepId) start(kind); }, 450);
    },
    reset: function () {
      try { localStorage.removeItem(seenKey("main")); localStorage.removeItem(seenKey("summary")); } catch (e) { /* 略過 */ }
    }
  };
})();

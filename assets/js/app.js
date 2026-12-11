/*
 * 遊戲需求單：畫面與流程
 * 依賴：config.js（APP_CONFIG）、options.js（OPTIONS）、api.js（API）
 */
(function () {
  "use strict";

  var O = window.OPTIONS;
  var API = window.API;
  var CFG = window.APP_CONFIG || {};
  var STEPS = O.steps;
  var FLOW = STEPS.filter(function (s) { return s.id !== "welcome"; }); // 進度條上的 10 步
  var CODE_KEY = "gameReq.code";
  var DESIGNER_ID = "designer";

  /* ================= 小工具 ================= */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function nl2br(s) { return esc(s).replace(/\n/g, "<br>"); }

  function makeId() {
    var d = new Date();
    var rand = Math.random().toString(36).slice(2, 8);
    return "D" + d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") +
      "-" + Date.now().toString(36).slice(-5) + rand;
  }

  function fmtSize(bytes) {
    if (!bytes && bytes !== 0) return "";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
    return (bytes / 1024 / 1024).toFixed(1) + " MB";
  }

  function beerIcons(n) { return n > 0 ? new Array(n + 1).join("🍺") : ""; }

  function beerBadge(n) {
    if (!n) return '<span class="beers beers-zero">不另計</span>';
    return '<span class="beers" role="img" aria-label="費工程度 ' + n + ' 瓶">' + beerIcons(n) + "</span>";
  }

  function hueOf(id) {
    var hues = [168, 32, 196, 44, 146, 12, 210, 330, 90];
    var h = 0;
    for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return hues[h % hues.length];
  }

  function todayStr() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /* ================= 狀態 ================= */

  var session = {
    code: "",
    client: null,
    aiRemaining: null,
    submitRemaining: null,
    errors: {},
    pending: [],
    uploading: false,
    uploadNotice: [],
    chatBusy: false,
    chatError: null,
    reviewBusy: false,
    reviewError: null,
    panelOpen: false,
    pdfBase64: "",
    submitting: false
  };

  var state = null;

  function stateKey() { return "gameReq.state." + (session.code || "demo"); }

  function freshState() {
    return {
      v: 1,
      draftId: makeId(),
      step: "welcome",
      maxIdx: 0,
      returnToSummary: false,
      answers: {},
      files: [],
      chats: {},
      summary: { checks: {}, review: null, qa: {}, notes: "", reviewOpened: false },
      submitted: null
    };
  }

  function loadState() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(stateKey()) || "null"); } catch (e) { s = null; }
    if (!s || s.v !== 1) s = freshState();
    var base = freshState();
    Object.keys(base).forEach(function (k) { if (s[k] === undefined) s[k] = base[k]; });
    Object.keys(base.summary).forEach(function (k) { if (s.summary[k] === undefined) s.summary[k] = base.summary[k]; });
    if (!stepById(s.step) && s.step !== "done") s.step = "welcome";
    state = s;
    try { session.pdfBase64 = sessionStorage.getItem(stateKey() + ".pdf") || ""; } catch (e) { session.pdfBase64 = ""; }
  }

  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 150);
  }
  function saveNow() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(stateKey(), JSON.stringify(state)); } catch (e) { /* 空間不足時略過 */ }
  }

  /* ================= 步驟與欄位 ================= */

  function stepById(id) { return STEPS.filter(function (s) { return s.id === id; })[0] || null; }
  function flowIndex(id) { for (var i = 0; i < FLOW.length; i++) if (FLOW[i].id === id) return i; return -1; }
  function fieldOf(stepId, fid) { var s = stepById(stepId); return s ? s.fields.filter(function (f) { return f.id === fid; })[0] : null; }

  function ans(stepId) {
    if (!state.answers[stepId]) state.answers[stepId] = {};
    return state.answers[stepId];
  }

  function getVal(stepId, f) {
    var a = ans(stepId);
    var v = a[f.id];
    if (f.type === "gameplay") return v && typeof v === "object" ? v : { primary: "", backup: "" };
    if (f.type === "goals") return Array.isArray(v) && v.length ? v : [""];
    if ((f.type === "chips" || f.type === "cards") && f.multi) return Array.isArray(v) ? v : [];
    return v == null ? "" : v;
  }
  function setVal(stepId, fid, v) { ans(stepId)[fid] = v; }

  function contentMode() {
    var p = getVal("purpose", fieldOf("purpose", "purposes"));
    return p.some(function (x) { return O.fullContentPurposes.indexOf(x) >= 0; }) ? "full" : "lite";
  }

  function visibleFields(step) {
    if (step.id !== "content") return step.fields;
    var m = contentMode();
    return step.fields.filter(function (f) { return !f.mode || f.mode === m; });
  }

  function dimensionValue() { return getVal("dimension", fieldOf("dimension", "value")); }

  function optionsFor(stepId, f) {
    var opts = f.options || [];
    if (stepId === "style") {
      var d = dimensionValue();
      var dim = d === "dim-2d" ? "2d" : d === "dim-3d" ? "3d" : "";
      if (dim) opts = opts.filter(function (o) { return !o.dims || o.dims.indexOf(dim) >= 0; });
    }
    return opts;
  }

  function findOpt(f, id) {
    if (id === DESIGNER_ID) return O.designer;
    return (f.options || []).filter(function (o) { return o.id === id; })[0] || null;
  }

  function optName(f, id, stepId) {
    if (id === DESIGNER_ID) return "交給設計師決定";
    var o = findOpt(f, id);
    if (!o) return id;
    if (f.other && id === "other") {
      var t = (ans(stepId)[f.id + "Other"] || "").trim();
      return t ? "其他：" + t : "其他";
    }
    return o.name;
  }

  function beersOf(f, id) { var o = findOpt(f, id); return o && o.beers ? o.beers : 0; }

  /* ================= 啤酒計算（依規格） ================= */

  function beerParts() {
    var gp = getVal("gameplay", fieldOf("gameplay", "gameplay"));
    var inter = getVal("interaction", fieldOf("interaction", "items"));
    var interF = fieldOf("interaction", "items");
    var conF = fieldOf("context", "connection");
    var dimF = fieldOf("dimension", "value");
    var styF = fieldOf("style", "value");
    var exF = fieldOf("extras", "items");
    var parts = {
      gameplay: beersOf(fieldOf("gameplay", "gameplay"), gp.primary),
      interaction: inter.reduce(function (m, id) { return Math.max(m, beersOf(interF, id)); }, 0),
      connection: beersOf(conF, getVal("context", conF)),
      dimension: beersOf(dimF, getVal("dimension", dimF)),
      style: beersOf(styF, getVal("style", styF)),
      extras: getVal("extras", exF).reduce(function (s, id) { return s + beersOf(exF, id); }, 0)
    };
    return parts;
  }

  function beerTotal() {
    var p = beerParts();
    var total = p.gameplay + p.interaction + p.connection + p.dimension + p.style + p.extras;
    return { min: total, max: Math.ceil(total * 1.2) };
  }

  function beerRangeText(t) {
    t = t || beerTotal();
    return t.min === t.max ? String(t.min) : t.min + "–" + t.max;
  }

  /* ================= 文字摘要 ================= */

  function fieldValueText(stepId, f) {
    var v = getVal(stepId, f);
    switch (f.type) {
      case "chips":
      case "cards":
        if (f.multi) return v.length ? v.map(function (id) { return optName(f, id, stepId); }).join("、") : "";
        return v ? optName(f, v, stepId) : "";
      case "gameplay":
        if (!v.primary) return "";
        return optName(f, v.primary) + (v.backup ? "（備選：" + optName(f, v.backup) + "）" : "");
      case "goals":
        var g = v.map(function (x) { return (x || "").trim(); }).filter(Boolean);
        return g.map(function (x, i) { return (i + 1) + ". " + f.prefix + x; }).join("；");
      case "date":
        if (ans(stepId)[f.id + "Flexible"]) return f.flexibleLabel;
        return v || "";
      case "files":
        return state.files.map(function (x) { return x.name; }).join("、");
      default:
        return String(v || "").trim();
    }
  }

  function summaryText() {
    var lines = [];
    FLOW.forEach(function (step, i) {
      if (step.id === "summary") return;
      lines.push("【步驟 " + (i + 1) + "：" + step.title + "】");
      if (step.id === "content") lines.push("（內容版本：" + (contentMode() === "full" ? "完整版／教學用" : "精簡版／活動、獎勵、娛樂") + "）");
      visibleFields(step).forEach(function (f) {
        var t = fieldValueText(step.id, f);
        lines.push(f.label + "：" + (t || "（未填）"));
      });
    });
    lines.push("【預估費工程度】約 " + beerRangeText() + " 瓶啤酒（" + O.beerNote + "）");
    return lines.join("\n");
  }

  function stepOptionsText(step) {
    if (step.id === "summary") {
      return rowsData().map(function (r) { return r.section + "：" + r.value + "（🍺 " + r.beers + "）"; }).join("\n");
    }
    if (step.id === "welcome") return "（歡迎頁，還沒有選項）";
    var out = [];
    visibleFields(step).forEach(function (f) {
      out.push("■ " + f.label + (f.required ? "（必填）" : ""));
      var opts = optionsFor(step.id, f);
      if (f.type === "cards" || f.type === "gameplay") {
        opts.forEach(function (o) {
          out.push("- " + o.name + "：" + o.desc + "（一般遊戲：" + o.game + "；課堂用法：" + o.classroom + "）🍺 " + (o.beers || 0) + " 瓶" + (o.note ? "。" + o.note : ""));
        });
        if (f.designer) out.push("- 交給設計師決定（0 瓶）");
      } else if (f.type === "chips") {
        out.push("- " + opts.map(function (o) { return o.name; }).join("／") + (f.designer ? "／交給設計師決定" : ""));
      } else {
        out.push("- 自由填寫" + (f.placeholder ? "（" + f.placeholder + "）" : ""));
      }
    });
    return out.join("\n");
  }

  /* 統整表各列 */
  function rowsData() {
    var t = function (sid, fid) { return fieldValueText(sid, fieldOf(sid, fid)); };
    var p = beerParts();
    var contentVal;
    if (contentMode() === "full") {
      var g = getVal("content", fieldOf("content", "goals")).filter(function (x) { return (x || "").trim(); }).length;
      contentVal = [t("content", "stages"), t("content", "subject"), t("content", "unit"),
        g ? "學習目標 " + g + " 條" : "", t("content", "source") ? "題目：" + t("content", "source") : ""]
        .filter(Boolean).join("・");
    } else {
      contentVal = [t("content", "theme"), t("content", "age") ? "玩家：" + t("content", "age") : ""].filter(Boolean).join("・");
    }
    if (state.files.length) contentVal += (contentVal ? "・" : "") + "檔案 " + state.files.length + " 個";
    var players = t("context", "players");
    var ctxVal = [t("context", "where"), t("context", "how"), t("context", "duration"),
      players ? players + " 人" : "", t("context", "devices"), t("context", "network") ? "網路" + t("context", "network") : ""]
      .filter(Boolean).join("・");
    var vals = {
      purpose: { value: t("purpose", "purposes"), beers: 0 },
      content: { value: contentVal, beers: 0 },
      context: { value: ctxVal, beers: 0 },
      connection: { value: t("context", "connection"), beers: p.connection },
      gameplay: { value: t("gameplay", "gameplay"), beers: p.gameplay },
      interaction: { value: t("interaction", "items"), beers: p.interaction },
      dimension: { value: t("dimension", "value"), beers: p.dimension },
      style: { value: t("style", "value"), beers: p.style },
      extras: { value: t("extras", "items") || "不需要", beers: p.extras }
    };
    return O.summaryRows.map(function (r) {
      return { key: r.key, section: r.section, stepId: r.stepId, value: vals[r.key].value || "（未填）", beers: vals[r.key].beers };
    });
  }

  /* ================= 驗證 ================= */

  function validateStep(stepId) {
    var step = stepById(stepId);
    var errs = {};
    if (!step) return errs;
    visibleFields(step).forEach(function (f) {
      var v = getVal(stepId, f);
      var a = ans(stepId);
      if (f.type === "chips" || f.type === "cards") {
        if (f.required && (f.multi ? !v.length : !v)) {
          errs[f.id] = f.multi
            ? "請至少選一個" + (f.designer ? "，或選「交給設計師決定」" : "") + "。"
            : "請選一個" + (f.designer ? "，或選「交給設計師決定」" : "") + "。";
        } else if (f.other && v === "other" && !(a[f.id + "Other"] || "").trim()) {
          errs[f.id] = "請在「其他」旁邊的空格寫上是什麼。";
        } else if (stepId === "style" && v && v !== DESIGNER_ID && !optionsFor(stepId, f).some(function (o) { return o.id === v; })) {
          errs[f.id] = "這個畫風跟你選的 2D／3D 不相容，請重新選一個。";
        }
      } else if (f.type === "gameplay") {
        if (f.required && !v.primary) errs[f.id] = "請選一個主要玩法，或選「交給設計師決定」。";
      } else if (f.type === "goals") {
        if (f.required && !v.some(function (x) { return (x || "").trim(); })) errs[f.id] = "請至少寫一條學習目標，例如「比較兩個分數的大小」。";
      } else if (f.type === "date") {
        if (f.required && !v && !a[f.id + "Flexible"]) errs[f.id] = "請選一個日期，或勾選「" + f.flexibleLabel + "」。";
      } else if (f.type === "number") {
        if (String(v).trim() && !(/^\d+$/.test(String(v).trim()) && Number(v) >= (f.min || 0))) errs[f.id] = "請填寫正整數，例如 28。";
      } else if (f.type === "email") {
        if (String(v).trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim())) errs[f.id] = "這個 Email 格式好像不太對，請再檢查一下。";
      } else if (f.type === "files") {
        if (session.pending.some(function (p) { return p.status === "uploading" || p.status === "waiting"; })) {
          errs[f.id] = "檔案還在上傳中，請稍等一下再按下一步。";
        }
      } else if (f.required && !String(v || "").trim()) {
        errs[f.id] = "請填寫「" + f.label + "」。";
      }
    });
    if (stepId === "basic" && !errs.email) {
      var a = ans("basic");
      if (!String(a.email || "").trim() && !String(a.line || "").trim()) errs.email = "Email 和 LINE 至少填一個，設計師才聯絡得到你。";
    }
    return errs;
  }

  function incompleteSteps() {
    return FLOW.filter(function (s) {
      return s.id !== "summary" && Object.keys(validateStep(s.id)).length > 0;
    });
  }

  /* ================= 導覽 ================= */

  function goTo(stepId, opts) {
    opts = opts || {};
    state.step = stepId;
    var idx = flowIndex(stepId);
    if (idx > state.maxIdx) state.maxIdx = idx;
    if (stepId === "summary") state.returnToSummary = false;
    if (opts.returnToSummary) state.returnToSummary = true;
    saveNow();
    session.chatError = null;
    render();
    window.scrollTo(0, 0);
    var h = $("#stepTitle");
    if (h) h.focus({ preventScroll: true });
  }

  function tryLeave(target) {
    var errs = validateStep(state.step);
    session.errors[state.step] = errs;
    if (Object.keys(errs).length) {
      render();
      var first = Object.keys(errs)[0];
      var el = $("#field-" + state.step + "-" + first);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        var focusable = $("input, textarea, button", el);
        if (focusable) focusable.focus({ preventScroll: true });
      }
      return false;
    }
    goTo(target);
    return true;
  }

  function next() {
    var idx = flowIndex(state.step);
    if (state.step === "welcome") return goTo(FLOW[0].id);
    if (idx >= 0 && idx < FLOW.length - 1) tryLeave(FLOW[idx + 1].id);
  }

  function prev() {
    var idx = flowIndex(state.step);
    if (idx > 0) goTo(FLOW[idx - 1].id);
    else if (idx === 0) goTo("welcome");
  }

  /* ================= 繪製：外框 ================= */

  function render() {
    var view = $("#view");
    document.body.classList.toggle("is-welcome", state.step === "welcome");
    document.body.classList.toggle("is-done", state.step === "done");
    renderHeader();
    renderProgress();
    if (state.step === "welcome") view.innerHTML = welcomeHtml();
    else if (state.step === "done") view.innerHTML = doneHtml();
    else if (state.step === "summary") view.innerHTML = summaryHtml();
    else view.innerHTML = stepHtml(stepById(state.step));
    renderBottomNav();
    renderFileLists();
    if (session.panelOpen) renderPanel();
    $("#aiFab").hidden = state.step === "done";
    if (state.step === "done") renderPrintSheet();
    if (window.AppTour) window.AppTour.maybeAuto(state.step);
  }

  /* 重新繪製但保留目前的焦點 */
  function rerender() {
    var a = document.activeElement;
    var key = a && a.getAttribute ? a.getAttribute("data-fk") : null;
    render();
    if (key) {
      var el = $all("[data-fk]").filter(function (x) { return x.getAttribute("data-fk") === key; })[0];
      if (el) el.focus({ preventScroll: true });
    }
  }

  function renderHeader() {
    var who = $("#clientName");
    if (session.client) {
      who.textContent = session.client.name + (session.client.school ? "・" + session.client.school : "");
      who.hidden = false;
    }
    $("#demoBadge").hidden = !API.isDemo;
    $("#resetBtn").hidden = !state || state.step === "welcome" && state.maxIdx === 0 && !state.submitted;
    $("#tourBtn").hidden = !state || state.step === "done" || !window.AppTour;
  }

  function renderProgress() {
    var nav = $("#progress");
    if (!state || state.step === "welcome" || state.step === "done") { nav.hidden = true; return; }
    nav.hidden = false;
    var cur = flowIndex(state.step);
    var pct = Math.round(((cur + 1) / FLOW.length) * 100);
    var html = '<div class="progress-top"><span class="progress-label">第 ' + (cur + 1) + "／" + FLOW.length + " 步・<strong>" +
      esc(FLOW[cur].title) + '</strong></span><span class="progress-bar" aria-hidden="true"><span style="width:' + pct + '%"></span></span></div>';
    html += '<ol class="steps">';
    FLOW.forEach(function (s, i) {
      var reachable = i <= state.maxIdx;
      var cls = i === cur ? "current" : i < cur || i <= state.maxIdx ? "done" : "";
      html += '<li class="' + cls + '"><button type="button" data-action="goto" data-step="' + s.id + '"' +
        (reachable && i !== cur ? "" : " disabled") + (i === cur ? ' aria-current="step"' : "") +
        ' aria-label="第 ' + (i + 1) + " 步：" + esc(s.title) + (i === cur ? "（目前這一步）" : reachable ? "（按下跳到這一步）" : "（還沒到）") + '">' +
        '<span class="dot">' + (i + 1) + '</span><span class="name">' + esc(s.navTitle) + "</span></button></li>";
    });
    html += "</ol>";
    nav.innerHTML = html;
    var curBtn = $(".steps li.current", nav);
    if (curBtn && curBtn.scrollIntoView && nav.scrollWidth > nav.clientWidth) {
      var ol = $(".steps", nav);
      ol.scrollLeft = curBtn.offsetLeft - ol.clientWidth / 2 + curBtn.clientWidth / 2;
    }
  }

  function renderBottomNav() {
    var bar = $("#bottomNav");
    if (!state || state.step === "welcome" || state.step === "done") { bar.hidden = true; return; }
    bar.hidden = false;
    var t = beerTotal();
    var meter = '<div class="beer-meter" aria-live="polite"><span class="beer-meter-main">🍺 目前約 <strong>' + beerRangeText(t) +
      '</strong> 瓶</span><span class="beer-meter-note">' + esc(O.beerNote) + "</span></div>";
    var left = '<button type="button" class="btn btn-ghost" data-action="prev" aria-label="回到上一步">← 上一步</button>';
    var right = "";
    if (state.step === "summary") {
      right = '<span class="nav-spacer"></span>';
    } else if (state.returnToSummary) {
      right = '<button type="button" class="btn btn-primary" data-action="back-summary" aria-label="改好了，回到統整表">回到統整表 ↩</button>';
    } else {
      right = '<button type="button" class="btn btn-primary" data-action="next" aria-label="前往下一步">下一步 →</button>';
    }
    bar.innerHTML = '<div class="bottom-inner">' + left + meter + right + "</div>";
  }

  /* ================= 繪製：歡迎頁 ================= */

  function welcomeHtml() {
    var c = session.client || {};
    var resumed = state.maxIdx > 0 || (state.step !== "welcome" && state.step !== "done");
    var stepsList = FLOW.map(function (s, i) {
      return "<li><span class=\"mini-dot\">" + (i + 1) + "</span>" + esc(s.title) + (s.optional ? '<span class="tag-opt">選填</span>' : "") + "</li>";
    }).join("");
    var resumeTarget = FLOW[Math.min(state.maxIdx, FLOW.length - 1)];
    return '' +
      '<section class="welcome" aria-labelledby="stepTitle">' +
      '<div class="hero">' +
      '<p class="hero-kicker">🎮 遊戲需求單</p>' +
      '<h1 id="stepTitle" tabindex="-1">' + esc(c.name || "老師") + "，你好！</h1>" +
      (c.greeting ? '<p class="hero-greeting">' + nl2br(c.greeting) + "</p>" : "") +
      '<p class="hero-lead">不用懂遊戲也沒關係。照著步驟點一點，設計師就能知道你想要什麼樣的遊戲。</p>' +
      '<div class="hero-actions">' +
      (resumed
        ? '<button type="button" class="btn btn-primary btn-lg" data-action="goto-start" data-step="' + resumeTarget.id + '">繼續填寫（上次到：' + esc(resumeTarget.title) + "）</button>"
        : '<button type="button" class="btn btn-primary btn-lg" data-action="goto-start" data-step="' + FLOW[0].id + '">開始填寫 →</button>') +
      "</div>" +
      '<p class="tour-hint">💡 第一次用？進到選擇步驟時會有 1 分鐘的導覽，也可以隨時按右上角「使用教學」。</p>' +
      "</div>" +

      '<div class="info-grid">' +
      infoCard("📋", "這是什麼？", "這是一份「遊戲需求單」。你只要一步一步點選想要的遊戲樣子，最後會整理成一份需求表 PDF，你和設計師各一份，之後討論就有依據。") +
      infoCard("⏱️", "要花多久？", "大約 <strong>10–15 分鐘</strong>，一共 10 步。中途關掉也沒關係，填過的內容會自動存在這台裝置的瀏覽器裡，下次打開會接著填。") +
      infoCard("👆", "怎麼選？", "每個選項都是一張卡片，有示意圖、一句白話說明、<strong>「一般遊戲」</strong>的例子（讓你有畫面）和<strong>「課堂用法」</strong>。看不懂的就選<strong>「交給設計師決定」</strong>，或按右下角的<strong>「問 AI」</strong>。") +
      infoCard("🍺", "啤酒是什麼意思？", "啤酒代表<strong>費工程度，不是價錢</strong>。1 瓶＝很快就能完成，5 瓶＝非常費工。下方會一直顯示目前的總瓶數，最後以設計師評估為準。") +
      "</div>" +

      '<div class="beer-scale" aria-label="啤酒數說明">' +
      '<div><span class="beers">🍺</span><span>很快完成</span></div>' +
      '<div><span class="beers">🍺🍺🍺</span><span>普通費工</span></div>' +
      '<div><span class="beers">🍺🍺🍺🍺🍺</span><span>非常費工</span></div>' +
      "</div>" +

      '<div class="panel-soft"><h2>10 個步驟</h2><ol class="welcome-steps">' + stepsList + "</ol>" +
      '<p class="muted">最後一步會請你逐項確認，AI 也會幫你檢查有沒有矛盾或漏掉的地方，再送出。</p></div>' +
      "</section>";
  }

  function infoCard(icon, title, body) {
    return '<div class="info-card"><div class="info-icon" aria-hidden="true">' + icon + "</div><h2>" + esc(title) + "</h2><p>" + body + "</p></div>";
  }

  /* ================= 繪製：一般步驟 ================= */

  function stepHtml(step) {
    var idx = flowIndex(step.id);
    var errs = session.errors[step.id] || {};
    var errCount = Object.keys(errs).length;
    var intro = step.id === "content" && contentMode() === "lite" ? step.introLite : step.intro;
    var html = '<section class="step" aria-labelledby="stepTitle">' +
      '<header class="step-head"><p class="step-kicker">第 ' + (idx + 1) + " 步，共 " + FLOW.length + " 步" + (step.optional ? '<span class="tag-opt">選填</span>' : "") + "</p>" +
      '<h1 id="stepTitle" tabindex="-1">' + esc(step.title) + "</h1>" +
      (intro ? '<p class="step-intro">' + esc(intro) + "</p>" : "") + modeNote(step) + "</header>" +
      '<div class="error-summary" role="status" aria-live="polite">' +
      (errCount ? "還有 " + errCount + " 個地方需要補一下，已經在下面用紅字標出來了。" : "") + "</div>";
    visibleFields(step).forEach(function (f) { html += fieldHtml(step, f); });
    html += "</section>";
    return html;
  }

  function modeNote(step) {
    if (step.id === "content") {
      var names = getVal("purpose", fieldOf("purpose", "purposes")).map(function (id) { return optName(fieldOf("purpose", "purposes"), id); });
      if (contentMode() === "full") {
        return '<p class="note-box">📖 因為你在「遊戲目的」選了「' + esc(names.join("、")) + "」，這裡顯示完整的教材欄位。</p>";
      }
      return '<p class="note-box">🎈 因為遊戲目的不是教學' + (names.length ? "（" + esc(names.join("、")) + "）" : "") + "，這裡只問主題和想放進去的內容，課綱欄位都省略了。</p>";
    }
    if (step.id === "style") {
      var d = dimensionValue();
      if (d === "dim-2d") return '<p class="note-box">🖼️ 你選了「2D 平面」，這裡只顯示 2D 可以用的畫風。</p>';
      if (d === "dim-3d") return '<p class="note-box">🧊 你選了「3D 立體」，這裡只顯示 3D 可以用的畫風。</p>';
      return '<p class="note-box">🤝 2D／3D 交給設計師決定，所以全部畫風都列出來給你參考。</p>';
    }
    return "";
  }

  function fieldShell(step, f, inner, labelFor) {
    var errs = session.errors[step.id] || {};
    var err = errs[f.id];
    var lblId = "lbl-" + step.id + "-" + f.id;
    var tag = labelFor ? 'label for="' + labelFor + '"' : "div";
    var tagClose = labelFor ? "label" : "div";
    return '<div class="field field-' + f.type + (err ? " has-error" : "") + '" id="field-' + step.id + "-" + f.id + '">' +
      "<" + tag + ' class="field-label" id="' + lblId + '">' + esc(f.label) +
      (f.required ? '<span class="tag-req">必填</span>' : "") + "</" + tagClose + ">" +
      (f.hint ? '<p class="field-hint" id="hint-' + step.id + "-" + f.id + '">' + esc(f.hint) + "</p>" : "") +
      inner +
      '<p class="field-error" id="err-' + step.id + "-" + f.id + '"' + (err ? "" : " hidden") + ">" + (err ? "⚠️ " + esc(err) : "") + "</p>" +
      "</div>";
  }

  function describedBy(step, f) {
    var ids = [];
    if (f.hint) ids.push("hint-" + step.id + "-" + f.id);
    ids.push("err-" + step.id + "-" + f.id);
    return ' aria-describedby="' + ids.join(" ") + '"';
  }

  function fieldHtml(step, f) {
    var v = getVal(step.id, f);
    var a = ans(step.id);
    var base = 'data-step="' + step.id + '" data-field="' + f.id + '"';
    var inputId = "in-" + step.id + "-" + f.id;
    var errs = session.errors[step.id] || {};
    var inval = errs[f.id] ? ' aria-invalid="true"' : "";
    switch (f.type) {
      case "text":
      case "email":
      case "number":
        return fieldShell(step, f,
          '<input class="input" id="' + inputId + '" data-fk="' + inputId + '" ' + base + ' data-action="input"' +
          ' type="' + (f.type === "number" ? "text" : f.type) + '"' + (f.type === "number" ? ' inputmode="numeric"' : "") +
          (f.autocomplete ? ' autocomplete="' + f.autocomplete + '"' : "") +
          ' placeholder="' + esc(f.placeholder || "") + '" value="' + esc(v) + '"' + describedBy(step, f) + inval + ">", inputId);
      case "textarea":
        return fieldShell(step, f,
          '<textarea class="input" rows="4" id="' + inputId + '" data-fk="' + inputId + '" ' + base + ' data-action="input" placeholder="' +
          esc(f.placeholder || "") + '"' + describedBy(step, f) + inval + ">" + esc(v) + "</textarea>", inputId);
      case "date":
        var flex = !!a[f.id + "Flexible"];
        return fieldShell(step, f,
          '<div class="date-row"><input class="input input-date" type="date" min="' + todayStr() + '" id="' + inputId + '" data-fk="' + inputId + '" ' + base +
          ' data-action="input" value="' + esc(v) + '"' + (flex ? " disabled" : "") + describedBy(step, f) + inval + ">" +
          '<label class="check-line"><input type="checkbox" data-fk="' + inputId + '-flex" ' + base + ' data-action="flex"' + (flex ? " checked" : "") + "> " +
          esc(f.flexibleLabel) + "</label></div>", inputId);
      case "goals":
        var goals = v.slice(0, f.max || 3);
        var gh = '<ol class="goals">';
        goals.forEach(function (g, i) {
          var gid = inputId + "-" + i;
          gh += '<li><label class="goal-prefix" for="' + gid + '">' + esc(f.prefix) + "…</label>" +
            '<div class="goal-row"><input class="input" id="' + gid + '" data-fk="' + gid + '" ' + base + ' data-action="goal" data-index="' + i +
            '" placeholder="' + esc(f.placeholder) + '" value="' + esc(g) + '"' + describedBy(step, f) + inval + ">" +
            (goals.length > 1 ? '<button type="button" class="btn-icon" data-fk="' + gid + '-rm" ' + base + ' data-action="goal-remove" data-index="' + i +
              '" aria-label="刪除第 ' + (i + 1) + ' 條學習目標">✕</button>' : "") + "</div></li>";
        });
        gh += "</ol>";
        if (goals.length < (f.max || 3)) gh += '<button type="button" class="btn btn-soft btn-sm" data-fk="' + inputId + '-add" ' + base + ' data-action="goal-add">＋ 再加一條（最多 ' + (f.max || 3) + " 條）</button>";
        return fieldShell(step, f, gh);
      case "chips":
        return fieldShell(step, f, chipsHtml(step, f, v));
      case "cards":
      case "gameplay":
        return fieldShell(step, f, cardsHtml(step, f, v));
      case "files":
        return fieldShell(step, f, filesHtml(step, f));
    }
    return "";
  }

  function chipsHtml(step, f, v) {
    var opts = optionsFor(step.id, f).slice();
    var base = 'data-step="' + step.id + '" data-field="' + f.id + '"';
    var html = '<div class="chips" role="group" aria-labelledby="lbl-' + step.id + "-" + f.id + '">';
    var list = opts.map(function (o) { return { id: o.id, name: o.name }; });
    if (f.designer) list.push({ id: DESIGNER_ID, name: "🤝 交給設計師決定" });
    list.forEach(function (o) {
      var on = f.multi ? v.indexOf(o.id) >= 0 : v === o.id;
      html += '<button type="button" class="chip' + (on ? " on" : "") + (o.id === DESIGNER_ID ? " chip-designer" : "") + '" ' + base +
        ' data-action="pick" data-opt="' + o.id + '" data-fk="chip-' + step.id + "-" + f.id + "-" + o.id + '" aria-pressed="' + on + '">' +
        (on ? '<span class="chip-check" aria-hidden="true">✓</span>' : "") + esc(o.name) + "</button>";
    });
    html += "</div>";
    if (f.other && v === "other") {
      var oid = "in-" + step.id + "-" + f.id + "-other";
      html += '<div class="other-row"><label for="' + oid + '">是哪個？</label><input class="input" id="' + oid + '" data-fk="' + oid +
        '" data-step="' + step.id + '" data-field="' + f.id + 'Other" data-action="input" placeholder="例如：生活課、特教、校本課程" value="' +
        esc(ans(step.id)[f.id + "Other"] || "") + '"></div>';
    }
    return html;
  }

  function mediaHtml(o) {
    var hue = hueOf(o.id);
    var img = CFG.SHOW_IMAGES
      ? '<img src="assets/img/options/' + encodeURIComponent(o.id) + '.webp" alt="" loading="lazy" onerror="this.remove()">'
      : "";
    return '<span class="card-media" style="--h:' + hue + '" aria-hidden="true"><span class="card-emoji">' + o.emoji + "</span>" + img + "</span>";
  }

  function cardsHtml(step, f, v) {
    var isGp = f.type === "gameplay";
    var opts = optionsFor(step.id, f).slice();
    var designer = Object.assign({}, O.designer);
    if (f.designerDesc) designer.desc = f.designerDesc;
    if (f.designer) opts.push(designer);
    var base = 'data-step="' + step.id + '" data-field="' + f.id + '"';
    var html = "";
    if (f.notes) html += '<ul class="note-list">' + f.notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>";
    if (isGp) {
      html += '<p class="gp-status" aria-live="polite">主要玩法：<strong>' + (v.primary ? esc(optName(f, v.primary)) : "還沒選") +
        "</strong>　備選：<strong>" + (v.backup ? esc(optName(f, v.backup)) : "（選填）") + "</strong></p>";
    }
    html += '<div class="cards" role="group" aria-labelledby="lbl-' + step.id + "-" + f.id + '">';
    opts.forEach(function (o) {
      var on, isBackup = false;
      if (isGp) { on = v.primary === o.id; isBackup = v.backup === o.id; }
      else on = f.multi ? v.indexOf(o.id) >= 0 : v === o.id;
      var isDes = o.id === DESIGNER_ID;
      html += '<div class="card' + (on ? " selected" : "") + (isBackup ? " backup" : "") + (isDes ? " card-designer" : "") + '">' +
        '<button type="button" class="card-main" ' + base + ' data-action="pick" data-opt="' + o.id + '" data-fk="card-' + step.id + "-" + f.id + "-" + o.id +
        '" aria-pressed="' + on + '" aria-label="' + esc(o.name) + (isGp ? (on ? "（目前的主要玩法）" : "，設為主要玩法") : on ? "（已選）" : "") + "，費工程度 " + (o.beers || 0) + ' 瓶">' +
        mediaHtml(o) +
        '<span class="card-body">' +
        '<span class="card-head"><span class="card-title">' + esc(o.name) + "</span>" + beerBadge(o.beers || 0) + "</span>" +
        '<span class="card-desc">' + esc(o.desc) + "</span>" +
        (o.game ? '<span class="card-line"><b>一般遊戲：</b>' + esc(o.game) + "</span>" : "") +
        (o.classroom ? '<span class="card-line"><b>課堂用法：</b>' + esc(o.classroom) + "</span>" : "") +
        (o.note ? '<span class="card-note">⚠️ ' + esc(o.note) + "</span>" : "") +
        "</span>" +
        '<span class="card-badge" aria-hidden="true">' + (on ? (isGp ? "★ 主要玩法" : "✓ 已選") : isBackup ? "☆ 備選" : "") + "</span>" +
        "</button>";
      if (o.fit || o.unfit) {
        html += '<details class="card-more"><summary data-fk="more-' + step.id + "-" + o.id + '">適合／不適合</summary>' +
          (o.fit ? '<p><span class="fit">👍 適合</span>' + esc(o.fit) + "</p>" : "") +
          (o.unfit ? '<p><span class="unfit">✋ 不適合</span>' + esc(o.unfit) + "</p>" : "") + "</details>";
      }
      if (isGp && !isDes) {
        var canBackup = v.primary && v.primary !== DESIGNER_ID && !on;
        html += '<button type="button" class="btn btn-soft btn-sm backup-btn' + (isBackup ? " on" : "") + '" ' + base + ' data-action="backup" data-opt="' + o.id +
          '" data-fk="bk-' + o.id + '" aria-pressed="' + isBackup + '"' + (canBackup || isBackup ? "" : " disabled") +
          ' aria-label="' + (isBackup ? "取消把「" + esc(o.name) + "」當備選" : "把「" + esc(o.name) + "」設為備選玩法") + '">' +
          (isBackup ? "☆ 已設為備選（按一下取消）" : "設為備選") + "</button>";
      }
      html += "</div>";
    });
    html += "</div>";
    return html;
  }

  /* ================= 選擇處理 ================= */

  function pick(stepId, fid, optId) {
    var f = fieldOf(stepId, fid);
    var v = getVal(stepId, f);
    if (f.type === "gameplay") {
      v = { primary: optId, backup: v.backup === optId || optId === DESIGNER_ID ? "" : v.backup };
    } else if (f.multi) {
      v = v.slice();
      if (optId === DESIGNER_ID) v = v.indexOf(DESIGNER_ID) >= 0 ? [] : [DESIGNER_ID];
      else {
        v = v.filter(function (x) { return x !== DESIGNER_ID; });
        var i = v.indexOf(optId);
        if (i >= 0) v.splice(i, 1); else v.push(optId);
      }
    } else {
      v = optId;
    }
    setVal(stepId, fid, v);
    if (stepId === "dimension") {
      var styF = fieldOf("style", "value");
      var sv = getVal("style", styF);
      if (sv && sv !== DESIGNER_ID && !optionsFor("style", styF).some(function (o) { return o.id === sv; })) setVal("style", "value", "");
    }
    clearErr(stepId, fid);
    save();
    rerender();
  }

  function toggleBackup(optId) {
    var f = fieldOf("gameplay", "gameplay");
    var v = getVal("gameplay", f);
    setVal("gameplay", "gameplay", { primary: v.primary, backup: v.backup === optId ? "" : optId });
    save();
    rerender();
  }

  function clearErr(stepId, fid) {
    var e = session.errors[stepId];
    if (e && e[fid]) {
      delete e[fid];
      return true;
    }
    return false;
  }

  /* 文字輸入：不重繪，只更新狀態與錯誤提示 */
  function onInput(el) {
    var stepId = el.getAttribute("data-step");
    var fid = el.getAttribute("data-field");
    var action = el.getAttribute("data-action");
    if (action === "goal") {
      var f = fieldOf(stepId, fid);
      var g = getVal(stepId, f).slice();
      g[Number(el.getAttribute("data-index"))] = el.value;
      setVal(stepId, fid, g);
    } else {
      setVal(stepId, fid, el.value);
    }
    var baseFid = fid.replace(/Other$/, "");
    var changed = clearErr(stepId, baseFid);
    if (stepId === "basic" && (fid === "line" || fid === "email")) changed = clearErr("basic", "email") || changed;
    if (changed) {
      var box = $("#field-" + stepId + "-" + baseFid + (stepId === "basic" && fid === "line" ? "" : ""));
      [box, stepId === "basic" ? $("#field-basic-email") : null].forEach(function (b) {
        if (!b) return;
        b.classList.remove("has-error");
        var p = $(".field-error", b);
        if (p) { p.hidden = true; p.textContent = ""; }
        $all("[aria-invalid]", b).forEach(function (x) { x.removeAttribute("aria-invalid"); });
      });
    }
    save();
  }

  /* ================= 檔案上傳 ================= */

  function filesHtml(step, f) {
    var inId = "file-" + step.id + "-" + f.id;
    return '<div class="dropzone" data-dropzone>' +
      '<div class="dz-icon" aria-hidden="true">📎</div>' +
      '<p class="dz-text">把檔案拖到這裡，或</p>' +
      '<button type="button" class="btn btn-soft" data-action="choose-file" data-target="' + inId + '" data-fk="' + inId + '-btn">選擇檔案</button>' +
      '<input type="file" id="' + inId + '" class="visually-hidden" multiple tabindex="-1" aria-hidden="true" data-file-input ' +
      'accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg,.gif,.webp,.heic,image/*,application/pdf">' +
      '<p class="dz-limit">單檔 10 MB 以內，最多 ' + O.upload.maxFiles + " 個檔案</p>" +
      "</div>" +
      '<div class="upload-notice" data-upload-notice role="status" aria-live="polite"></div>' +
      '<ul class="file-list" data-file-list aria-label="已上傳的檔案"></ul>';
  }

  function renderFileLists() {
    var lists = $all("[data-file-list]");
    if (!lists.length) return;
    var html = "";
    state.files.forEach(function (x, i) {
      html += '<li class="file-item ok"><span class="file-icon" aria-hidden="true">✅</span><span class="file-name">' + esc(x.name) +
        '</span><span class="file-meta">' + fmtSize(x.size) + "・已上傳</span>" +
        '<button type="button" class="btn-icon" data-action="file-remove" data-index="' + i + '" data-fk="fr-' + esc(x.id) + '" aria-label="從清單移除「' + esc(x.name) + '」">✕</button></li>';
    });
    var total = session.pending.length;
    session.pending.forEach(function (p, i) {
      var meta, icon, extra = "";
      if (p.status === "uploading") { icon = "⏳"; meta = "上傳中…"; extra = '<span class="file-progress" aria-hidden="true"><span></span></span>'; }
      else if (p.status === "waiting") { icon = "🕒"; meta = "等待上傳"; }
      else { icon = "⚠️"; meta = p.error || "上傳失敗"; }
      html += '<li class="file-item ' + p.status + '"><span class="file-icon" aria-hidden="true">' + icon + '</span><span class="file-name">' + esc(p.file.name) +
        '</span><span class="file-meta">' + fmtSize(p.file.size) + "・" + esc(meta) + "</span>" + extra +
        (p.status === "error" ? '<button type="button" class="btn btn-soft btn-sm" data-action="file-retry" data-tmp="' + p.tmp + '">重試</button>' : "") +
        (p.status !== "uploading" ? '<button type="button" class="btn-icon" data-action="pending-remove" data-tmp="' + p.tmp + '" aria-label="從清單移除「' + esc(p.file.name) + '」">✕</button>' : "") +
        "</li>";
    });
    var active = session.pending.filter(function (p) { return p.status === "uploading" || p.status === "waiting"; }).length;
    lists.forEach(function (ul) { ul.innerHTML = html; });
    $all("[data-upload-notice]").forEach(function (n) {
      var msgs = session.uploadNotice.slice();
      if (active) msgs.unshift("正在上傳，還剩 " + active + " 個檔案，請稍等…");
      n.innerHTML = msgs.map(function (m) { return "<p>" + esc(m) + "</p>"; }).join("");
    });
    void total;
  }

  function addFiles(fileList) {
    var notices = [];
    Array.prototype.forEach.call(fileList, function (file) {
      var count = state.files.length + session.pending.length;
      if (count >= O.upload.maxFiles) { notices.push("最多只能上傳 " + O.upload.maxFiles + " 個檔案，「" + file.name + "」沒有加入。"); return; }
      if (file.size > O.upload.maxBytes) { notices.push("「" + file.name + "」超過 10 MB，請壓縮或分成小檔案再上傳。"); return; }
      if (file.size === 0) { notices.push("「" + file.name + "」是空的檔案，沒有加入。"); return; }
      session.pending.push({ tmp: "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), file: file, status: "waiting", error: "" });
    });
    session.uploadNotice = notices;
    clearErr("content", "materials");
    clearErr("content", "assets");
    renderFileLists();
    processQueue();
  }

  function readBase64(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var s = String(r.result || "");
        var i = s.indexOf(",");
        resolve(i >= 0 ? s.slice(i + 1) : s);
      };
      r.onerror = function () { reject(r.error); };
      r.readAsDataURL(file);
    });
  }

  function processQueue() {
    if (session.uploading) return;
    var item = session.pending.filter(function (p) { return p.status === "waiting"; })[0];
    if (!item) { renderFileLists(); return; }
    session.uploading = true;
    item.status = "uploading";
    renderFileLists();
    readBase64(item.file)
      .then(function (b64) {
        return API.upload(session.code, state.draftId, { name: item.file.name, mimeType: item.file.type || "application/octet-stream", base64: b64 });
      }, function () {
        return { ok: false, error: "讀不到這個檔案，請重新選擇。" };
      })
      .then(function (res) {
        if (res && res.ok && res.file) {
          var idx = session.pending.indexOf(item);
          if (idx >= 0) session.pending.splice(idx, 1);
          if (!item.removed) {
            state.files.push({ id: res.file.id, name: res.file.name || item.file.name, url: res.file.url || "", size: res.file.size || item.file.size });
            saveNow();
          }
        } else {
          item.status = "error";
          item.error = (res && res.error) || "上傳失敗";
        }
        session.uploading = false;
        processQueue();
      });
  }

  function waitUploads() {
    return new Promise(function (resolve) {
      (function check() {
        var busy = session.pending.some(function (p) { return p.status === "uploading" || p.status === "waiting"; });
        if (!busy) resolve(); else setTimeout(check, 300);
      })();
    });
  }

  /* ================= 統整頁 ================= */

  function allChecked(rows) {
    return rows.every(function (r) { return state.summary.checks[r.key] === r.value; });
  }

  function questionHandled(q) {
    var a = state.summary.qa[q.id] || {};
    return !!(a.deferred || a.edited || (a.answer || "").trim());
  }

  function allQuestionsHandled() {
    var rv = state.summary.review;
    return !!rv && rv.questions.every(questionHandled);
  }

  function summaryHtml() {
    var rows = rowsData();
    var t = beerTotal();
    var missing = incompleteSteps();
    var checked = allChecked(rows);
    var html = '<section class="step summary" aria-labelledby="stepTitle">' +
      '<header class="step-head"><p class="step-kicker">第 ' + FLOW.length + " 步，共 " + FLOW.length + ' 步</p><h1 id="stepTitle" tabindex="-1">統整確認</h1>' +
      '<p class="step-intro">分成三段：① 逐項確認你的選擇 → ② AI 幫你檢查、追問 → ③ 補充說明並送出。</p></header>';

    if (missing.length) {
      html += '<div class="warn-box" role="alert"><p><strong>還有步驟沒有填完：</strong></p><ul>' +
        missing.map(function (s) {
          return '<li>' + esc(s.title) + ' <button type="button" class="btn btn-soft btn-sm" data-action="edit-step" data-step="' + s.id + '">去補填</button></li>';
        }).join("") + "</ul></div>";
    }

    /* 10-1 */
    var doneCount = rows.filter(function (r) { return state.summary.checks[r.key] === r.value; }).length;
    html += '<div class="sum-section" id="sec-1"><h2><span class="sec-no">1</span>統整表：逐項確認</h2>' +
      '<p class="muted">每一列都看過、沒問題就勾「沒問題」；要改的按「修改」，改完會有按鈕帶你回來。改過的列要重新勾一次。（已確認 ' + doneCount + "／" + rows.length + "）</p>" +
      '<div class="table-wrap"><table class="sum-table"><thead><tr><th scope="col">項目</th><th scope="col">你的選擇</th><th scope="col">🍺</th><th scope="col">確認</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var on = state.summary.checks[r.key] === r.value;
      var wasChecked = state.summary.checks[r.key] !== undefined && !on;
      html += '<tr class="' + (on ? "ok" : "") + '"><th scope="row">' + esc(r.section) + "</th>" +
        "<td>" + esc(r.value) + (wasChecked ? '<span class="changed-tag">已修改，請重新確認</span>' : "") + "</td>" +
        '<td class="td-beer">' + (r.beers ? '<span class="beers" role="img" aria-label="' + r.beers + ' 瓶">' + beerIcons(r.beers) + "</span>" : "—") + "</td>" +
        '<td class="td-actions"><label class="check-pill' + (on ? " on" : "") + '"><input type="checkbox" data-action="row-check" data-key="' + r.key + '" data-fk="rc-' + r.key + '"' + (on ? " checked" : "") +
        ' aria-label="' + esc(r.section) + '沒問題"> 沒問題</label>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="edit-step" data-step="' + r.stepId + '" aria-label="修改' + esc(r.section) + '">✎ 修改</button></td></tr>';
    });
    html += '</tbody><tfoot><tr><th scope="row">合計</th><td colspan="3"><strong class="total-beer">約 ' + beerRangeText(t) + " 瓶</strong>" +
      '<span class="muted">（' + esc(O.beerNote) + "）</span></td></tr></tfoot></table></div>";
    html += '<p class="formula muted">計算方式：玩法＋互動方式（取最高的一項）＋連線＋2D／3D＋畫風＋各項加值功能；「交給設計師決定」算 0 瓶。</p>';
    if (!state.summary.reviewOpened) {
      html += '<div class="sec-actions"><button type="button" class="btn btn-primary" data-action="open-review"' + (checked && !missing.length ? "" : " disabled") + ">下一段：AI 檢查 →</button>" +
        (checked ? "" : '<span class="muted">全部勾完「沒問題」才能進下一段</span>') + "</div>";
    }
    html += "</div>";

    /* 10-2 */
    var sec2Open = state.summary.reviewOpened && checked && !missing.length;
    html += '<div class="sum-section' + (sec2Open ? "" : " locked") + '" id="sec-2"><h2><span class="sec-no">2</span>AI 檢查與追問</h2>';
    if (!sec2Open) {
      html += '<p class="muted">🔒 ' + (state.summary.reviewOpened ? "統整表有列需要重新確認，確認完才會打開。" : "完成上面的統整表確認後打開。") + "</p></div>";
    } else {
      html += reviewHtml();
      html += "</div>";
    }

    /* 10-3 */
    var sec3Open = sec2Open && allQuestionsHandled();
    html += '<div class="sum-section' + (sec3Open ? "" : " locked") + '" id="sec-3"><h2><span class="sec-no">3</span>補充說明與送出</h2>';
    if (!sec3Open) {
      html += '<p class="muted">🔒 AI 追問都處理完後打開。</p></div>';
    } else {
      html += '<label class="field-label" for="notes">補充說明（選填）</label>' +
        '<p class="field-hint">例如：預算上限、特別想要的東西、參考過的遊戲、其他想跟設計師說的話。</p>' +
        '<textarea class="input" id="notes" rows="5" data-fk="notes" data-action="notes" placeholder="想到什麼都可以寫">' + esc(state.summary.notes) + "</textarea>" +
        '<div class="submit-box"><p>送出後會產生「需求表 PDF」，' + (API.isDemo ? "（示範模式不會真的送出，完成頁可以列印或另存 PDF）" : "設計師和你的信箱都會收到一份。") + "</p>" +
        '<button type="button" class="btn btn-accent btn-lg" data-action="submit">送出並產生需求表</button></div></div>';
    }
    html += "</section>";
    return html;
  }

  function reviewHtml() {
    var rv = state.summary.review;
    var html = "";
    if (session.reviewBusy) {
      return '<div class="loading-box" role="status"><span class="spinner" aria-hidden="true"></span>AI 正在看你的全部選擇，大約需要 10–30 秒…</div>';
    }
    if (session.reviewError) {
      html += errorBox(session.reviewError, "review-retry");
    }
    if (!rv) {
      html += '<p>AI 會讀完你的全部選擇，找出<strong>互相矛盾</strong>、<strong>不夠清楚</strong>或<strong>漏掉</strong>的地方，最多追問 5 題。' +
        '（會用掉 1 次 AI 提問' + (session.aiRemaining != null ? "，目前還剩 " + session.aiRemaining + " 次" : "") + "）</p>" +
        '<div class="sec-actions"><button type="button" class="btn btn-primary" data-action="review-run">開始 AI 檢查</button></div>';
      return html;
    }
    if (rv.oneLine) html += '<div class="oneline"><span class="oneline-label">AI 的一句話摘要</span><p>' + esc(rv.oneLine) + "</p></div>";
    if (rv.basis !== summaryText()) {
      html += '<p class="note-box">你在檢查之後改過選項。需要的話可以 <button type="button" class="btn btn-soft btn-sm" data-action="review-run">重新檢查</button>（會用掉 1 次 AI 提問）</p>';
    }
    if (!rv.questions.length) {
      html += '<p class="ok-box">👍 AI 看過了，沒有發現需要追問的地方。可以繼續下一段。</p>';
      return html;
    }
    var handled = rv.questions.filter(questionHandled).length;
    html += '<p class="muted">每一題可以直接回答、按「回去修改」，或「交給設計師決定」。（已處理 ' + handled + "／" + rv.questions.length + "）</p>";
    var kindName = { conflict: "可能矛盾", unclear: "不夠清楚", missing: "可能漏掉" };
    html += '<ol class="qa-list">';
    rv.questions.forEach(function (q) {
      var a = state.summary.qa[q.id] || {};
      var done = questionHandled(q);
      var st = stepById(q.stepId);
      var aid = "qa-" + q.id;
      html += '<li class="qa' + (done ? " done" : "") + '"><div class="qa-head"><span class="kind kind-' + esc(q.kind) + '">' + esc(kindName[q.kind] || "追問") + "</span>" +
        (st ? '<span class="muted">相關步驟：' + esc(st.title) + "</span>" : "") +
        (done ? '<span class="qa-done">✓ 已處理</span>' : "") + "</div>" +
        '<p class="qa-q">' + esc(q.question) + "</p>";
      if (a.deferred) {
        html += '<p class="qa-state">🤝 這題交給設計師決定。 <button type="button" class="btn btn-ghost btn-sm" data-action="qa-undefer" data-q="' + esc(q.id) + '">改成自己回答</button></p>';
      } else {
        html += '<label class="visually-hidden" for="' + aid + '">回答這一題</label>' +
          '<textarea class="input" rows="2" id="' + aid + '" data-fk="' + aid + '" data-action="qa-answer" data-q="' + esc(q.id) + '" placeholder="在這裡回答…">' + esc(a.answer || "") + "</textarea>" +
          (a.edited ? '<p class="qa-state">✎ 你已經回去修改過相關選項。</p>' : "") +
          '<div class="qa-actions">' +
          (st ? '<button type="button" class="btn btn-soft btn-sm" data-action="qa-edit" data-q="' + esc(q.id) + '" data-step="' + esc(q.stepId) + '">回去修改</button>' : "") +
          '<button type="button" class="btn btn-ghost btn-sm" data-action="qa-defer" data-q="' + esc(q.id) + '">交給設計師決定</button></div>';
      }
      html += "</li>";
    });
    html += "</ol>";
    return html;
  }

  function errorBox(err, retryAction) {
    return '<div class="error-box" role="alert"><p>⚠️ ' + esc(err.error) + "</p>" +
      (err.network && retryAction ? '<button type="button" class="btn btn-soft btn-sm" data-action="' + retryAction + '">重試</button>' : "") + "</div>";
  }

  function demoHints() {
    var stages = getVal("content", fieldOf("content", "stages"));
    var age = getVal("content", fieldOf("content", "age"));
    var full = contentMode() === "full";
    var inter = getVal("interaction", fieldOf("interaction", "items"));
    var goals = getVal("content", fieldOf("content", "goals")).map(function (x) { return (x || "").trim(); }).filter(Boolean);
    var gp = getVal("gameplay", fieldOf("gameplay", "gameplay"));
    var shortGoal = full ? goals.filter(function (g) { return g.length < 8; })[0] || "" : "";
    var t = function (sid, fid) { return fieldValueText(sid, fieldOf(sid, fid)); };
    var who = full ? (t("content", "stages") || "") : (t("content", "age") || "");
    var subj = full ? t("content", "subject") : t("content", "theme");
    var dim = getVal("dimension", fieldOf("dimension", "value"));
    var oneLine = [who.replace(/、.*$/, "").replace(/（.*?）/g, ""), subj, t("purpose", "purposes").split("、")[0] + "用的",
      dim === "dim-2d" ? "2D" : dim === "dim-3d" ? "3D" : "",
      gp.primary && gp.primary !== DESIGNER_ID ? optName(fieldOf("gameplay", "gameplay"), gp.primary) : "", "遊戲"]
      .filter(Boolean).join(" ").replace(/交給設計師決定/g, "").replace(/\s+/g, " ").trim();
    var where = t("context", "where");
    if (where && where !== "交給設計師決定") oneLine += "，" + where.split("、")[0];
    return {
      network: getVal("context", fieldOf("context", "network")),
      connection: getVal("context", fieldOf("context", "connection")),
      youngLearners: (full && stages.indexOf("stage-1") >= 0) || (!full && age === "lower-elementary"),
      typing: inter.indexOf("typing") >= 0,
      source: full ? getVal("content", fieldOf("content", "source")) : "",
      fileCount: state.files.length,
      shortGoal: shortGoal,
      gameplay: gp.primary,
      oneLine: "（示範）" + oneLine
    };
  }

  function runReview() {
    session.reviewBusy = true;
    session.reviewError = null;
    rerender();
    var text = summaryText();
    API.review(session.code, text, demoHints()).then(function (res) {
      session.reviewBusy = false;
      if (res.ok) {
        var qs = (res.questions || []).map(function (q, i) {
          return { id: q.id || "q" + (i + 1), kind: q.kind || "unclear", stepId: q.stepId || "", question: q.question || "" };
        });
        state.summary.review = { oneLine: res.oneLine || "", questions: qs, basis: text };
        state.summary.qa = {};
        if (typeof res.aiRemaining === "number") session.aiRemaining = res.aiRemaining;
        saveNow();
      } else {
        session.reviewError = res;
        if (typeof res.aiRemaining === "number") session.aiRemaining = res.aiRemaining;
      }
      rerender();
      var sec = $("#sec-2");
      if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  /* ================= 送出 ================= */

  function buildPayload() {
    var b = ans("basic");
    var rows = rowsData().map(function (r) {
      return { section: r.section, value: r.value, beers: r.beers, confirmed: state.summary.checks[r.key] === r.value };
    });
    var details = [];
    var contentStep = stepById("content");
    var items = visibleFields(contentStep).filter(function (f) { return f.type !== "files"; }).map(function (f) {
      return { label: f.label, value: fieldValueText("content", f) || "（未填）" };
    });
    items.unshift({ label: "內容版本", value: contentMode() === "full" ? "完整版（教學用）" : "精簡版（活動、獎勵、純娛樂）" });
    items.push({ label: "上傳檔案", value: state.files.length ? state.files.map(function (x) { return x.name; }).join("、") : "（沒有上傳）" });
    details.push({ section: "內容", items: items });
    details.push({ section: "使用情境與連線", items: stepById("context").fields.map(function (f) {
      return { label: f.label, value: fieldValueText("context", f) || "（未填）" };
    }) });
    var gp = getVal("gameplay", fieldOf("gameplay", "gameplay"));
    var gpF = fieldOf("gameplay", "gameplay");
    details.push({ section: "遊戲玩法", items: [
      { label: "主要玩法", value: gp.primary ? optName(gpF, gp.primary) : "（未選）" },
      { label: "備選玩法", value: gp.backup ? optName(gpF, gp.backup) : "（沒有）" }
    ] });
    var rv = state.summary.review || { oneLine: "", questions: [] };
    var reviewQA = rv.questions.map(function (q) {
      var a = state.summary.qa[q.id] || {};
      var answer = (a.answer || "").trim();
      if (!answer && a.edited) answer = "已回去修改相關選項";
      return { kind: q.kind, question: q.question, answer: a.deferred ? "" : answer, deferred: !!a.deferred };
    });
    var chatLog = [];
    STEPS.forEach(function (s) {
      var msgs = state.chats[s.id] || [];
      for (var i = 0; i < msgs.length; i++) {
        if (msgs[i].role === "user") {
          var ansMsg = msgs[i + 1] && msgs[i + 1].role === "assistant" ? msgs[i + 1].content : "";
          chatLog.push({ stepTitle: s.title, question: msgs[i].content, answer: ansMsg });
        }
      }
    });
    return {
      code: session.code,
      draftId: state.draftId,
      contact: {
        name: (b.name || "").trim(), school: (b.school || "").trim(), email: (b.email || "").trim(), line: (b.line || "").trim(),
        dueDate: b.dueDateFlexible ? "沒有特定日期，跟設計師討論" : (b.dueDate || "")
      },
      oneLine: rv.oneLine || "",
      rows: rows,
      details: details,
      beerTotal: beerTotal(),
      files: state.files.map(function (x) { return { id: x.id, name: x.name, url: x.url }; }),
      reviewQA: reviewQA,
      chatLog: chatLog,
      notes: state.summary.notes || ""
    };
  }

  var SUBMIT_STEPS = ["上傳檔案", "產生需求表", "寄信"];

  function showSubmitOverlay(statuses, message, actions) {
    var ov = $("#submitOverlay");
    var labels = API.isDemo ? ["上傳檔案", "整理需求表（示範模式不產生 PDF）", "寄信（示範模式不寄出）"] : SUBMIT_STEPS;
    var icon = { todo: "○", doing: '<span class="spinner sm" aria-hidden="true"></span>', done: "✓", error: "⚠️" };
    var txt = { todo: "等待中", doing: "進行中", done: "完成", error: "失敗" };
    ov.innerHTML = '<div class="overlay-card" role="dialog" aria-modal="true" aria-labelledby="ovTitle">' +
      '<h2 id="ovTitle">正在送出需求表</h2><ol class="ov-steps">' +
      labels.map(function (l, i) {
        return '<li class="' + statuses[i] + '"><span class="ov-icon">' + icon[statuses[i]] + "</span>" + esc(l) + '<span class="visually-hidden">：' + txt[statuses[i]] + "</span></li>";
      }).join("") + "</ol>" +
      '<div role="status" aria-live="polite">' + (message ? '<p class="ov-msg">' + esc(message) + "</p>" : "") + "</div>" +
      (actions || "") + "</div>";
    ov.hidden = false;
    var btn = $("button", ov);
    if (btn) btn.focus();
  }

  function hideOverlay() { $("#submitOverlay").hidden = true; session.submitting = false; }

  function doSubmit() {
    if (session.submitting) return;
    session.submitting = true;
    var st = ["doing", "todo", "todo"];
    showSubmitOverlay(st, "");
    waitUploads().then(function () {
      var failed = session.pending.filter(function (p) { return p.status === "error"; });
      if (failed.length) {
        showSubmitOverlay(["error", "todo", "todo"], "有 " + failed.length + " 個檔案上傳失敗。請回到「內容」步驟按「重試」或把它移除，再回來送出。",
          '<div class="ov-actions"><button type="button" class="btn btn-ghost" data-action="ov-close">關閉</button>' +
          '<button type="button" class="btn btn-primary" data-action="ov-goto-content">去內容步驟</button></div>');
        return;
      }
      showSubmitOverlay(["done", "doing", "todo"], state.files.length ? "檔案都已上傳完成。" : "沒有需要上傳的檔案。");
      var payload = buildPayload();
      API.submit(payload).then(function (res) {
        if (!res.ok) {
          if (typeof res.submitRemaining === "number") session.submitRemaining = res.submitRemaining;
          showSubmitOverlay(["done", "error", "todo"], res.error,
            '<div class="ov-actions"><button type="button" class="btn btn-ghost" data-action="ov-close">關閉</button>' +
            (res.network ? '<button type="button" class="btn btn-primary" data-action="ov-retry">重試</button>' : "") + "</div>");
          return;
        }
        showSubmitOverlay(["done", "done", "doing"], "");
        setTimeout(function () {
          showSubmitOverlay(["done", "done", "done"], "完成！");
          state.submitted = {
            requestId: res.requestId || "", pdfName: res.pdfName || "", at: new Date().toISOString(),
            demo: !!(res.demo || API.isDemo), email: payload.contact.email
          };
          if (typeof res.submitRemaining === "number") session.submitRemaining = res.submitRemaining;
          session.pdfBase64 = res.pdfBase64 || "";
          try { if (session.pdfBase64) sessionStorage.setItem(stateKey() + ".pdf", session.pdfBase64); } catch (e) { /* 太大就算了 */ }
          state.step = "done";
          saveNow();
          setTimeout(function () {
            hideOverlay();
            render();
            window.scrollTo(0, 0);
            var h = $("#stepTitle");
            if (h) h.focus({ preventScroll: true });
          }, 500);
        }, 700);
      });
    });
  }

  /* ================= 完成頁與列印 ================= */

  function doneHtml() {
    var s = state.submitted || {};
    var c = session.client || {};
    var hasPdf = !!session.pdfBase64;
    var html = '<section class="done-page" aria-labelledby="stepTitle">' +
      '<div class="done-icon" aria-hidden="true">🎉</div>' +
      '<h1 id="stepTitle" tabindex="-1">需求表已送出</h1>' +
      '<p class="done-lead">謝謝' + esc(c.name || "你") + "！設計師會依這份需求表跟你聯絡。</p>" +
      (s.requestId ? '<p class="req-id">需求單編號：<strong>' + esc(s.requestId) + "</strong></p>" : "") +
      '<div class="done-actions">';
    if (hasPdf) {
      html += '<button type="button" class="btn btn-primary btn-lg" data-action="pdf-download">⬇ 下載需求表 PDF</button>';
    }
    html += '<button type="button" class="btn ' + (hasPdf ? "btn-soft" : "btn-primary btn-lg") + '" data-action="print">🖨 列印／另存 PDF</button></div>';
    if (s.demo) {
      html += '<p class="note-box">這是示範模式：不會真的產生 PDF，也不會寄信。按「列印／另存 PDF」，在列印視窗把印表機選成「另存為 PDF」，就能存下統整表。</p>';
    } else {
      html += '<p class="note-box">📧 同一份需求表也寄到你的信箱了' + (s.email ? "（" + esc(s.email) + "）" : "") + "。如果沒收到，請看看垃圾郵件匣。" +
        (hasPdf ? "" : "（重新整理頁面後無法再下載 PDF，可以用信裡的附件，或按上面的按鈕列印統整表。）") + "</p>";
    }
    html += '<div class="done-summary"><h2>你的需求摘要</h2>' + printTableHtml() + "</div>" +
      '<p class="muted center">想再填一份新的？可以按右上角的「清除重填」。</p></section>';
    return html;
  }

  function printTableHtml() {
    var rows = rowsData();
    return '<div class="table-wrap"><table class="sum-table compact"><thead><tr><th scope="col">項目</th><th scope="col">選擇</th><th scope="col">🍺</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return "<tr><th scope=\"row\">" + esc(r.section) + "</th><td>" + esc(r.value) + "</td><td class=\"td-beer\">" + (r.beers ? r.beers + " 瓶" : "—") + "</td></tr>";
      }).join("") +
      '</tbody><tfoot><tr><th scope="row">合計</th><td colspan="2"><strong>約 ' + beerRangeText() + " 瓶</strong>（" + esc(O.beerNote) + "）</td></tr></tfoot></table></div>";
  }

  function renderPrintSheet() {
    var p = buildPayload();
    var s = state.submitted || {};
    var sheet = '<h1>遊戲需求表</h1>' +
      '<p class="ps-meta">' + esc(p.contact.name) + "・" + esc(p.contact.school) + "　送出日期：" + esc((s.at || new Date().toISOString()).slice(0, 10)) +
      (s.requestId ? "　編號：" + esc(s.requestId) : "") + "</p>" +
      '<p class="ps-meta">聯絡方式：' + esc([p.contact.email, p.contact.line ? "LINE " + p.contact.line : ""].filter(Boolean).join("／")) +
      "　希望完成日期：" + esc(p.contact.dueDate) + "</p>" +
      (p.oneLine ? '<p class="ps-oneline">' + esc(p.oneLine) + "</p>" : "") +
      "<h2>統整表</h2><table><thead><tr><th>項目</th><th>你的選擇</th><th>🍺</th><th>確認</th></tr></thead><tbody>" +
      p.rows.map(function (r) {
        return "<tr><td>" + esc(r.section) + "</td><td>" + esc(r.value) + "</td><td>" + (r.beers ? r.beers + " 瓶" : "—") + "</td><td>" + (r.confirmed ? "業主已確認" : "") + "</td></tr>";
      }).join("") +
      "<tr><td><strong>合計</strong></td><td colspan=\"3\"><strong>約 " + beerRangeText(p.beerTotal) + " 瓶</strong>（" + esc(O.beerNote) + "）</td></tr></tbody></table>" +
      p.details.map(function (d) {
        return "<h2>" + esc(d.section) + "</h2><dl>" + d.items.map(function (it) { return "<dt>" + esc(it.label) + "</dt><dd>" + esc(it.value) + "</dd>"; }).join("") + "</dl>";
      }).join("") +
      (p.reviewQA.length ? "<h2>AI 追問紀錄</h2><ol>" + p.reviewQA.map(function (q) {
        return "<li><p>" + esc(q.question) + "</p><p>→ " + (q.deferred ? "交給設計師決定" : esc(q.answer)) + "</p></li>";
      }).join("") + "</ol>" : "") +
      (p.chatLog.length ? "<h2>「問 AI」紀錄</h2><ol>" + p.chatLog.map(function (c) {
        return "<li><p>（" + esc(c.stepTitle) + "）" + esc(c.question) + "</p></li>";
      }).join("") + "</ol>" : "") +
      "<h2>補充說明</h2><p>" + (p.notes ? nl2br(p.notes) : "（無）") + "</p>";
    $("#printSheet").innerHTML = sheet;
  }

  function downloadPdf() {
    try {
      var bin = atob(session.pdfBase64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var blob = new Blob([bytes], { type: "application/pdf" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = (state.submitted && (state.submitted.pdfName || state.submitted.requestId + ".pdf")) || "遊戲需求表.pdf";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1000);
    } catch (e) {
      window.print();
    }
  }

  /* ================= AI 面板 ================= */

  function openPanel(opts) {
    session.panelOpen = true;
    document.body.classList.add("panel-open");
    $("#aiPanel").hidden = false;
    $("#aiFab").setAttribute("aria-expanded", "true");
    renderPanel();
    var ta = $("#aiInput");
    if (ta && !(opts && opts.noFocus)) ta.focus();
  }

  function closePanel(opts) {
    session.panelOpen = false;
    document.body.classList.remove("panel-open");
    $("#aiPanel").hidden = true;
    $("#aiFab").setAttribute("aria-expanded", "false");
    if (!(opts && opts.noFocus)) $("#aiFab").focus();
  }

  function currentChatStep() {
    var s = stepById(state.step);
    return s || stepById("welcome");
  }

  function renderPanel() {
    var step = currentChatStep();
    var msgs = state.chats[step.id] || [];
    $("#aiStepName").textContent = "目前在：" + step.title;
    var rem = session.aiRemaining;
    $("#aiRemaining").textContent = rem == null ? "" : rem > 0 ? "還可以問 " + rem + " 次" : "提問次數已用完";
    var body = "";
    body += '<p class="ai-notice">💡 AI 只會給建議，<strong>不會幫你改選項</strong>，要選什麼還是由你決定。' + (API.isDemo ? "（示範模式：回答是固定的示範內容）" : "") + "</p>";
    if (!msgs.length) {
      var ex = step.aiExamples || ["這一步要怎麼選比較好？", "看不懂可以交給設計師嗎？"];
      body += '<p class="ai-ex-title">可以這樣問（點一下就送出）：</p><div class="ai-examples">' +
        ex.map(function (q) { return '<button type="button" class="chip" data-action="ai-example" data-q="' + esc(q) + '">' + esc(q) + "</button>"; }).join("") + "</div>";
    }
    body += '<div class="ai-msgs">';
    msgs.forEach(function (m) {
      body += '<div class="msg msg-' + m.role + '"><span class="visually-hidden">' + (m.role === "user" ? "你說：" : "AI 回答：") + "</span>" + nl2br(m.content) + "</div>";
    });
    if (session.chatBusy) body += '<div class="msg msg-assistant typing" role="status"><span class="spinner sm" aria-hidden="true"></span> AI 正在想…</div>';
    body += "</div>";
    if (session.chatError) body += errorBox(session.chatError, "ai-retry");
    var log = $("#aiLog");
    log.innerHTML = body;
    log.scrollTop = log.scrollHeight;
    var disabled = session.chatBusy || rem === 0;
    $("#aiSend").disabled = disabled;
    $("#aiInput").disabled = rem === 0;
  }

  function askAI(text) {
    text = (text || "").trim();
    if (!text || session.chatBusy) return;
    var step = currentChatStep();
    var list = state.chats[step.id] = state.chats[step.id] || [];
    list.push({ role: "user", content: text });
    session.chatBusy = true;
    session.chatError = null;
    session.lastAsk = text;
    $("#aiInput").value = "";
    saveNow();
    renderPanel();
    var ctx = { stepId: step.id, stepTitle: step.title, stepOptions: stepOptionsText(step), selections: summaryText() };
    API.ask(session.code, ctx, list.slice(-10)).then(function (res) {
      session.chatBusy = false;
      if (res.ok) {
        list.push({ role: "assistant", content: plainReply(res.reply || "") });
        if (typeof res.aiRemaining === "number") session.aiRemaining = res.aiRemaining;
        saveNow();
      } else {
        list.pop(); // 失敗就把問題拿回輸入框，保持一問一答的順序
        $("#aiInput").value = text;
        session.chatError = res;
        if (typeof res.aiRemaining === "number") session.aiRemaining = res.aiRemaining;
        if (res.errorCode === "AI_LIMIT") session.aiRemaining = 0;
        saveNow();
      }
      renderPanel();
      if (state.step === "summary") rerender();
    });
  }

  /* AI 回答常帶 Markdown 符號；轉成純文字，畫面和 PDF 都乾淨 */
  function plainReply(s) {
    return String(s)
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/__(.+?)__/g, "$1")
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/^\s*[-*•]\s+/gm, "・")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  /* ================= 事件 ================= */

  function onClick(e) {
    var el = e.target.closest("[data-action]");
    if (!el || el.disabled) return;
    var act = el.getAttribute("data-action");
    var stepId = el.getAttribute("data-step");
    var fid = el.getAttribute("data-field");
    switch (act) {
      case "pick": pick(stepId, fid, el.getAttribute("data-opt")); break;
      case "backup": toggleBackup(el.getAttribute("data-opt")); break;
      case "next": next(); break;
      case "prev": prev(); break;
      case "goto": goTo(stepId); break;
      case "goto-start": goTo(stepId); break;
      case "back-summary": tryLeave("summary"); break;
      case "goal-add":
        var gf = fieldOf(stepId, fid);
        var g = getVal(stepId, gf).slice();
        if (g.length < (gf.max || 3)) { g.push(""); setVal(stepId, fid, g); save(); render(); var last = $("#in-" + stepId + "-" + fid + "-" + (g.length - 1)); if (last) last.focus(); }
        break;
      case "goal-remove":
        var g2 = getVal(stepId, fieldOf(stepId, fid)).slice();
        g2.splice(Number(el.getAttribute("data-index")), 1);
        setVal(stepId, fid, g2.length ? g2 : [""]);
        save(); render();
        var f0 = $("#in-" + stepId + "-" + fid + "-0"); if (f0) f0.focus();
        break;
      case "choose-file":
        var inp = document.getElementById(el.getAttribute("data-target"));
        if (inp) inp.click();
        break;
      case "file-remove":
        state.files.splice(Number(el.getAttribute("data-index")), 1);
        session.uploadNotice = [];
        saveNow(); renderFileLists();
        break;
      case "pending-remove":
      case "file-retry":
        var tmp = el.getAttribute("data-tmp");
        var item = session.pending.filter(function (p) { return p.tmp === tmp; })[0];
        if (item) {
          if (act === "pending-remove") { item.removed = true; session.pending.splice(session.pending.indexOf(item), 1); }
          else { item.status = "waiting"; item.error = ""; processQueue(); }
        }
        renderFileLists();
        break;
      case "edit-step":
        goTo(stepId, { returnToSummary: true });
        break;
      case "open-review":
        state.summary.reviewOpened = true; saveNow(); rerender();
        var s2 = $("#sec-2"); if (s2) s2.scrollIntoView({ behavior: "smooth", block: "start" });
        break;
      case "review-run":
      case "review-retry":
        runReview(); break;
      case "qa-edit":
        var q = el.getAttribute("data-q");
        state.summary.qa[q] = Object.assign({}, state.summary.qa[q] || {}, { edited: true, deferred: false });
        saveNow();
        goTo(stepId, { returnToSummary: true });
        break;
      case "qa-defer":
      case "qa-undefer":
        var q2 = el.getAttribute("data-q");
        state.summary.qa[q2] = Object.assign({}, state.summary.qa[q2] || {}, { deferred: act === "qa-defer" });
        saveNow(); rerender();
        break;
      case "submit": doSubmit(); break;
      case "ov-close": hideOverlay(); break;
      case "ov-retry": hideOverlay(); doSubmit(); break;
      case "ov-goto-content": hideOverlay(); goTo("content", { returnToSummary: true }); break;
      case "pdf-download": downloadPdf(); break;
      case "print": renderPrintSheet(); window.print(); break;
      case "ai-example": askAI(el.getAttribute("data-q")); break;
      case "ai-retry": askAI($("#aiInput").value || session.lastAsk); break;
      case "reload": location.reload(); break;
    }
  }

  function onInputEvent(e) {
    var el = e.target;
    var act = el.getAttribute && el.getAttribute("data-action");
    if (act === "input" || act === "goal") onInput(el);
    else if (act === "notes") { state.summary.notes = el.value; save(); }
    else if (act === "qa-answer") {
      var q = el.getAttribute("data-q");
      var before = questionHandled({ id: q });
      state.summary.qa[q] = Object.assign({}, state.summary.qa[q] || {}, { answer: el.value });
      save();
      if (before !== questionHandled({ id: q })) rerender();
    }
  }

  function onChange(e) {
    var el = e.target;
    var act = el.getAttribute && el.getAttribute("data-action");
    if (act === "flex") {
      var sid = el.getAttribute("data-step"), fid = el.getAttribute("data-field");
      ans(sid)[fid + "Flexible"] = el.checked;
      clearErr(sid, fid);
      save(); rerender();
    } else if (act === "row-check") {
      var key = el.getAttribute("data-key");
      var row = rowsData().filter(function (r) { return r.key === key; })[0];
      if (el.checked && row) state.summary.checks[key] = row.value;
      else delete state.summary.checks[key];
      saveNow(); rerender();
    } else if (el.hasAttribute && el.hasAttribute("data-file-input")) {
      if (el.files && el.files.length) addFiles(el.files);
      el.value = "";
    }
  }

  function bindDrop() {
    var view = $("#view");
    ["dragenter", "dragover"].forEach(function (t) {
      view.addEventListener(t, function (e) {
        var dz = e.target.closest && e.target.closest("[data-dropzone]");
        if (!dz) return;
        e.preventDefault();
        dz.classList.add("drag");
      });
    });
    ["dragleave", "drop"].forEach(function (t) {
      view.addEventListener(t, function (e) {
        var dz = e.target.closest && e.target.closest("[data-dropzone]");
        if (!dz) return;
        e.preventDefault();
        if (t === "dragleave" && dz.contains(e.relatedTarget)) return;
        dz.classList.remove("drag");
        if (t === "drop" && e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
      });
    });
    // 檔案拖到拖放區外面時，避免瀏覽器直接打開檔案
    window.addEventListener("dragover", function (e) { e.preventDefault(); });
    window.addEventListener("drop", function (e) { e.preventDefault(); });
  }

  function bindGlobal() {
    document.addEventListener("click", onClick);
    document.addEventListener("input", onInputEvent);
    document.addEventListener("change", onChange);
    bindDrop();

    $("#aiFab").addEventListener("click", function () { session.panelOpen ? closePanel() : openPanel(); });
    $("#aiClose").addEventListener("click", closePanel);
    $("#aiForm").addEventListener("submit", function (e) { e.preventDefault(); askAI($("#aiInput").value); });
    $("#aiInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        askAI($("#aiInput").value);
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && session.panelOpen) closePanel();
    });

    $("#tourBtn").addEventListener("click", function () {
      if (!window.AppTour) return;
      if (session.panelOpen) closePanel({ noFocus: true });
      window.AppTour.start(state.step === "summary" ? "summary" : "main");
    });

    var dlg = $("#resetDialog");
    $("#resetBtn").addEventListener("click", function () {
      if (dlg.showModal) dlg.showModal(); else if (doReset()) return;
    });
    $("#resetCancel").addEventListener("click", function () { dlg.close(); });
    $("#resetConfirm").addEventListener("click", function () { dlg.close(); doReset(); });
  }

  /* 用後端給的稱呼與學校預填基本資料（老師仍可修改） */
  function prefillBasic() {
    var b = ans("basic");
    var cl = session.client || {};
    if (!b.name && cl.name) b.name = cl.name;
    if (!b.school && cl.school) b.school = cl.school;
  }

  function doReset() {
    try {
      localStorage.removeItem(stateKey());
      sessionStorage.removeItem(stateKey() + ".pdf");
    } catch (e) { /* 略過 */ }
    if (window.AppTour) window.AppTour.reset();
    session.pending = [];
    session.errors = {};
    session.uploadNotice = [];
    session.pdfBase64 = "";
    session.reviewError = null;
    session.chatError = null;
    state = freshState();
    prefillBasic();
    saveNow();
    render();
    window.scrollTo(0, 0);
    return true;
  }

  /* ================= 啟動 ================= */

  function showMessagePage(title, body, retry) {
    $("#progress").hidden = true;
    $("#bottomNav").hidden = true;
    $("#aiFab").hidden = true;
    $("#demoBadge").hidden = !API.isDemo;
    $("#view").innerHTML = '<section class="message-page" aria-labelledby="stepTitle"><div class="done-icon" aria-hidden="true">🔑</div>' +
      '<h1 id="stepTitle" tabindex="-1">' + esc(title) + "</h1>" + body +
      (retry ? '<button type="button" class="btn btn-primary" data-action="reload">重試</button>' : "") + "</section>";
  }

  function boot() {
    document.addEventListener("click", function (e) {
      var el = e.target.closest && e.target.closest('[data-action="reload"]');
      if (el && !state) location.reload();
    });

    var params = new URLSearchParams(location.search);
    var k = (params.get("k") || "").trim();
    try {
      if (k) localStorage.setItem(CODE_KEY, k);
      else k = localStorage.getItem(CODE_KEY) || "";
    } catch (e) { /* 無法使用 localStorage */ }
    if (API.isDemo && !k) k = "demo";
    session.code = k;

    if (!k) {
      showMessagePage("請使用設計師給你的專屬連結",
        "<p>這個網站需要一組專屬連結才能使用。請打開設計師傳給你的網址（網址最後面會有 <code>?k=</code> 加上一串英文數字）。</p>" +
        "<p>如果找不到連結，直接聯絡設計師就可以了。</p>");
      return;
    }

    $("#demoBadge").hidden = !API.isDemo;
    $("#view").innerHTML = '<div class="loading-box page-loading" role="status"><span class="spinner" aria-hidden="true"></span>正在載入，請稍候…</div>';
    API.client(k).then(function (res) {
      if (!res.ok) {
        if (res.errorCode === "INVALID_CODE" || res.errorCode === "DISABLED") {
          showMessagePage("請使用設計師給你的專屬連結",
            "<p>" + esc(res.error) + "</p><p>請確認你打開的是設計師傳給你的網址，或直接聯絡設計師。</p>");
        } else {
          showMessagePage("暫時連不上", "<p>" + esc(res.error) + "</p>", true);
        }
        return;
      }
      session.client = res.client || {};
      session.aiRemaining = typeof res.aiRemaining === "number" ? res.aiRemaining : null;
      session.submitRemaining = typeof res.submitRemaining === "number" ? res.submitRemaining : null;
      loadState();
      prefillBasic();
      if (window.AppTour) {
        // 導覽只讀畫面、開關 AI 面板，不會改選項或呼叫後端
        window.AppTour.init({
          code: function () { return session.code; },
          step: function () { return state.step; },
          panelOpen: function () { return session.panelOpen; },
          openPanel: function () { openPanel({ noFocus: true }); },
          closePanel: function () { closePanel({ noFocus: true }); }
        });
      }
      bindGlobal();
      render();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

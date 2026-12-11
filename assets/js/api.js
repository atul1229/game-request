/*
 * 呼叫後端（Google Apps Script）
 * 介面依《開發規格.md》：一律 POST text/plain，回應 { ok: true, ... } 或 { ok: false, error, errorCode }。
 * API_URL 為空字串時進入「示範模式」：不連網，回傳假資料。
 *
 * 網路錯誤（連不上、逾時、回應不是 JSON）時回傳 { ok: false, network: true, error }，畫面會提供「重試」按鈕。
 */
(function () {
  "use strict";

  var cfg = window.APP_CONFIG || {};
  var API_URL = (cfg.API_URL || "").trim();
  var DEMO = API_URL === "";
  var TIMEOUT_MS = 90000;

  function post(req) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;
    return fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(req),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (res) { return res.text(); })
      .then(function (text) {
        var data;
        try { data = JSON.parse(text); } catch (e) {
          return { ok: false, network: true, error: "伺服器的回應看不懂，請稍後再試一次。" };
        }
        if (!data || typeof data !== "object") {
          return { ok: false, network: true, error: "伺服器的回應看不懂，請稍後再試一次。" };
        }
        if (data.ok === false && !data.error) data.error = "發生了一點問題，請稍後再試一次。";
        return data;
      })
      .catch(function () {
        return { ok: false, network: true, error: "連不上伺服器，可能是網路不穩。請確認網路後按「重試」。" };
      })
      .then(function (r) { if (timer) clearTimeout(timer); return r; });
  }

  /* ---------------- 示範模式 ---------------- */

  var demo = {
    aiRemaining: 20,
    submitRemaining: 3,
    fileSeq: 0
  };

  function later(value, ms) {
    return new Promise(function (resolve) {
      setTimeout(function () { resolve(value); }, ms || 700);
    });
  }

  function demoClient() {
    return later({
      ok: true,
      client: {
        name: "示範老師",
        school: "示範國小",
        greeting: "歡迎！這是示範版本，你可以放心點點看，所有內容都不會真的送出。"
      },
      aiRemaining: demo.aiRemaining,
      submitRemaining: demo.submitRemaining
    }, 400);
  }

  function demoAsk(context, messages) {
    if (demo.aiRemaining <= 0) {
      return later({ ok: false, errorCode: "AI_LIMIT", error: "這份需求單的 AI 提問次數已經用完了，可以直接交給設計師決定。" });
    }
    demo.aiRemaining -= 1;
    var last = messages && messages.length ? messages[messages.length - 1].content : "";
    var reply =
      "（這是示範模式的固定回答，正式版會由 AI 依你的問題回答。）\n\n" +
      "你問的是：「" + last + "」。\n" +
      "正式版的 AI 會知道你現在在「" + (context && context.stepTitle ? context.stepTitle : "這一步") +
      "」、已經選了哪些東西，用白話幫你分析每個選項適不適合。AI 只會給建議，不會幫你勾選，最後還是由你決定；" +
      "真的拿不定主意，也可以選「交給設計師決定」。";
    return later({ ok: true, reply: reply, aiRemaining: demo.aiRemaining }, 900);
  }

  /* hints 只在示範模式使用（不會送到後端），由 app.js 依實際選擇提供 */
  function demoReview(summary, hints) {
    if (demo.aiRemaining <= 0) {
      return later({ ok: false, errorCode: "AI_LIMIT", error: "這份需求單的 AI 提問次數已經用完了。" });
    }
    demo.aiRemaining -= 1;
    hints = hints || {};
    var qs = [];
    if (hints.network === "unstable" && hints.connection === "realtime-multiplayer") {
      qs.push({ kind: "conflict", stepId: "context",
        question: "你提到學校網路「不一定，最好能離線」，但連線方式選了「即時多人連線」。即時連線在網路不穩時容易斷線，要不要改成「不需要連線」或「成績上傳到雲端」？還是學校其實有穩定的網路可以用？" });
    }
    if (hints.youngLearners && hints.typing) {
      qs.push({ kind: "conflict", stepId: "interaction",
        question: "玩家包含國小低年級，但互動方式選了「打字輸入」。低年級多半還不太會打字，要不要改成「點選」或「拖曳」？" });
    }
    if (hints.source === "teacher-provides" && !hints.fileCount) {
      qs.push({ kind: "missing", stepId: "content",
        question: "題目來源選了「我提供題目」，但還沒有上傳題目檔案。你打算之後再提供，還是要現在回去上傳？" });
    }
    if (hints.shortGoal) {
      qs.push({ kind: "unclear", stepId: "content",
        question: "學習目標「" + hints.shortGoal + "」有點簡短。學生玩完之後，具體要能做到什麼？例如「能比較兩個分數的大小」。" });
    }
    if (hints.gameplay === "ai-character-chat") {
      qs.push({ kind: "missing", stepId: "gameplay",
        question: "「AI 角色對話」需要另外付費的 AI 服務和後端。你有這部分的預算嗎？還是要考慮其他玩法？" });
    }
    return later({
      ok: true,
      oneLine: hints.oneLine || "一款依你的選擇量身打造的小遊戲",
      questions: qs.slice(0, 5),
      aiRemaining: demo.aiRemaining
    }, 1400);
  }

  function demoUpload(file) {
    demo.fileSeq += 1;
    var size = Math.floor((file.base64 || "").length * 3 / 4);
    return later({
      ok: true,
      file: { id: "demo-file-" + demo.fileSeq, name: file.name, url: "#demo-file-" + demo.fileSeq, size: size }
    }, 600 + Math.random() * 600);
  }

  function demoSubmit() {
    if (demo.submitRemaining <= 0) {
      return later({ ok: false, errorCode: "SUBMIT_LIMIT", error: "這份需求單的送出次數已經用完了，請直接聯絡設計師。" });
    }
    demo.submitRemaining -= 1;
    var d = new Date();
    var ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    return later({
      ok: true,
      demo: true,
      requestId: "DEMO-" + ymd + "-001",
      pdfBase64: "",
      pdfName: "",
      submitRemaining: demo.submitRemaining
    }, 1500);
  }

  /* ---------------- 對外介面 ---------------- */

  window.API = {
    isDemo: DEMO,

    client: function (code) {
      return DEMO ? demoClient() : post({ action: "client", code: code });
    },

    ask: function (code, context, messages) {
      var msgs = (messages || []).slice(-10);
      return DEMO ? demoAsk(context, msgs) : post({ action: "ask", code: code, context: context, messages: msgs });
    },

    review: function (code, summary, demoHints) {
      return DEMO ? demoReview(summary, demoHints) : post({ action: "review", code: code, summary: summary });
    },

    upload: function (code, draftId, file) {
      return DEMO ? demoUpload(file) : post({ action: "upload", code: code, draftId: draftId, file: file });
    },

    submit: function (payload) {
      if (DEMO) return demoSubmit(payload);
      var req = { action: "submit" };
      Object.keys(payload).forEach(function (k) { req[k] = payload[k]; });
      return post(req);
    }
  };
})();

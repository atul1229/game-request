/*
 * 網站設定
 *
 * API_URL：Google Apps Script 部署後的「網頁應用程式網址」。
 *   1. 在 Apps Script 編輯器按「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *      （執行身分：我；誰可以存取：任何人）。
 *   2. 複製畫面上的網址（長得像 https://script.google.com/macros/s/xxxxxxxx/exec），貼在下面的引號裡。
 *   3. 留空字串 "" 時，網站會進入「示範模式」：不需要邀請碼、不會真的呼叫 AI 或寄信，
 *      所有回應都是假資料，方便先看畫面、走流程。
 *
 * SHOW_IMAGES：範例圖（assets/img/options/<選項 id>.webp）都放好之後改成 true。
 *   false 時一律顯示柔和漸層＋表情符號的替代圖（避免找不到圖片時瀏覽器出現錯誤訊息）。
 *   true 時會載入圖片；個別圖片缺漏仍會自動改用替代圖。
 */
window.APP_CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbwe6dKTSbFtTV9pYyNeHFcB1TDG14reycs-wOKxy99Sz-2baM3w45id-CNVoM2lB8Y5/exec",
  SHOW_IMAGES: false
};

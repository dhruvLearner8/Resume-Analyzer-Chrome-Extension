(function () {
  "use strict";

  const MAX_JOB_TEXT_LENGTH = 15000;

  function getVisibleText() {
    var body = document.body;
    if (!body) return "";
    var text = body.innerText || body.textContent || "";
    return text.replace(/\s+/g, " ").trim();
  }

  chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
    if (request.action !== "getJobText") {
      sendResponse({ text: null });
      return;
    }
    var text = getVisibleText();
    console.log("[ATS] getJobText: raw length =", text.length);
    if (text.length > MAX_JOB_TEXT_LENGTH) {
      text = text.slice(0, MAX_JOB_TEXT_LENGTH) + "\n[... truncated]";
    }
    sendResponse({ text: text || null });
  });
})();

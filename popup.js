(function () {
  "use strict";

  const MAX_JOB_TEXT_LENGTH = 15000;

  const elements = {
    resumeInput: null,
    uploadText: null,
    uploadLabel: null,
    uploadFeedback: null,
    statusResume: null,
    statusJob: null,
    scanJobBtn: null,
    analyzeBtn: null,
    progressSection: null,
    progressFill: null,
    progressText: null,
    resultsSection: null,
    scoreValue: null,
    strengthsList: null,
    weaknessesList: null,
    missingKeywordsList: null,
    suggestionsList: null,
    errorSection: null,
    errorText: null
  };

  function updateStatusResume(label) {
    if (elements.statusResume) elements.statusResume.textContent = label;
  }

  function updateStatusJob(label) {
    if (elements.statusJob) elements.statusJob.textContent = label;
  }

  function getEl(id) {
    return document.getElementById(id);
  }

  function setLoading(loading, statusText) {
    elements.scanJobBtn.disabled = loading || !elements.resumeInput.files.length;
    elements.analyzeBtn.disabled = loading;
    if (loading) {
      elements.progressSection.hidden = false;
      elements.progressText.textContent = statusText || "Processing...";
      elements.progressFill.style.width = "50%";
      elements.resultsSection.hidden = true;
      elements.errorSection.hidden = true;
    } else {
      elements.progressSection.hidden = true;
      elements.progressFill.style.width = "0%";
    }
  }

  function showError(message) {
    elements.errorText.textContent = message;
    elements.errorSection.hidden = false;
    elements.resultsSection.hidden = true;
    setLoading(false);
  }

  function showResults(data) {
    elements.errorSection.hidden = true;
    elements.resultsSection.hidden = false;
    elements.scoreValue.textContent = String(data.score != null ? data.score : "--");
    elements.strengthsList.innerHTML = (data.strengths || []).map(function (s) {
      return "<li>" + escapeHtml(s) + "</li>";
    }).join("");
    elements.weaknessesList.innerHTML = (data.weaknesses || []).map(function (w) {
      return "<li>" + escapeHtml(w) + "</li>";
    }).join("");
    elements.missingKeywordsList.innerHTML = (data.missing_keywords || []).map(function (k) {
      return "<li>" + escapeHtml(k) + "</li>";
    }).join("");
    elements.suggestionsList.innerHTML = (data.suggestions || []).map(function (s) {
      return "<li>" + escapeHtml(s) + "</li>";
    }).join("");
    setLoading(false);
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  function readResumeFile(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      const isPdf = file.name.toLowerCase().endsWith(".pdf");
      reader.onload = function () {
        if (isPdf) {
          const base64 = reader.result.split(",")[1] || reader.result;
          resolve({ type: "pdf", base64: base64, mimeType: "application/pdf" });
        } else {
          resolve({ type: "text", text: reader.result, mimeType: "text/plain" });
        }
      };
      reader.onerror = function () {
        reject(new Error("Failed to read file."));
      };
      if (isPdf) {
        reader.readAsDataURL(file);
      } else {
        reader.readAsText(file);
      }
    });
  }

  function onResumeSelected() {
    var file = elements.resumeInput.files[0];
    if (!file) {
      updateStatusResume("None");
      if (elements.uploadFeedback) {
        elements.uploadFeedback.hidden = true;
        elements.uploadFeedback.textContent = "";
      }
      if (elements.uploadLabel) elements.uploadLabel.classList.remove("uploaded");
      return;
    }
    var name = file.name.toLowerCase();
    if (!name.endsWith(".pdf") && !name.endsWith(".txt")) {
      showError("Please choose a PDF or TXT file.");
      return;
    }
    elements.uploadText.textContent = file.name;
    elements.scanJobBtn.disabled = false;
    elements.errorSection.hidden = true;
    updateStatusResume(file.name + " (loaded)");
    if (elements.uploadFeedback) {
      elements.uploadFeedback.textContent = "Resume loaded: " + file.name;
      elements.uploadFeedback.hidden = false;
    }
    if (elements.uploadLabel) elements.uploadLabel.classList.add("uploaded");
    console.log("[ATS] Resume loaded:", file.name);
  }

  function onScanJob() {
    console.log("[ATS] Scan Job clicked, requesting job text from current tab...");
    setLoading(true, "Scanning job...");
    elements.progressFill.style.width = "40%";
    chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
      const tab = tabs[0];
      if (!tab || !tab.id) {
        console.log("[ATS] Scan Job failed: no active tab");
        showError("No active tab found.");
        return;
      }
      console.log("[ATS] Tab:", tab.id, tab.url);
      if (tab.url && (tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://"))) {
        showError("Cannot scan this page. Open a job posting webpage first.");
        return;
      }
      function useJobText(text) {
        if (!text || !text.trim()) {
          showError("No job text found on this page.");
          setLoading(false);
          return;
        }
        var charCount = text.length;
        chrome.storage.local.set({ jobDescription: text }, function () {
          elements.progressFill.style.width = "100%";
          elements.analyzeBtn.disabled = false;
          updateStatusJob("Captured (" + charCount.toLocaleString() + " characters)");
          setLoading(false);
        });
      }

      chrome.tabs.sendMessage(tab.id, { action: "getJobText" }, function (response) {
        if (chrome.runtime.lastError) {
          console.log("[ATS] Content script not in tab, injecting...", chrome.runtime.lastError.message);
          chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: function () {
              var body = document.body;
              if (!body) return "";
              var text = (body.innerText || body.textContent || "").replace(/\s+/g, " ").trim();
              if (text.length > 15000) text = text.slice(0, 15000) + "\n[... truncated]";
              return text;
            }
          }, function (injectResult) {
            if (chrome.runtime.lastError) {
              console.log("[ATS] Inject failed:", chrome.runtime.lastError.message);
              showError("Could not read page. Try refreshing the job page and click Scan Job again.");
              return;
            }
            var text = injectResult && injectResult[0] && injectResult[0].result != null
              ? injectResult[0].result
              : "";
            console.log("[ATS] Job description captured (injected), length:", text.length);
            useJobText(text);
          });
          return;
        }
        if (!response || !response.text) {
          console.log("[ATS] Scan Job: no text in response");
          showError("No job text found on this page.");
          setLoading(false);
          return;
        }
        console.log("[ATS] Job description captured, length:", response.text.length);
        var text = response.text.length > MAX_JOB_TEXT_LENGTH
          ? response.text.slice(0, MAX_JOB_TEXT_LENGTH) + "\n[... truncated]"
          : response.text;
        useJobText(text);
      });
    });
  }

  function onAnalyze() {
    const file = elements.resumeInput.files[0];
    if (!file) {
      showError("Please select a resume first.");
      return;
    }
    console.log("[ATS] Analyze clicked, reading resume and sending to background...");
    setLoading(true, "Analyzing resume...");
    elements.progressFill.style.width = "30%";
    readResumeFile(file).then(function (resume) {
      elements.progressFill.style.width = "50%";
      chrome.storage.local.get(["jobDescription"], function (stored) {
        const jobDescription = stored.jobDescription || "";
        if (!jobDescription.trim()) {
          showError("No job description. Click \"Scan Job\" on a job posting page first.");
          return;
        }
        chrome.storage.local.set({
          resumeData: resume,
          jobDescription: jobDescription
        }, function () {
          elements.progressFill.style.width = "70%";
          chrome.runtime.sendMessage({ action: "ANALYZE" }, function (response) {
            if (chrome.runtime.lastError) {
              showError("Extension error: " + chrome.runtime.lastError.message);
              return;
            }
            if (response && response.error) {
              showError(response.error);
              return;
            }
            if (response && response.result) {
              console.log("[ATS] Analysis done, score:", response.result.score);
              elements.progressFill.style.width = "100%";
              showResults(response.result);
            } else {
              showError("Unexpected response from analyzer.");
            }
          });
        });
      });
    }).catch(function (err) {
      showError(err.message || "Failed to read resume file.");
    });
  }

  function init() {
    elements.resumeInput = getEl("resume-input");
    elements.uploadText = getEl("upload-text");
    elements.uploadLabel = getEl("upload-label");
    elements.uploadFeedback = getEl("upload-feedback");
    elements.statusResume = getEl("status-resume");
    elements.statusJob = getEl("status-job");
    elements.scanJobBtn = getEl("scan-job-btn");
    elements.analyzeBtn = getEl("analyze-btn");
    elements.progressSection = getEl("progress-section");
    elements.progressFill = getEl("progress-fill");
    elements.progressText = getEl("progress-text");
    elements.resultsSection = getEl("results-section");
    elements.scoreValue = getEl("score-value");
    elements.strengthsList = getEl("strengths-list");
    elements.weaknessesList = getEl("weaknesses-list");
    elements.missingKeywordsList = getEl("missing-keywords-list");
    elements.suggestionsList = getEl("suggestions-list");
    elements.errorSection = getEl("error-section");
    elements.errorText = getEl("error-text");

    elements.resumeInput.addEventListener("change", onResumeSelected);
    elements.scanJobBtn.addEventListener("click", onScanJob);
    elements.analyzeBtn.addEventListener("click", onAnalyze);

    chrome.storage.local.get(["jobDescription"], function (stored) {
      if (stored.jobDescription) {
        elements.analyzeBtn.disabled = false;
        updateStatusJob("Captured (" + stored.jobDescription.length.toLocaleString() + " characters)");
      } else {
        updateStatusJob("None");
      }
    });
    if (!elements.resumeInput.files.length) {
      updateStatusResume("None");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

(function () {
  "use strict";

  const GEMINI_API_KEY = "";
  const GEMINI_URL =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" +
    GEMINI_API_KEY;

  function stripJsonMarkdown(str) {
    if (typeof str !== "string") return str;
    var s = str.trim();
    if (s.startsWith("```json")) {
      s = s.slice(7);
    } else if (s.startsWith("```")) {
      s = s.slice(3);
    }
    if (s.endsWith("```")) {
      s = s.slice(0, -3);
    }
    return s.trim();
  }

  function parseAnalysisResponse(text) {
    var raw = stripJsonMarkdown(text);
    try {
      var data = JSON.parse(raw);
    } catch (e) {
      throw new Error("Invalid JSON from API. Please try again.");
    }
    var score = data.score;
    if (typeof score !== "number" || score < 0 || score > 100) {
      score = 0;
    }
    return {
      score: score,
      strengths: Array.isArray(data.strengths) ? data.strengths : [],
      weaknesses: Array.isArray(data.weaknesses) ? data.weaknesses : [],
      missing_keywords: Array.isArray(data.missing_keywords) ? data.missing_keywords : [],
      suggestions: Array.isArray(data.suggestions) ? data.suggestions : []
    };
  }

  function buildRequestParts(resumeData, jobDescription) {
    var parts = [];
    if (resumeData.type === "pdf" && resumeData.base64) {
      parts.push({
        inline_data: {
          mime_type: resumeData.mimeType || "application/pdf",
          data: resumeData.base64
        }
      });
    }
    var prompt =
      "You are an ATS (Applicant Tracking System) resume expert. " +
      "Analyze the provided resume against the following job description. " +
      (resumeData.type === "text" && resumeData.text
        ? "Resume text:\n\n" + resumeData.text + "\n\n"
        : "The resume is attached as PDF.\n\n") +
      "Job description:\n\n" +
      jobDescription +
      "\n\n" +
      "Respond with ONLY a single JSON object, no other text or markdown. " +
      "Use this exact structure:\n" +
      '{"score": <number 0-100>, "strengths": ["string"], "weaknesses": ["string"], "missing_keywords": ["string"], "suggestions": ["string"]}';
    parts.push({ text: prompt });
    return parts;
  }

  function callGemini(resumeData, jobDescription) {
    var parts = buildRequestParts(resumeData, jobDescription);
    var body = JSON.stringify({
      contents: [{ role: "user", parts: parts }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.3
      }
    });

    return fetch(GEMINI_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body
    })
      .then(function (res) {
        if (!res.ok) {
          return res.text().then(function (t) {
            var msg = "API error";
            try {
              var err = JSON.parse(t);
              if (err.error && err.error.message) {
                msg = err.error.message;
              }
            } catch (_) {
              if (t) msg = t.slice(0, 200);
            }
            throw new Error(msg);
          });
        }
        return res.json();
      })
      .then(function (data) {
        var candidate = data.candidates && data.candidates[0];
        if (!candidate || !candidate.content || !candidate.content.parts) {
          throw new Error("Unexpected API response format.");
        }
        var part = candidate.content.parts[0];
        var text = part.text || "";
        if (!text) {
          throw new Error("Empty response from API.");
        }
        return parseAnalysisResponse(text);
      });
  }

  chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
    if (request.action !== "ANALYZE") {
      sendResponse({ error: "Unknown action." });
      return true;
    }
    console.log("[ATS] ANALYZE received, reading storage...");
    chrome.storage.local.get(["resumeData", "jobDescription"], function (stored) {
      var resumeData = stored.resumeData;
      var jobDescription = stored.jobDescription || "";
      if (!resumeData) {
        console.log("[ATS] No resume data in storage");
        sendResponse({ error: "No resume data. Please upload a resume and try again." });
        return;
      }
      if (!jobDescription.trim()) {
        console.log("[ATS] No job description in storage");
        sendResponse({ error: "No job description. Click \"Scan Job\" on a job posting page first." });
        return;
      }
      if (GEMINI_API_KEY === "PASTE_API_KEY_HERE") {
        sendResponse({ error: "Please set your Gemini API key in background.js (GEMINI_API_KEY)." });
        return;
      }
      console.log("[ATS] Calling Gemini API, job length:", jobDescription.length, "resume type:", resumeData.type);
      callGemini(resumeData, jobDescription)
        .then(function (result) {
          console.log("[ATS] Gemini OK, score:", result.score);
          sendResponse({ result: result });
        })
        .catch(function (err) {
          console.log("[ATS] Gemini error:", err.message);
          sendResponse({
            error: err.message || "Analysis failed. Please try again."
          });
        });
    });
    return true;
  });
})();

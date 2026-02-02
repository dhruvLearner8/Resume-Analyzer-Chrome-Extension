# ATS Resume Scanner

A Chrome Extension (Manifest V3) that scans job postings and analyzes your resume using the Gemini API. Get an ATS-style score, strengths, weaknesses, missing keywords, and improvement suggestions—all from the browser.

---
## Demo

https://drive.google.com/file/d/1bYWB5tCE7-c2zL-ngPyklBysPiZPpy5a/view?usp=sharing

## Features

- **Resume upload** — PDF or TXT
- **Scan Job** — Extracts job description text from the current tab (any job site)
- **Analyze** — Sends resume + job to Gemini via REST API; returns:
  - ATS score (0–100)
  - Strengths
  - Weaknesses
  - Missing keywords
  - Improvement suggestions
- **No build step** — Vanilla JS, no Node/npm/bundlers
- **Clear UI** — Status for resume/job, progress bar, formatted results

---

## Tech Stack

| Area | Technology |
|------|------------|
| Extension | Chrome Extension Manifest V3 |
| UI | HTML, CSS, vanilla JavaScript |
| AI | Google Gemini 2.0 Flash via REST API (fetch, no SDK) |
| Storage | chrome.storage.local |
| Messaging | chrome.runtime.sendMessage / chrome.tabs.sendMessage |

**Constraints:** No Node.js, npm, bundlers, or external JS libraries. Browser APIs + fetch only.

---

## How It Works

### Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  popup.js       │     │  background.js    │     │  content.js     │
│  (popup UI)     │────▶│  (service worker) │     │  (job page)     │
│                 │     │                   │     │                 │
│ • File upload   │     │ • Gemini REST API │     │ • getJobText    │
│ • Scan Job btn  │     │ • Parse JSON      │     │ • body.innerText│
│ • Analyze btn   │     │ • Error handling  │     │ • ~15k char cap │
│ • Results UI    │     │                   │     │                 │
└────────┬────────┘     └─────────▲──────────┘     └────────┬────────┘
         │                       │                          │
         │  sendMessage(ANALYZE)  │  sendMessage(getJobText) │
         │  ────────────────────▶│  ◀─────────────────────│
         │                       │                          │
         │  chrome.storage.local  │  (or scripting.execute  │
         │  resume + job text     │   if content script      │
         │                       │   not in tab)             │
         └───────────────────────┴──────────────────────────┘
```

### Flow

1. **Resume** — User selects a PDF or TXT in the popup. File is read with `FileReader` (TXT as text, PDF as base64 for Gemini).
2. **Scan Job** — User is on a job page; clicks “Scan Job”. Popup asks the tab for text:
   - If the content script is in the tab → it returns `document.body.innerText` (trimmed, max 15k chars).
   - If not (e.g. tab was open before extension load) → popup uses `chrome.scripting.executeScript` to inject the same extraction and use the result.
3. **Analyze** — User clicks “Analyze”. Popup writes resume + job to `chrome.storage.local` and sends `ANALYZE` to the background. Background calls Gemini REST API with a prompt that asks for JSON: `score`, `strengths`, `weaknesses`, `missing_keywords`, `suggestions`. Response is stripped of markdown (e.g. \`\`\`json), parsed, and sent back to the popup. Popup shows the result.

### Files

| File | Role |
|------|------|
| `manifest.json` | MV3, permissions (activeTab, storage, scripting), host_permissions, background service worker, content script on `<all_urls>`, popup action |
| `popup.html` / `popup.css` / `popup.js` | Popup UI: upload, Scan Job, Analyze, progress, status, results, errors |
| `background.js` | Listens for `ANALYZE`; reads resume + job from storage; calls Gemini; parses JSON; returns result or error |
| `content.js` | Listens for `getJobText`; returns visible page text (capped at ~15k chars) |

---

## Installation & Setup

### 1. Get a Gemini API key

- Go to [Google AI Studio](https://aistudio.google.com/apikey) and create an API key.

### 2. Add the key to the extension

- Open `background.js`.
- Replace the placeholder:
  ```js
  const GEMINI_API_KEY = "PASTE_API_KEY_HERE";
  ```
  with your key (e.g. `const GEMINI_API_KEY = "your-key-here";`).

### 3. Load the extension in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked**.
4. Select the folder that contains `manifest.json` (this repo root).

The extension icon should appear in the toolbar.

---

## How to Use

1. **Upload resume** — Click “Choose resume (PDF or TXT)”, select a file. Keep the popup open.
2. **Open a job posting** — In another tab, open any job page (e.g. LinkedIn, Indeed, company career sites).
3. **Scan Job** — With that tab active, open the extension popup and click **Scan Job**. Wait until the status shows “Captured (X characters)”.
4. **Analyze** — Click **Analyze**. Wait for the progress to finish; the ATS score and lists will appear below.

---

## Project Structure

```
ats-extension/
├── manifest.json      # Extension config (MV3)
├── popup.html         # Popup markup
├── popup.css          # Popup styles
├── popup.js           # Popup logic (upload, Scan Job, Analyze, UI)
├── background.js      # Service worker (Gemini API, JSON parsing)
├── content.js         # Injected on job pages (text extraction)
└── README.md          # This file
```

---

## Portfolio & GitHub (for recruiters)

### Is this a good project for a Junior AI developer?

Yes. It shows you can:

- **Integrate an LLM API** — Use Gemini via REST (no SDK), handle JSON and errors.
- **Build a real product** — End-to-end flow: upload, scan page, call API, show results.
- **Work in a constrained environment** — Chrome Extension (MV3), vanilla JS, no framework.
- **Design for users** — Status, progress, clear errors, fallback when content script isn’t loaded.


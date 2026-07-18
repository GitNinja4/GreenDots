class PlatformParser {
  /** Map raw difficulty string to canonical Difficulty */
  normalizeDifficulty(raw) {
    const lower = raw.toLowerCase();
    if (lower.includes("easy")) return "easy";
    if (lower.includes("medium") || lower.includes("moderate")) return "medium";
    if (lower.includes("hard") || lower.includes("difficult")) return "hard";
    return "unknown";
  }
  /** Generate a problem ID from platform and slug */
  makeProblemId(slug) {
    return `${this.platformId}:${slug}`;
  }
  /** Generate a submission ID from platform and submission id */
  makeSubmissionId(submissionId) {
    return `${this.platformId}:${submissionId}`;
  }
  isVisibleElement(el) {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    const style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0";
  }
  extractPlatformProblemId(text) {
    const value = text?.trim();
    if (!value) return void 0;
    const directMatch = value.match(/^(?:#\s*)?(\d+)(?:[.\-:\s]|\s+|$)/);
    if (directMatch) return directMatch[1];
    const problemMatch = value.match(/\b(?:problem|question)\s*#?\s*(\d+)\b/i);
    if (problemMatch) return problemMatch[1];
    const ordinalMatch = value.match(/^(\d+)(?:st|nd|rd|th)\b/i);
    if (ordinalMatch) return ordinalMatch[1];
    return void 0;
  }
}

const processed = /* @__PURE__ */ new Set();
let lastSubmissionUrl = "";
let watching = false;
let watchInterval = null;
let contextInvalidated = false;
async function sendSubmission(payload) {
  if (contextInvalidated) return;
  const hasRealId = /^\d{6,}$/.test(payload.submission.platformSubmissionId);
  const key = hasRealId ? `${payload.submission.platform}:${payload.submission.platformSubmissionId}` : `${payload.submission.platform}:${payload.submission.problemSlug}`;
  if (processed.has(key)) return;
  processed.add(key);
  if (!hasRealId) {
    setTimeout(() => processed.delete(key), 3e4);
  }
  console.info(`[GreenDots] ✅ Detected accepted: ${payload.submission.problemTitle}`);
  try {
    const response = await chrome.runtime.sendMessage({
      type: "SUBMISSION_DETECTED",
      payload
    });
    if (response?.success) {
      console.info(`[GreenDots] 📤 Sent to background successfully`);
    } else {
      console.warn(`[GreenDots] Background error:`, response?.error);
      processed.delete(key);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("Extension context invalidated") || msg.includes("context invalidated")) {
      contextInvalidated = true;
      stopWatching();
      console.info("[GreenDots] Extension was reloaded. Please refresh this tab to resume tracking.");
      showRefreshBanner();
      return;
    }
    console.error(`[GreenDots] Failed to send:`, err);
    processed.delete(key);
  }
}
function showRefreshBanner() {
  if (document.getElementById("greendots-refresh-banner")) return;
  const banner = document.createElement("div");
  banner.id = "greendots-refresh-banner";
  banner.style.cssText = [
    "position:fixed",
    "bottom:24px",
    "right:24px",
    "z-index:999999",
    "background:#1a1a2e",
    "border:1px solid #22c55e",
    "border-radius:12px",
    "padding:12px 16px",
    "display:flex",
    "align-items:center",
    "gap:12px",
    "box-shadow:0 4px 24px rgba(0,0,0,0.4)",
    "font-family:system-ui,sans-serif",
    "font-size:13px",
    "color:#e2e8f0",
    "max-width:320px"
  ].join(";");
  banner.innerHTML = `
    <span style="font-size:18px">🟢</span>
    <span style="flex:1;line-height:1.4">
      <strong style="color:#22c55e">GreenDots updated.</strong><br>
      <span style="color:#94a3b8">Refresh this tab to resume tracking.</span>
    </span>
    <button onclick="location.reload()"
      style="background:#22c55e;color:#000;border:none;border-radius:8px;
             padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer;
             white-space:nowrap">
      Refresh
    </button>
    <button onclick="this.closest('#greendots-refresh-banner').remove()"
      style="background:transparent;border:none;color:#94a3b8;
             cursor:pointer;font-size:16px;padding:0 4px;line-height:1">
      ×
    </button>
  `;
  document.body.appendChild(banner);
}
function tryExtract(parser) {
  const url = window.location.href;
  if (!parser.isSubmissionPage(url)) return false;
  if (!parser.isAcceptedSubmission(document)) return false;
  const parsed = parser.extractSubmission(document, url);
  if (!parsed) return false;
  const payload = {
    platform: parsed.platform,
    submission: {
      platformSubmissionId: parsed.platformSubmissionId,
      problemId: `${parsed.platform}:${parsed.problemSlug}`,
      problemTitle: parsed.problemTitle,
      platformProblemId: parsed.platformProblemId,
      problemSlug: parsed.problemSlug,
      problemUrl: parsed.problemUrl,
      platform: parsed.platform,
      status: parsed.status,
      language: parsed.language,
      code: parsed.code,
      submittedAt: parsed.submittedAt,
      runtime: parsed.runtime,
      memory: parsed.memory,
      runtimePercentile: parsed.runtimePercentile,
      memoryPercentile: parsed.memoryPercentile,
      difficulty: parsed.difficulty,
      topics: parsed.topics
    }
  };
  sendSubmission(payload);
  return true;
}
function startWatching(parser) {
  if (watching) return;
  watching = true;
  let attempts = 0;
  const MAX_ATTEMPTS = 30;
  watchInterval = setInterval(() => {
    attempts++;
    const found = tryExtract(parser);
    if (found || attempts >= MAX_ATTEMPTS) {
      stopWatching();
    }
  }, 2e3);
}
function stopWatching() {
  if (watchInterval) {
    clearInterval(watchInterval);
    watchInterval = null;
  }
  watching = false;
}
function onUrlChange(parser) {
  const url = window.location.href;
  stopWatching();
  if (!parser.isSubmissionPage(url)) return;
  if (url === lastSubmissionUrl && watching) return;
  lastSubmissionUrl = url;
  console.info(`[GreenDots] 📍 Submission page detected: ${url}`);
  const found = tryExtract(parser);
  if (!found) {
    startWatching(parser);
  }
}
function startObserver(parser) {
  console.info(`[GreenDots] 🟢 Loaded for ${parser.name}`);
  onUrlChange(parser);
  let lastUrl = window.location.href;
  setInterval(() => {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      setTimeout(() => onUrlChange(parser), 800);
    }
  }, 500);
  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);
  history.pushState = (...args) => {
    originalPushState(...args);
    setTimeout(() => onUrlChange(parser), 800);
  };
  history.replaceState = (...args) => {
    originalReplaceState(...args);
    setTimeout(() => onUrlChange(parser), 800);
  };
  window.addEventListener("popstate", () => {
    setTimeout(() => onUrlChange(parser), 800);
  });
}

export { PlatformParser as P, startObserver as s };
//# sourceMappingURL=base-content-DTIpmTeA.js.map

/**
 * GreenDots – Base Content Script
 * Watches for accepted submissions on coding platforms.
 *
 * Strategy:
 * 1. Poll every 2 seconds to detect URL changes (SPA navigation)
 * 2. On submission pages, watch the DOM for the "Accepted" result to appear
 * 3. Deduplicate by submission ID to avoid double-uploads
 */

import type { PlatformParser } from '../platforms/base';
import type { SubmissionDetectedPayload } from '../types/submission';

/** Already-processed submission keys (platform:submissionId) */
const processed = new Set<string>();

/** The last URL we detected as a submission page */
let lastSubmissionUrl = '';

/** Whether we're currently watching for a result */
let watching = false;

/** Interval handle for the result watcher */
let watchInterval: ReturnType<typeof setInterval> | null = null;

/** Whether the extension context has been invalidated (extension reloaded) */
let contextInvalidated = false;

/** Send submission to background service worker */
async function sendSubmission(payload: SubmissionDetectedPayload): Promise<void> {
  if (contextInvalidated) return;

  // Deduplicate by platformSubmissionId when available (real numeric ID from /submissions/NNN/ URL),
  // or fall back to platform:slug with a 30s expiry for inline results (no submission ID in URL).
  const hasRealId = /^\d{6,}$/.test(payload.submission.platformSubmissionId);
  const key = hasRealId
    ? `${payload.submission.platform}:${payload.submission.platformSubmissionId}`
    : `${payload.submission.platform}:${payload.submission.problemSlug}`;

  if (processed.has(key)) return;
  processed.add(key);

  // For fake IDs (inline results), auto-expire after 30s so the next actual submission can go through
  if (!hasRealId) {
    setTimeout(() => processed.delete(key), 30_000);
  }

  console.info(`[GreenDots] ✅ Detected accepted: ${payload.submission.problemTitle}`);

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'SUBMISSION_DETECTED',
      payload,
    });
    if (response?.success) {
      console.info(`[GreenDots] 📤 Sent to background successfully`);
    } else {
      console.warn(`[GreenDots] Background error:`, response?.error);
      processed.delete(key); // allow retry
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);

    if (msg.includes('Extension context invalidated') || msg.includes('context invalidated')) {
      // The extension was reloaded — stop all further attempts and
      // show a one-time banner asking the user to refresh this tab.
      contextInvalidated = true;
      stopWatching();
      console.info('[GreenDots] Extension was reloaded. Please refresh this tab to resume tracking.');
      showRefreshBanner();
      return;
    }

    console.error(`[GreenDots] Failed to send:`, err);
    processed.delete(key);
  }
}

/** Show a non-intrusive banner asking the user to refresh the tab */
function showRefreshBanner(): void {
  // Don't show if already visible
  if (document.getElementById('greendots-refresh-banner')) return;

  const banner = document.createElement('div');
  banner.id = 'greendots-refresh-banner';
  banner.style.cssText = [
    'position:fixed', 'bottom:24px', 'right:24px', 'z-index:999999',
    'background:#1a1a2e', 'border:1px solid #22c55e', 'border-radius:12px',
    'padding:12px 16px', 'display:flex', 'align-items:center', 'gap:12px',
    'box-shadow:0 4px 24px rgba(0,0,0,0.4)', 'font-family:system-ui,sans-serif',
    'font-size:13px', 'color:#e2e8f0', 'max-width:320px',
  ].join(';');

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

/** Try to extract and send an accepted submission from the current page */
function tryExtract(parser: PlatformParser): boolean {
  const url = window.location.href;

  if (!parser.isSubmissionPage(url)) return false;
  if (!parser.isAcceptedSubmission(document)) return false;

  const parsed = parser.extractSubmission(document, url);
  if (!parsed) return false;

  const payload: SubmissionDetectedPayload = {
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
      topics: parsed.topics as SubmissionDetectedPayload['submission']['topics'],
    },
  };

  sendSubmission(payload);
  return true;
}

/** Start watching the current page for an accepted result */
function startWatching(parser: PlatformParser): void {
  if (watching) return;
  watching = true;

  let attempts = 0;
  const MAX_ATTEMPTS = 30; // watch for up to 60 seconds

  watchInterval = setInterval(() => {
    attempts++;
    const found = tryExtract(parser);

    if (found || attempts >= MAX_ATTEMPTS) {
      stopWatching();
    }
  }, 2000);
}

function stopWatching(): void {
  if (watchInterval) {
    clearInterval(watchInterval);
    watchInterval = null;
  }
  watching = false;
}

/**
 * Main entry — called on every URL change and on initial load.
 */
function onUrlChange(parser: PlatformParser): void {
  const url = window.location.href;

  // Stop any previous watcher
  stopWatching();

  if (!parser.isSubmissionPage(url)) return;

  // Only skip if the URL hasn't changed AND we already found a result on it.
  // Don't skip just because processed.size > 0 — the result may not have
  // rendered yet when we first landed on this URL (inline submission result UI).
  if (url === lastSubmissionUrl && watching) return;
  lastSubmissionUrl = url;

  console.info(`[GreenDots] 📍 Submission page detected: ${url}`);

  // Try immediately, then keep watching if not found yet
  const found = tryExtract(parser);
  if (!found) {
    // Result not rendered yet — start polling
    startWatching(parser);
  }
}

/**
 * Bootstrap the content script for a given platform parser.
 */
export function startObserver(parser: PlatformParser): void {
  console.info(`[GreenDots] 🟢 Loaded for ${parser.name}`);

  // Check current page immediately
  onUrlChange(parser);

  // Watch for SPA navigation — LeetCode/GFG/HackerRank use pushState
  let lastUrl = window.location.href;

  // Polling for URL changes is more reliable than MutationObserver on SPAs
  setInterval(() => {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      // Small delay to let the new page render
      setTimeout(() => onUrlChange(parser), 800);
    }
  }, 500);

  // Also hook into pushState/replaceState for instant detection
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

  window.addEventListener('popstate', () => {
    setTimeout(() => onUrlChange(parser), 800);
  });
}

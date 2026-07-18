/**
 * GreenDots – Background Service Worker
 * The central coordinator for the extension.
 * Handles messages, alarms, upload queue processing,
 * and all orchestration between content scripts and services.
 */

import type { ExtensionMessage, MessageResponse } from '../types/messages';
import type { Submission } from '../types/submission';
import type { Problem } from '../types/problem';
import type { SubmissionDetectedPayload } from '../types/submission';
import { REVISION_INTERVALS } from '../types/problem';


import {
  saveProblem,
  saveSubmission,
  getProblemById,
  getPendingUploads,
  markSubmissionUploaded,
  getAllProblems,
  getRecentSubmissions,
  getDueRevisions,
  exportAllData,
  clearAllHistory,
  searchProblems,
  getDatabase,
} from '../storage/database';

import {
  getSettings,
  updateSettings,
  getAuth,
  getSelectedRepo,
  saveSelectedRepo,
  updateLastSyncTime,
  isAuthenticated,
} from '../storage/chromeStorage';

import { startGitHubAuth, logout, getAuthState } from '../services/github/auth';
import { uploadSubmission, updateRootReadme } from '../services/github/sync';
import { computeAnalytics, computeGoalProgress, invalidateAnalyticsCache, shouldShowDailyReminder } from '../analytics/engine';
import {
  showDailyReminder,
  showStreakAtRisk,
  showStreakMilestone,
  showRevisionDue,
  showUploadSuccess,
  showUploadFailed,
  showGoalReached,
  showWelcome,
} from '../services/notifications/notificationService';
import { processAIRequest } from '../services/ai/aiService';
import { generateId } from '../utils/id';
import { logger } from '../utils/logger';

// ── Alarm names ────────────────────────────────────────────────────────────
const ALARM_DAILY_REMINDER = 'daily_reminder';
const ALARM_PROCESS_QUEUE = 'process_upload_queue';
const ALARM_STREAK_CHECK = 'streak_check';
const ALARM_REVISION_CHECK = 'revision_check';

// ── Install / Update handler ───────────────────────────────────────────────

chrome.runtime.onInstalled.addListener(async (details) => {
  logger.info('Background', `Extension ${details.reason}`, details);

  // Set up recurring alarms
  await setupAlarms();

  if (details.reason === 'install') {
    // Show welcome notification on first install
    await showWelcome().catch(logger.error.bind(null, 'Background', 'Welcome notification failed'));

    // Open options page for setup
    chrome.tabs.create({ url: chrome.runtime.getURL('src/options/index.html') });
  }

  // Re-inject content scripts into all matching tabs that are already open.
  // This handles the case where the extension is installed/updated while a
  // supported platform tab is open — Chrome doesn't auto-reinject on update.
  await reinjectContentScripts();
});

/**
 * Find all open tabs matching our content script URLs and re-inject the
 * content scripts. This avoids the user needing to manually refresh tabs
 * after the extension updates.
 */
async function reinjectContentScripts(): Promise<void> {
  // Read the current content_scripts from our own manifest — this way the
  // file hashes are always current regardless of build.
  let contentScripts: Array<{ matches: string[]; js: string[] }> = [];
  try {
    const manifestUrl = chrome.runtime.getURL('manifest.json');
    const resp = await fetch(manifestUrl);
    const mf = await resp.json() as { content_scripts?: Array<{ matches: string[]; js: string[]; run_at?: string }> };
    contentScripts = mf.content_scripts ?? [];
  } catch (err) {
    logger.warn('Background', 'Could not read manifest for re-injection', err);
    return;
  }

  for (const { matches, js } of contentScripts) {
    if (!js?.length) continue;
    const tabs = await chrome.tabs.query({ url: matches }).catch(() => [] as chrome.tabs.Tab[]);
    for (const tab of tabs) {
      if (!tab.id || tab.status !== 'complete') continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: js,
        });
        logger.info('Background', `Re-injected content script into tab ${tab.id}`);
      } catch {
        // Tab may be restricted (chrome:// pages, etc.) — ignore silently
      }
    }
  }
}

// ── Alarm setup ────────────────────────────────────────────────────────────

async function setupAlarms(): Promise<void> {
  // Clear existing alarms first
  await chrome.alarms.clearAll();

  const settings = await getSettings();

  // Daily reminder – check every 30 minutes
  if (settings.reminders.enabled) {
    chrome.alarms.create(ALARM_DAILY_REMINDER, {
      periodInMinutes: 30,
      delayInMinutes: 1,
    });
  }

  // Upload queue processor – every 5 minutes
  chrome.alarms.create(ALARM_PROCESS_QUEUE, {
    periodInMinutes: 5,
    delayInMinutes: 1,
  });

  // Streak check – once per hour
  chrome.alarms.create(ALARM_STREAK_CHECK, {
    periodInMinutes: 60,
    delayInMinutes: 5,
  });

  // Revision check – once per day
  chrome.alarms.create(ALARM_REVISION_CHECK, {
    periodInMinutes: 1440,
    delayInMinutes: 10,
  });

  logger.info('Background', 'Alarms configured');
}

// ── Alarm handler ──────────────────────────────────────────────────────────

chrome.alarms.onAlarm.addListener(async (alarm) => {
  logger.debug('Background', `Alarm fired: ${alarm.name}`);

  switch (alarm.name) {
    case ALARM_DAILY_REMINDER:
      await handleDailyReminderAlarm();
      break;

    case ALARM_PROCESS_QUEUE:
      await processUploadQueue();
      break;

    case ALARM_STREAK_CHECK:
      await handleStreakCheck();
      break;

    case ALARM_REVISION_CHECK:
      await handleRevisionCheck();
      break;
  }
});

/** Check and show daily reminder if conditions are met */
async function handleDailyReminderAlarm(): Promise<void> {
  try {
    const settings = await getSettings();
    if (!settings.reminders.enabled) return;

    const shouldShow = await shouldShowDailyReminder(settings.reminders.time);
    if (!shouldShow) return;

    // Check day-of-week restrictions
    const now = new Date();
    const isWeekend = now.getDay() === 0 || now.getDay() === 6;
    if (isWeekend && !settings.reminders.weekendEnabled) return;

    await showDailyReminder();
  } catch (err) {
    logger.error('Background', 'Daily reminder alarm failed', err);
  }
}

/** Check streak status and notify if at risk */
async function handleStreakCheck(): Promise<void> {
  try {
    const analytics = await computeAnalytics();
    const { streak } = analytics;

    // If streak is active and it's past 9 PM, warn streak at risk
    const now = new Date();
    if (streak.current > 0 && now.getHours() >= 21) {
      const today = new Date().toISOString().split('T')[0];
      if (streak.lastActiveDate !== today) {
        await showStreakAtRisk(streak.current);
      }
    }

    // Check for new milestones
    for (const milestone of streak.milestonesAchieved) {
      const key = `milestone_notified_${milestone.days}`;
      const already = (await chrome.storage.session.get(key).catch(() => ({} as Record<string, unknown>))) as Record<string, unknown>;
      if (!already[key]) {
        await showStreakMilestone(milestone.days, milestone.label);
        await chrome.storage.session.set({ [key]: true });
      }
    }
  } catch (err) {
    logger.error('Background', 'Streak check failed', err);
  }
}

/** Check for due revisions and notify */
async function handleRevisionCheck(): Promise<void> {
  try {
    const settings = await getSettings();
    if (!settings.notifications.onRevisionDue) return;

    const dueProblems = await getDueRevisions();
    for (const problem of dueProblems.slice(0, 3)) {
      await showRevisionDue(problem.title, problem.id);
    }
  } catch (err) {
    logger.error('Background', 'Revision check failed', err);
  }
}

// ── Upload queue processor ─────────────────────────────────────────────────

let uploadQueueRunning = false;

/**
 * Process pending submissions that haven't been uploaded to GitHub yet.
 * Handles offline → online recovery and retries.
 */
export async function processUploadQueue(): Promise<void> {
  // Prevent concurrent runs — if already syncing, skip
  if (uploadQueueRunning) {
    logger.info('Background', 'Upload queue already running, skipping');
    return;
  }
  uploadQueueRunning = true;
  try {
    await _processUploadQueue();
  } finally {
    uploadQueueRunning = false;
  }
}

async function _processUploadQueue(): Promise<void> {
  const authed = await isAuthenticated();
  if (!authed) return;

  const pending = await getPendingUploads();
  if (pending.length === 0) return;

  // Deduplicate: if multiple submissions exist for the same problem, only
  // upload the most recent one. Mark older ones as skipped to avoid 409 conflicts.
  const latestByProblem = new Map<string, typeof pending[0]>();
  for (const sub of pending) {
    const existing = latestByProblem.get(sub.problemId);
    if (!existing || sub.submittedAt > existing.submittedAt) {
      latestByProblem.set(sub.problemId, sub);
    }
  }

  // Mark older duplicate pending submissions so they don't clutter the queue
  const db0 = await getDatabase();
  for (const sub of pending) {
    const latest = latestByProblem.get(sub.problemId);
    if (latest && sub.id !== latest.id) {
      const s = await db0.get('submissions', sub.id);
      if (s) await db0.put('submissions', { ...s, pendingUpload: false });
    }
  }

  const dedupedPending = Array.from(latestByProblem.values());
  logger.info('Background', `Processing ${dedupedPending.length} pending uploads (${pending.length} total, ${pending.length - dedupedPending.length} dupes skipped)`);

  const auth = await getAuth();
  const settings = await getSettings();

  if (!auth) {
    logger.warn('Background', 'Cannot upload – not authenticated');
    return;
  }

  // Resolve the repo: prefer chrome storage repo object, fall back to settings repoFullName
  let repo = await getSelectedRepo();

  if (!repo && settings.github.repoFullName) {
    // repoFullName is "owner/repoName" — fetch the repo details from GitHub
    try {
      const [owner, repoName] = settings.github.repoFullName.split('/');
      const response = await fetch(`https://api.github.com/repos/${owner}/${repoName}`, {
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          Accept: 'application/vnd.github.v3+json',
        },
      });
      if (response.ok) {
        const data = await response.json();
        repo = {
          owner: data.owner.login,
          name: data.name,
          fullName: data.full_name,
          defaultBranch: data.default_branch || 'main',
          isPrivate: data.private,
          description: data.description,
          htmlUrl: data.html_url,
        };
        // Cache it for next time
        await saveSelectedRepo(repo);
      }
    } catch (err) {
      logger.warn('Background', 'Could not fetch repo details', err);
    }
  }

  if (!repo) {
    logger.warn('Background', 'Cannot upload – no repository configured. Please select a repo in Settings.');
    // Notify the user so they know action is required
    chrome.notifications.create('greendots_no_repo', {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('assets/icon48.png'),
      title: 'GreenDots: Select a Repository',
      message: 'You have pending solutions but no GitHub repo is selected. Open Settings to choose one.',
      buttons: [{ title: 'Open Settings' }],
      priority: 1,
    });
    return;
  }

  for (const submission of dedupedPending) {
    // Skip if already pushed (pendingUpload flag may be stale from a previous failed DB write)
    if (submission.githubPushed) {
      logger.warn('Background', `Skipping ${submission.id} – already pushed, clearing stale pendingUpload flag`);
      const db = await getDatabase();
      const sub = await db.get('submissions', submission.id);
      if (sub) await db.put('submissions', { ...sub, pendingUpload: false });
      continue;
    }

    if (submission.uploadRetries >= 5) {
      // Reset retry count AND immediately retry in this cycle.
      // The self-healing putFile (409 auto-fetch-SHA) makes this safe.
      logger.warn('Background', `Resetting retry count for ${submission.id} and retrying`);
      const dbR = await getDatabase();
      const subR = await dbR.get('submissions', submission.id);
      if (subR) {
        const reset = { ...subR, uploadRetries: 0 };
        await dbR.put('submissions', reset);
        // Replace in pending list with reset submission so the try block below runs
        Object.assign(submission, reset);
      }
    }

    try {
      // Check if this problem was previously pushed — if so, pass the
      // existing file path so uploadSubmission reuses the same folder.
      const db2 = await getDatabase();
      const prevSubmissions = await db2.getAllFromIndex('submissions', 'by-problem', submission.problemId);

      // Debug log every previous submission for this problem
      logger.info('Background', `Problem ${submission.problemId}: ${prevSubmissions.length} prev submissions`);
      for (const s of prevSubmissions) {
        logger.info('Background', `  id=${s.id.slice(0,8)} pushed=${s.githubPushed} path=${s.githubFilePath ?? 'none'} retries=${s.uploadRetries}`);
      }

      const previousPush = prevSubmissions
        .filter((s) => s.githubPushed && s.githubFilePath && s.id !== submission.id)
        .sort((a, b) => b.submittedAt - a.submittedAt)[0];

      // Use file path only if it's an actual path (not old-format HTTP commit URL)
      let previousFilePath = previousPush?.githubFilePath &&
        !previousPush.githubFilePath.startsWith('http')
          ? previousPush.githubFilePath
          : undefined;

      // Normalize root folder: if settings changed (e.g. DSA-Solutions → DSA),
      // replace the old root in the stored path so uploads go to the right place.
      if (previousFilePath) {
        const currentRoot = settings.github.rootFolder || 'DSA-Solutions';
        const storedRoot  = previousFilePath.split('/')[0];
        if (storedRoot !== currentRoot) {
          previousFilePath = previousFilePath.replace(storedRoot, currentRoot);
          logger.info('Background', `Normalized root: ${storedRoot} → ${currentRoot}`);
        }
      }

      // If no valid stored path, search GitHub for an existing solution file
      // using the GitHub code search API — this handles the case where old
      // submissions stored HTTP commit URLs instead of file paths.
      if (!previousFilePath && previousPush && auth && repo) {
        try {
          const q = `${submission.problemSlug}+in:path+repo:${repo.owner}/${repo.name}`;
          const searchResp = await fetch(
            `https://api.github.com/search/code?q=${q}&per_page=10`,
            { headers: { Authorization: `Bearer ${auth.accessToken}`, Accept: 'application/vnd.github.v3+json', 'X-GitHub-Api-Version': '2022-11-28' } }
          );
          if (searchResp.ok) {
            const data = await searchResp.json() as { items?: Array<{ path: string }> };
            const rootFolder = settings.github.rootFolder || 'DSA-Solutions';
            const match = data.items?.find((item) =>
              item.path.startsWith(rootFolder) &&
              /\/solution\.(cpp|py|java|js|ts|c|cs|go|rs|kt|rb|php|scala|dart|txt)$/.test(item.path)
            );
            if (match) {
              previousFilePath = match.path;
              logger.info('Background', `Found existing path via GitHub search: ${previousFilePath}`);
              // Update stored path for future syncs
              const s = await db2.get('submissions', previousPush.id);
              if (s) await db2.put('submissions', { ...s, githubFilePath: match.path });
            }
          }
        } catch (searchErr) {
          logger.warn('Background', 'GitHub search failed', searchErr);
        }
      }

      logger.info('Background', `Uploading "${submission.problemTitle}" — isImprovement: ${!!previousFilePath}, prevPath: ${previousFilePath ?? 'none (new entry)'}`);

      // Reset stale retry count so old failed attempts don't block this one
      if (submission.uploadRetries > 0) {
        await db2.put('submissions', { ...submission, uploadRetries: 0 });
      }
      const result = await uploadSubmission(
        submission, auth, repo, settings,
        previousFilePath,
      );
      // `uploadSubmission` now returns `repoPath` and `fileUrl`
      // store both in the DB for reliable linking and future updates
      await markSubmissionUploaded(submission.id, result.sha, (result as any).repoPath, (result as any).fileUrl);

      const notifSettings = settings.notifications;
      if (notifSettings.enabled && notifSettings.onAcceptance) {
        await showUploadSuccess(submission.problemTitle, submission.platform);
      }

      logger.info('Background', `Uploaded ${submission.problemTitle}`, result.sha);
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : 'Unknown error';
      logger.error('Background', `Upload failed for ${submission.id}`, errMessage);

      // If 404: the folder path doesn't exist on GitHub.
      // Clear ALL stale data for this problem — githubFilePath, githubPushed flag,
      // and retry counters — so the next sync treats it as a completely fresh upload.
      // This handles: folder rename (DSA-Solutions→DSA), repo rename, or first-time push.
      if (errMessage.includes('404')) {
        const dbErr = await getDatabase();
        const allForProblem = await dbErr.getAllFromIndex('submissions', 'by-problem', submission.problemId);
        for (const s of allForProblem) {
          await dbErr.put('submissions', {
            ...s,
            githubFilePath: undefined,
            githubPushed: false,
            pendingUpload: true,
            uploadRetries: 0,
          });
        }
        // Also unmark the problem as synced
        const prob = await dbErr.get('problems', submission.problemId);
        if (prob) await dbErr.put('problems', { ...prob, githubSynced: false });
        logger.info('Background', `404: Reset all data for "${submission.problemTitle}" — will push fresh next sync`);
      } else {
        // Other errors: increment retry count
        const db = await getDatabase();
        const sub = await db.get('submissions', submission.id);
        if (sub) {
          await db.put('submissions', { ...sub, uploadRetries: sub.uploadRetries + 1 });
        }
        await showUploadFailed(submission.problemTitle, errMessage);
      }
    }
  }

  // Update root README after all uploads
  try {
    if (!auth || !repo) return;
    const analytics = await computeAnalytics();
    const problems = await getAllProblems();
    const recent = problems
      .sort((a, b) => b.lastSolvedAt - a.lastSolvedAt)
      .slice(0, 10)
      .map((p) => ({
        title: p.title,
        platform: p.platform,
        difficulty: p.difficulty,
        url: p.url,
      }));

    await updateRootReadme(auth, repo, {
      totalSolved: analytics.totalSolved,
      byPlatform: analytics.byPlatform as Record<string, number>,
      byLanguage: analytics.byLanguage as Record<string, number>,
      byDifficulty: analytics.byDifficulty,
      streak: analytics.streak.current,
      recentProblems: recent,
    });

    await updateLastSyncTime();
  } catch (err) {
    logger.warn('Background', 'Failed to update root README', err);
  }
}

// ── Submission handler ─────────────────────────────────────────────────────

/**
 * Fetch submission details from LeetCode's API to enrich language/runtime data.
 * Uses the public submissions detail endpoint which doesn't require authentication.
 * Updates the stored submission record in-place before the GitHub upload runs.
 */
async function enrichSubmissionFromAPI(
  localId: string,
  lcSubmissionId: string,
  slug: string,
): Promise<void> {
  // LeetCode GraphQL — fetch submission details + problem difficulty/topics
  const query = `
    query enrichSubmission($submissionId: Int!, $slug: String!) {
      submissionDetails(submissionId: $submissionId) {
        runtime
        runtimeDisplay
        runtimePercentile
        memoryDisplay
        memoryPercentile
        lang { verboseName }
      }
      question(titleSlug: $slug) {
        difficulty
        topicTags { name slug }
      }
    }`;

  const response = await fetch('https://leetcode.com/graphql/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { submissionId: parseInt(lcSubmissionId, 10), slug } }),
    credentials: 'include',
  });

  if (!response.ok) throw new Error(`LeetCode API ${response.status}`);

  const json = await response.json() as {
    data?: {
      submissionDetails?: {
        runtimeDisplay?: string;
        runtimePercentile?: number;
        memoryDisplay?: string;
        memoryPercentile?: number;
        lang?: { verboseName?: string };
      };
      question?: {
        difficulty?: string;
        topicTags?: Array<{ name: string; slug: string }>;
      };
    };
  };

  const details = json?.data?.submissionDetails;
  const question = json?.data?.question;

  const db = await getDatabase();
  const sub = await db.get('submissions', localId);
  if (!sub) return;

  const updates: Partial<typeof sub> = {};

  // Language
  if (details?.lang?.verboseName) {
    const langMap: Record<string, string> = {
      'C++': 'cpp', 'C++14': 'cpp', 'C++17': 'cpp', 'C++20': 'cpp',
      'Java': 'java', 'Java 8': 'java', 'Java 11': 'java', 'Java 21': 'java',
      'Python': 'python', 'Python3': 'python3', 'Python 3': 'python3',
      'C': 'c', 'C#': 'csharp', 'JavaScript': 'javascript', 'TypeScript': 'typescript',
      'Go': 'go', 'Rust': 'rust', 'Kotlin': 'kotlin', 'Swift': 'swift',
      'Scala': 'scala', 'PHP': 'php', 'Ruby': 'ruby', 'Dart': 'dart', 'R': 'r',
    };
    const lang = langMap[details.lang.verboseName];
    if (lang) updates.language = lang as typeof sub.language;
  }

  // Runtime / Memory
  if (details?.runtimeDisplay && details.runtimeDisplay !== '0 ms') {
    updates.runtime = details.runtimeDisplay;
  }
  if (details?.runtimePercentile != null) updates.runtimePercentile = details.runtimePercentile;
  if (details?.memoryDisplay) updates.memory = details.memoryDisplay;
  if (details?.memoryPercentile != null) updates.memoryPercentile = details.memoryPercentile;

  // Difficulty from the question (always authoritative)
  if (question?.difficulty) {
    const diff = question.difficulty.toLowerCase();
    if (diff === 'easy' || diff === 'medium' || diff === 'hard') {
      updates.difficulty = diff as typeof sub.difficulty;
    }
  }

  // Topics from the question
  if (question?.topicTags?.length) {
    updates.topics = question.topicTags.map((t) => t.slug) as typeof sub.topics;
    // Also update the parent problem record
    const problem = await db.get('problems', sub.problemId);
    if (problem) {
      const updatedTopics = question.topicTags.map((t) => t.slug);
      const updatedDiff = updates.difficulty ?? problem.difficulty;
      await db.put('problems', { ...problem, topics: updatedTopics, difficulty: updatedDiff });
    }
  }

  if (Object.keys(updates).length > 0) {
    await db.put('submissions', { ...sub, ...updates });
    logger.info('Background', `Enriched ${slug}: lang=${updates.language}, diff=${updates.difficulty}, topics=${updates.topics?.length ?? 0}`);
  }
}

/**
 * Handle a new submission detected by a content script.
 * Saves to local DB and queues for GitHub upload.
 */
async function handleSubmissionDetected(payload: SubmissionDetectedPayload): Promise<void> {
  const { submission: raw } = payload;

  const problemId = `${raw.platform}:${raw.problemSlug}`;

  // ── Deduplication ──────────────────────────────────────────────────────
  // Check if we already saved a submission for this exact problem in the
  // last 5 minutes. The content script can fire multiple times per solve
  // (polling + pushState hooks). We only want one record per solve session.
  const db = await getDatabase();
  const recentForProblem = await db.getAllFromIndex('submissions', 'by-problem', problemId);

  // Dedup: skip if we already saved a submission with the same platform submission ID.
  // This handles the polling firing multiple times for the same accepted result.
  // We do NOT block re-solves (different submission ID = different attempt = should be saved).
  const alreadySaved = recentForProblem.some(
    (s) => s.platformSubmissionId === raw.platformSubmissionId && s.status === 'accepted',
  );
  if (alreadySaved) {
    logger.info('Background', `Dedup: skipping already-saved submission ${raw.platformSubmissionId} for ${raw.problemTitle}`);
    return;
  }

  // Secondary guard: if no real submission ID (timestamp-based fake), deduplicate
  // by a 30-second window to avoid saving the same inline result multiple times.
  const isFakeId = !/^\d{6,}$/.test(raw.platformSubmissionId);
  if (isFakeId) {
    const thirtySecondsAgo = Date.now() - 30 * 1000;
    const savedVeryRecently = recentForProblem.some(
      (s) => s.submittedAt >= thirtySecondsAgo && s.status === 'accepted',
    );
    if (savedVeryRecently) {
      logger.info('Background', `Dedup: skipping fake-ID submission within 30s for ${raw.problemTitle}`);
      return;
    }
  }
  // ──────────────────────────────────────────────────────────────────────

  const submissionId = generateId();

  // Build Submission entity
  const submission: Submission = {
    ...raw,
    id: submissionId,
    problemId,
    githubPushed: false,
    pendingUpload: true,
    uploadRetries: 0,
  };

  // Upsert Problem entity
  const existing = await getProblemById(problemId);
  const problem: Problem = {
    id: problemId,
    title: raw.problemTitle,
    platformProblemId: raw.platformProblemId,
    slug: raw.problemSlug,
    platform: raw.platform,
    url: raw.problemUrl,
    difficulty: raw.difficulty,
    topics: raw.topics as Problem['topics'],
    firstSolvedAt: existing?.firstSolvedAt ?? Date.now(),
    lastSolvedAt: Date.now(),
    submissionCount: (existing?.submissionCount ?? 0) + 1,
    notes: existing?.notes,
    bookmarked: existing?.bookmarked ?? false,
    bookmarkCollections: existing?.bookmarkCollections ?? [],
    customTags: existing?.customTags ?? [],
    githubSynced: existing?.githubSynced ?? false,
    revisionSchedule: existing?.revisionSchedule ?? {
      intervalIndex: 0,
      nextRevisionAt: Date.now() + REVISION_INTERVALS[0] * 86400000,
      revisionsCompleted: 0,
      easeFactor: 2.5,
    },
  };

  await Promise.all([saveProblem(problem), saveSubmission(submission)]);

  // Invalidate analytics cache
  await invalidateAnalyticsCache();

  logger.info('Background', `Saved submission: ${raw.problemTitle}`);

  // Enrich from LeetCode API when language/difficulty/topics are unknown
  const needsEnrichment = (
    submission.language === 'unknown' ||
    submission.difficulty === 'unknown' ||
    submission.topics.length === 0
  ) && /^\d+$/.test(raw.platformSubmissionId);

  if (needsEnrichment) {
    // Await enrichment so the upload uses complete data
    await enrichSubmissionFromAPI(submission.id, raw.platformSubmissionId, raw.problemSlug)
      .catch((err) => logger.warn('Background', 'Enrichment failed', err));
  }

  // Check goal progress and notify
  const settings = await getSettings();
  if (settings.notifications.enabled) {
    try {
      const progress = await computeGoalProgress(settings);
      if (progress.dailyPercent >= 100 && progress.todayCount === settings.goals.daily) {
        await showGoalReached('daily', settings.goals.daily);
      }
    } catch (err) {
      logger.warn('Background', 'Goal check failed', err);
    }
  }

  // Upload immediately if auto-push is enabled.
  // Do NOT use setTimeout — MV3 service workers terminate when idle and
  // drop setTimeout callbacks, so the upload would never run.
  if (settings.github.autoPush) {
    await processUploadQueue();
  }
}

// ── Notification click handler ─────────────────────────────────────────────

chrome.notifications.onButtonClicked.addListener(async (notifId, buttonIndex) => {
  if (notifId === 'greendots_no_repo' && buttonIndex === 0) {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/options/index.html') });
  }

  if (notifId.startsWith('greendots_daily_reminder')) {
    if (buttonIndex === 0) {
      // Open LeetCode
      chrome.tabs.create({ url: 'https://leetcode.com/problemset/' });
    } else if (buttonIndex === 1) {
      // Snooze – re-show after 30 minutes
      const settings = await getSettings();
      const snooze = settings.reminders.snoozeDurationMinutes * 60 * 1000;
      setTimeout(() => showDailyReminder(), snooze);
    }
  }

  if (notifId.startsWith('greendots_revision_')) {
    const problemId = notifId.replace('greendots_revision_', '');
    if (buttonIndex === 0) {
      // Mark revised
      await handleMarkRevisionDone(problemId);
    }
  }
});

chrome.notifications.onClicked.addListener((notifId) => {
  if (notifId.startsWith('greendots_upload_')) {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/dashboard/index.html') });
  }
});

// ── Mark revision done ─────────────────────────────────────────────────────

async function handleMarkRevisionDone(problemId: string): Promise<void> {
  const db = await getDatabase();
  const problem = await db.get('problems', problemId);
  if (!problem?.revisionSchedule) return;

  const { revisionSchedule } = problem;
  const nextIndex = Math.min(revisionSchedule.intervalIndex + 1, REVISION_INTERVALS.length - 1);
  const nextInterval = REVISION_INTERVALS[nextIndex] * 86400000;

  await db.put('problems', {
    ...problem,
    revisionSchedule: {
      ...revisionSchedule,
      intervalIndex: nextIndex,
      nextRevisionAt: Date.now() + nextInterval,
      revisionsCompleted: revisionSchedule.revisionsCompleted + 1,
      lastRevisedAt: Date.now(),
    },
  });

  logger.info('Background', `Marked revision done for ${problemId}`);
}

// ── Message router ─────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener(
  (message: ExtensionMessage, _sender, sendResponse) => {
    handleMessage(message)
      .then((response) => sendResponse(response))
      .catch((err) => {
        const error = err instanceof Error ? err.message : 'Unknown error';
        logger.error('Background', `Message handler error for ${message.type}`, error);
        sendResponse({ success: false, error } satisfies MessageResponse);
      });

    // Return true to keep the message channel open for async responses
    return true;
  },
);

async function handleMessage(message: ExtensionMessage): Promise<MessageResponse> {
  switch (message.type) {
    // ── Submission ──────────────────────────────────────────────────
    case 'SUBMISSION_DETECTED': {
      if (!message.payload) break;
      await handleSubmissionDetected(message.payload);
      return { success: true };
    }

    // ── Auth ────────────────────────────────────────────────────────
    case 'GET_AUTH_STATUS': {
      const auth = await getAuthState();
      const repo = await getSelectedRepo();
      return { success: true, data: { auth, repo, isAuthenticated: !!auth } };
    }

    case 'START_GITHUB_AUTH': {
      const auth = await startGitHubAuth();
      return { success: true, data: auth };
    }

    case 'LOGOUT': {
      await logout();
      return { success: true };
    }

    // ── Settings ────────────────────────────────────────────────────
    case 'GET_SETTINGS': {
      const settings = await getSettings();
      return { success: true, data: settings };
    }

    case 'UPDATE_SETTINGS': {
      if (!message.payload) break;
      const updated = await updateSettings(message.payload);
      // Re-setup alarms if reminder settings changed
      if ('reminders' in message.payload) {
        await setupAlarms();
      }
      // If GitHub auto-push is enabled, trigger any pending uploads immediately.
      if ('github' in message.payload && updated.github.autoPush) {
        await processUploadQueue().catch((err) => {
          logger.warn('Background', 'Auto-push settings updated, queue processing failed', err);
        });
      }
      return { success: true, data: updated };
    }

    // ── Analytics ───────────────────────────────────────────────────
    case 'GET_ANALYTICS': {
      // Always recompute fresh — invalidate cache so UI is never stale
      await invalidateAnalyticsCache();
      const analytics = await computeAnalytics();
      const settings = await getSettings();
      const goalProgress = await computeGoalProgress(settings);
      return { success: true, data: { analytics, goalProgress } };
    }

    // ── Submissions / Problems ──────────────────────────────────────
    case 'GET_SUBMISSIONS': {
      const { limit = 50, offset = 0 } = message.payload || {};
      const all = await getRecentSubmissions(limit + offset);
      return { success: true, data: all.slice(offset, offset + limit) };
    }

    case 'GET_PROBLEMS': {
      const { query, platform, difficulty } = message.payload || {};
      let problems = query ? await searchProblems(query) : await getAllProblems();
      if (platform) problems = problems.filter((p) => p.platform === platform);
      if (difficulty) problems = problems.filter((p) => p.difficulty === difficulty);
      return { success: true, data: problems };
    }

    // ── AI ──────────────────────────────────────────────────────────
    case 'AI_REQUEST': {
      if (!message.payload) break;
      const settings = await getSettings();
      const result = await processAIRequest(message.payload, settings);
      return { success: true, data: result };
    }

    // ── Dashboard ───────────────────────────────────────────────────
    case 'OPEN_DASHBOARD': {
      chrome.tabs.create({ url: chrome.runtime.getURL('src/dashboard/index.html') });
      return { success: true };
    }

    // ── Upload queue ────────────────────────────────────────────────
    case 'GET_UPLOAD_QUEUE': {
      const pending = await getPendingUploads();
      return { success: true, data: pending };
    }

    case 'RETRY_FAILED_UPLOADS': {
      await processUploadQueue();
      return { success: true };
    }

    case 'TRIGGER_SYNC': {
      await processUploadQueue();
      return { success: true };
    }

    // ── Revisions ───────────────────────────────────────────────────
    case 'MARK_REVISION_DONE': {
      if (!message.payload) break;
      await handleMarkRevisionDone(message.payload.problemId);
      return { success: true };
    }

    case 'GET_DUE_REVISIONS': {
      const due = await getDueRevisions();
      return { success: true, data: due };
    }

    // ── Export ──────────────────────────────────────────────────────
    case 'EXPORT_DATA': {
      const data = await exportAllData();
      return { success: true, data };
    }

    // ── Clear history ────────────────────────────────────────────────
    case 'CLEAR_HISTORY': {
      const keepAuth = message.payload?.keepAuth !== false; // default: keep auth
      await clearAllHistory();
      if (!keepAuth) {
        await logout();
      }
      // Invalidate analytics cache
      await invalidateAnalyticsCache();
      return { success: true };
    }

    default:
      break;
  }

  return { success: false, error: 'Unknown message type' };
}

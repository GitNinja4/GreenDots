/**
 * GreenDots – Notification Service
 * Creates and manages Chrome notifications for reminders,
 * upload results, streak milestones, and revision alerts.
 */

import type { NotificationType, NotificationRecord } from '../../types/notification';
import { saveNotification } from '../../storage/database';
import { logger } from '../../utils/logger';
import { generateId } from '../../utils/id';

const NOTIFICATION_ID_PREFIX = 'greendots_';

/** Create a Chrome notification */
async function showNotification(
  id: string,
  title: string,
  message: string,
  buttons?: chrome.notifications.ButtonOptions[],
): Promise<void> {
  const options: chrome.notifications.NotificationOptions<true> = {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('assets/icon128.png'),
    title,
    message,
    priority: 2,
    buttons,
  };

  await new Promise<void>((resolve) => {
    chrome.notifications.create(NOTIFICATION_ID_PREFIX + id, options, () => resolve());
  });
}

/** Show daily coding reminder */
export async function showDailyReminder(): Promise<void> {
  const id = 'daily_reminder';
  await showNotification(
    id,
    "🔥 Keep your streak alive!",
    "You haven't solved today's coding challenge yet. Time to get coding!",
    [
      { title: 'Open LeetCode' },
      { title: 'Snooze 30 min' },
    ],
  );
  await recordNotification('daily_reminder', "You haven't solved today's coding challenge.");
  logger.info('Notifications', 'Showed daily reminder');
}

/** Show streak at risk notification */
export async function showStreakAtRisk(currentStreak: number): Promise<void> {
  await showNotification(
    'streak_risk',
    "⚠️ Streak at Risk!",
    `Your ${currentStreak}-day streak ends tonight. Solve one problem to keep it alive!`,
    [{ title: 'Solve Now' }],
  );
  await recordNotification('streak_at_risk', `${currentStreak}-day streak at risk.`);
}

/** Show streak milestone notification */
export async function showStreakMilestone(days: number, label: string): Promise<void> {
  await showNotification(
    `milestone_${days}`,
    `🏆 ${label}`,
    `Incredible! You've maintained a ${days}-day coding streak. Keep it up!`,
  );
  await recordNotification('streak_milestone', `${days}-day streak milestone achieved!`);
}

/** Show revision due notification */
export async function showRevisionDue(problemTitle: string, problemId: string): Promise<void> {
  await showNotification(
    `revision_${problemId}`,
    "📚 Time to Revise!",
    `It's time to revise "${problemTitle}". Spaced repetition keeps you sharp!`,
    [
      { title: 'Revise Now' },
      { title: 'Skip' },
    ],
  );
  await recordNotification('revision_due', `Revision due: ${problemTitle}`);
}

/** Show upload success notification */
export async function showUploadSuccess(problemTitle: string, platform: string): Promise<void> {
  await showNotification(
    `upload_${Date.now()}`,
    "✅ Solution Uploaded!",
    `"${problemTitle}" from ${platform} has been pushed to your GitHub repository.`,
  );
  await recordNotification('upload_success', `Uploaded: ${problemTitle}`);
}

/** Show upload failed notification */
export async function showUploadFailed(problemTitle: string, error: string): Promise<void> {
  await showNotification(
    `upload_fail_${Date.now()}`,
    "❌ Upload Failed",
    `Failed to upload "${problemTitle}". Will retry automatically. Error: ${error}`,
    [{ title: 'Retry Now' }],
  );
  await recordNotification('upload_failed', `Upload failed: ${problemTitle}`);
}

/** Show goal reached notification */
export async function showGoalReached(goalType: string, count: number): Promise<void> {
  await showNotification(
    `goal_${goalType}`,
    "🎯 Goal Reached!",
    `Amazing! You've hit your ${goalType} goal of ${count} problems. You're on fire!`,
  );
  await recordNotification('goal_reached', `${goalType} goal reached: ${count} problems`);
}

/** Show welcome notification */
export async function showWelcome(): Promise<void> {
  await showNotification(
    'welcome',
    "🟢 Welcome to GreenDots!",
    "Your coding journey tracker is ready. Solve a problem on LeetCode, GFG, or HackerRank to get started!",
  );
  await recordNotification('welcome', 'Welcome to GreenDots!');
}

/** Save a notification record to IndexedDB */
async function recordNotification(type: NotificationType, message: string): Promise<void> {
  const record: NotificationRecord = {
    id: generateId(),
    type,
    title: type.replace(/_/g, ' '),
    message,
    createdAt: Date.now(),
  };
  await saveNotification(record).catch((err) =>
    logger.warn('Notifications', 'Failed to save notification record', err),
  );
}

/** Clear a specific notification */
export function clearNotification(notificationId: string): void {
  chrome.notifications.clear(NOTIFICATION_ID_PREFIX + notificationId);
}

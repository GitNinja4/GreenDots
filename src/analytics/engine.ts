/**
 * GreenDots – Analytics Engine
 * Computes all statistics, streaks, heatmaps, and goal progress.
 *
 * Data consistency rules:
 *  - "Total solved" and byDifficulty/byPlatform/byTopic count UNIQUE PROBLEMS.
 *  - dailyStats, heatmap, streak count UNIQUE PROBLEMS per day
 *    (deduplicated by problemId so retries don't inflate counts).
 *  - byLanguage counts all accepted submissions (each submission can be a
 *    different language — useful for tracking language diversity).
 *  - goalProgress counts unique problems per time window.
 */

import { format, subDays, parseISO, startOfWeek, startOfMonth } from 'date-fns';
import type { AnalyticsData, StreakData, DailyStat, GoalProgress, StreakMilestone } from '../types/analytics';
import type { Problem } from '../types/problem';
import type { Submission } from '../types/submission';
import type { AppSettings } from '../types/settings';
import { getAllProblems, getRecentSubmissions, kvGet, kvSet } from '../storage/database';

const ANALYTICS_CACHE_KEY = 'analytics_cache';
const CACHE_TTL_MS = 60 * 1000; // 1 minute (was 5 min — too stale for active sessions)

const STREAK_MILESTONES = [
  { days: 7,   label: '🔥 Week Warrior' },
  { days: 30,  label: '⚡ Monthly Grinder' },
  { days: 100, label: '💯 Century Club' },
  { days: 365, label: '🏆 Year Master' },
];

// ── Main compute ───────────────────────────────────────────────────────────

export async function computeAnalytics(): Promise<AnalyticsData> {
  const cached = await kvGet<{ data: AnalyticsData; computedAt: number }>(ANALYTICS_CACHE_KEY);
  if (cached && cached.data && Date.now() - cached.computedAt < CACHE_TTL_MS) {
    return cached.data;
  }

  const [problems, submissions] = await Promise.all([
    getAllProblems(),
    getRecentSubmissions(10000),
  ]);

  const acceptedSubmissions = submissions.filter((s) => s.status === 'accepted');

  // Deduplicated: one entry per unique problem, keeping the most recent submission
  const latestByProblem = deduplicateByProblem(acceptedSubmissions);

  const data: AnalyticsData = {
    // Unique problems only
    totalSolved: problems.length,
    byPlatform:  computeByPlatform(problems),
    byDifficulty: computeByDifficulty(problems),
    byTopic:     computeByTopic(problems),

    // Language uses all accepted submissions (each may use different language)
    byLanguage:  computeByLanguage(acceptedSubmissions),

    // Activity metrics use deduplicated list so retries don't inflate counts
    streak:      computeStreak(latestByProblem),
    heatmap:     computeHeatmap(latestByProblem),
    dailyStats:  computeDailyStats(latestByProblem),

    computedAt: Date.now(),
  };

  await kvSet(ANALYTICS_CACHE_KEY, { data, computedAt: Date.now() });
  return data;
}

export async function invalidateAnalyticsCache(): Promise<void> {
  await kvSet(ANALYTICS_CACHE_KEY, null);
}

// ── Deduplication helper ───────────────────────────────────────────────────

/**
 * Given all accepted submissions, return one per unique problemId —
 * specifically the most recent one. This ensures activity counts (heatmap,
 * daily stats, streak, goal progress) count *problems solved*, not *attempts*.
 */
function deduplicateByProblem(submissions: Submission[]): Submission[] {
  const map = new Map<string, Submission>();
  for (const s of submissions) {
    const existing = map.get(s.problemId);
    // Keep the most recent submission for each problem
    if (!existing || s.submittedAt > existing.submittedAt) {
      map.set(s.problemId, s);
    }
  }
  return Array.from(map.values());
}

// ── Per-problem aggregators (use Problems array for consistency) ───────────

function computeByPlatform(problems: Problem[]): AnalyticsData['byPlatform'] {
  const result: Record<string, number> = {};
  for (const p of problems) {
    result[p.platform] = (result[p.platform] || 0) + 1;
  }
  return result as AnalyticsData['byPlatform'];
}

function computeByDifficulty(problems: Problem[]): AnalyticsData['byDifficulty'] {
  return {
    easy:    problems.filter((p) => p.difficulty === 'easy').length,
    medium:  problems.filter((p) => p.difficulty === 'medium').length,
    hard:    problems.filter((p) => p.difficulty === 'hard').length,
    unknown: problems.filter((p) => p.difficulty === 'unknown').length,
  };
}

function computeByTopic(problems: Problem[]): Record<string, number> {
  const result: Record<string, number> = {};
  for (const p of problems) {
    for (const topic of p.topics) {
      result[topic] = (result[topic] || 0) + 1;
    }
  }
  return result;
}

// ── Submission aggregators ─────────────────────────────────────────────────

function computeByLanguage(submissions: Submission[]): AnalyticsData['byLanguage'] {
  const result: Record<string, number> = {};
  for (const s of submissions) {
    if (s.language && s.language !== 'unknown') {
      result[s.language] = (result[s.language] || 0) + 1;
    }
  }
  return result as AnalyticsData['byLanguage'];
}

/** Uses deduplicated submissions so each problem counts once per day */
function computeStreak(dedupedSubmissions: Submission[]): StreakData {
  if (dedupedSubmissions.length === 0) {
    return { current: 0, longest: 0, totalActiveDays: 0, milestonesAchieved: [] };
  }

  const activeDates = new Set<string>();
  for (const s of dedupedSubmissions) {
    activeDates.add(format(s.submittedAt, 'yyyy-MM-dd'));
  }

  const sortedDates = Array.from(activeDates).sort();
  const today     = format(Date.now(), 'yyyy-MM-dd');
  const yesterday = format(subDays(Date.now(), 1), 'yyyy-MM-dd');

  let currentStreak = 0;
  let checkDate = today;

  if (activeDates.has(today) || activeDates.has(yesterday)) {
    checkDate = activeDates.has(today) ? today : yesterday;
    let cursor = new Date(checkDate);
    while (activeDates.has(format(cursor, 'yyyy-MM-dd'))) {
      currentStreak++;
      cursor = subDays(cursor, 1);
    }
  }

  let longestStreak = 0;
  let tempStreak = 1;
  for (let i = 1; i < sortedDates.length; i++) {
    const prev = parseISO(sortedDates[i - 1]);
    const curr = parseISO(sortedDates[i]);
    const diffDays = (curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays === 1) {
      tempStreak++;
    } else {
      longestStreak = Math.max(longestStreak, tempStreak);
      tempStreak = 1;
    }
  }
  longestStreak = Math.max(longestStreak, tempStreak, currentStreak);

  const streakStartDate = currentStreak > 0
    ? format(subDays(new Date(checkDate), currentStreak - 1), 'yyyy-MM-dd')
    : undefined;

  const milestonesAchieved: StreakMilestone[] = STREAK_MILESTONES
    .filter((m) => longestStreak >= m.days)
    .map((m) => ({ days: m.days, label: m.label, achievedAt: Date.now() }));

  return {
    current: currentStreak,
    longest: longestStreak,
    streakStartDate,
    lastActiveDate: sortedDates[sortedDates.length - 1],
    totalActiveDays: activeDates.size,
    milestonesAchieved,
  };
}

/** Uses deduplicated submissions — heatmap shows problems solved, not attempts */
function computeHeatmap(dedupedSubmissions: Submission[]): Record<string, number> {
  const heatmap: Record<string, number> = {};
  const cutoff = subDays(Date.now(), 365).getTime();
  for (const s of dedupedSubmissions) {
    if (s.submittedAt < cutoff) continue;
    const dateKey = format(s.submittedAt, 'yyyy-MM-dd');
    heatmap[dateKey] = (heatmap[dateKey] || 0) + 1;
  }
  return heatmap;
}

/**
 * Daily stats using deduplicated submissions.
 * Each problem counts once per day even if submitted multiple times.
 * Difficulty comes from the submission record (consistent with donut chart).
 */
function computeDailyStats(dedupedSubmissions: Submission[]): DailyStat[] {
  const statsMap = new Map<string, DailyStat>();
  const cutoff = subDays(Date.now(), 90).getTime();

  for (const s of dedupedSubmissions) {
    if (s.submittedAt < cutoff) continue;
    const dateKey = format(s.submittedAt, 'yyyy-MM-dd');
    if (!statsMap.has(dateKey)) {
      statsMap.set(dateKey, { date: dateKey, count: 0, easy: 0, medium: 0, hard: 0 });
    }
    const stat = statsMap.get(dateKey)!;
    stat.count++;
    if (s.difficulty === 'easy')   stat.easy++;
    else if (s.difficulty === 'medium') stat.medium++;
    else if (s.difficulty === 'hard')   stat.hard++;
  }

  return Array.from(statsMap.values()).sort((a, b) => a.date.localeCompare(b.date));
}

// ── Goal progress ──────────────────────────────────────────────────────────

/**
 * Count unique problems solved in each time window.
 * Uses deduplication so retries don't inflate the count.
 */
export async function computeGoalProgress(settings: AppSettings): Promise<GoalProgress> {
  const submissions = await getRecentSubmissions(10000);
  const accepted = submissions.filter((s) => s.status === 'accepted');
  const deduped  = deduplicateByProblem(accepted);

  const now        = Date.now();
  const todayStr   = format(now, 'yyyy-MM-dd');
  const weekStart  = startOfWeek(now, { weekStartsOn: 1 }).getTime();
  const monthStart = startOfMonth(now).getTime();
  const yearStart  = new Date(new Date().getFullYear(), 0, 1).getTime();

  const todayCount  = deduped.filter((s) => format(s.submittedAt, 'yyyy-MM-dd') === todayStr).length;
  const weekCount   = deduped.filter((s) => s.submittedAt >= weekStart).length;
  const monthCount  = deduped.filter((s) => s.submittedAt >= monthStart).length;
  const yearCount   = deduped.filter((s) => s.submittedAt >= yearStart).length;

  const { goals } = settings;
  return {
    goals,
    todayCount,
    weekCount,
    monthCount,
    yearCount,
    dailyPercent:   Math.min(100, Math.round((todayCount  / goals.daily)   * 100)),
    weeklyPercent:  Math.min(100, Math.round((weekCount   / goals.weekly)  * 100)),
    monthlyPercent: Math.min(100, Math.round((monthCount  / goals.monthly) * 100)),
  };
}

// ── Daily reminder check ───────────────────────────────────────────────────

export async function shouldShowDailyReminder(reminderTimeStr: string): Promise<boolean> {
  const submissions = await getRecentSubmissions(50);
  const today = format(Date.now(), 'yyyy-MM-dd');
  const solvedToday = submissions.some(
    (s) => s.status === 'accepted' && format(s.submittedAt, 'yyyy-MM-dd') === today,
  );
  if (solvedToday) return false;

  const [hours, minutes] = reminderTimeStr.split(':').map(Number);
  const reminderTime = new Date();
  reminderTime.setHours(hours, minutes, 0, 0);
  return Date.now() >= reminderTime.getTime();
}

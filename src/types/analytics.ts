/**
 * Analytics and statistics type definitions.
 */

import type { PlatformId, Difficulty, Language } from './platform';

/** Aggregated analytics data */
export interface AnalyticsData {
  /** Total problems solved (unique) */
  totalSolved: number;
  /** Problems solved per platform */
  byPlatform: Record<PlatformId, number>;
  /** Problems solved per difficulty */
  byDifficulty: Record<Difficulty, number>;
  /** Problems solved per language */
  byLanguage: Partial<Record<Language, number>>;
  /** Problems solved per topic */
  byTopic: Record<string, number>;
  /** Streak information */
  streak: StreakData;
  /** Daily activity heatmap (date string → count) */
  heatmap: Record<string, number>;
  /** Daily stats for time-series charts */
  dailyStats: DailyStat[];
  /** Last computed at */
  computedAt: number;
}

/** Streak tracking data */
export interface StreakData {
  /** Current active streak (days) */
  current: number;
  /** Longest ever streak (days) */
  longest: number;
  /** Date streak started */
  streakStartDate?: string;
  /** Last activity date (YYYY-MM-DD) */
  lastActiveDate?: string;
  /** Total active days */
  totalActiveDays: number;
  /** Milestones achieved */
  milestonesAchieved: StreakMilestone[];
}

/** Streak milestone */
export interface StreakMilestone {
  days: number;
  achievedAt: number;
  label: string;
}

/** Daily stats entry */
export interface DailyStat {
  /** Date string YYYY-MM-DD */
  date: string;
  /** Problems solved that day */
  count: number;
  /** Easy count */
  easy: number;
  /** Medium count */
  medium: number;
  /** Hard count */
  hard: number;
}

/** Goal configuration */
export interface GoalConfig {
  /** Daily target (problems/day) */
  daily: number;
  /** Weekly target */
  weekly: number;
  /** Monthly target */
  monthly: number;
}

/** Goal progress */
export interface GoalProgress {
  /** Goal config */
  goals: GoalConfig;
  /** Today's count */
  todayCount: number;
  /** This week's count */
  weekCount: number;
  /** This month's count */
  monthCount: number;
  /** This year's count */
  yearCount: number;
  /** Daily completion % */
  dailyPercent: number;
  /** Weekly completion % */
  weeklyPercent: number;
  /** Monthly completion % */
  monthlyPercent: number;
}

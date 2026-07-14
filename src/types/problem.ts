/**
 * Problem and submission type definitions.
 */

import type { PlatformId, Difficulty, DsaTopic } from './platform';

/** Core problem entity stored in local DB */
export interface Problem {
  /** Unique local ID (platform:slug) */
  id: string;
  /** Problem title */
  title: string;
  /** URL slug */
  slug: string;
  /** Source platform */
  platform: PlatformId;
  /** Problem URL */
  url: string;
  /** Difficulty level */
  difficulty: Difficulty;
  /** Problem number/ID on the platform */
  platformProblemId?: string;
  /** Associated topics/tags */
  topics: DsaTopic[];
  /** Problem statement (if extractable) */
  description?: string;
  /** Company associations */
  companies?: string[];
  /** Acceptance rate (0-100) */
  acceptanceRate?: number;
  /** Timestamp first solved */
  firstSolvedAt: number;
  /** Timestamp last solved */
  lastSolvedAt: number;
  /** Number of accepted submissions */
  submissionCount: number;
  /** Personal notes */
  notes?: string;
  /** Whether problem is bookmarked */
  bookmarked: boolean;
  /** Bookmark collection names */
  bookmarkCollections: string[];
  /** Custom user tags */
  customTags: string[];
  /** Whether synced to GitHub */
  githubSynced: boolean;
  /** GitHub commit SHA of last sync */
  githubCommitSha?: string;
  /** GitHub file path */
  githubPath?: string;
  /** Spaced-repetition revision schedule */
  revisionSchedule?: RevisionSchedule;
}

/** Spaced repetition revision schedule for a problem */
export interface RevisionSchedule {
  /** Interval index (0=1d, 1=3d, 2=7d, 3=15d, 4=30d, 5=90d, 6=365d) */
  intervalIndex: number;
  /** Next revision due date (timestamp) */
  nextRevisionAt: number;
  /** Total revisions completed */
  revisionsCompleted: number;
  /** Last revision date */
  lastRevisedAt?: number;
  /** Ease factor (SM-2 algorithm) */
  easeFactor: number;
}

/** Revision interval days (spaced repetition) */
export const REVISION_INTERVALS = [1, 3, 7, 15, 30, 90, 365] as const;

/** Bookmark collections */
export const DEFAULT_BOOKMARK_COLLECTIONS = [
  'favorites',
  'must-revise',
  'interview-prep',
  'important',
] as const;

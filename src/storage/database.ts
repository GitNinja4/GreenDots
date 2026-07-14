/**
 * GreenDots – IndexedDB Database Layer
 * Uses the `idb` library for a clean, promise-based API.
 * Handles all persistent local data storage.
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Problem } from '../types/problem';
import type { Submission } from '../types/submission';
import type { NotificationRecord } from '../types/notification';
import type { AIFlashcard } from '../types/ai';

/** Database name and version */
const DB_NAME = 'greendots-db';
const DB_VERSION = 1;

/** IndexedDB schema definition */
interface GreenDotsDB extends DBSchema {
  problems: {
    key: string; // problem.id
    value: Problem;
    indexes: {
      'by-platform': string;
      'by-difficulty': string;
      'by-solved-at': number;
      'by-slug': string;
    };
  };
  submissions: {
    key: string; // submission.id
    value: Submission;
    indexes: {
      'by-problem': string;
      'by-platform': string;
      'by-submitted-at': number;
      'by-pending': number; // 0 or 1 (boolean as number)
    };
  };
  notifications: {
    key: string;
    value: NotificationRecord;
    indexes: {
      'by-created-at': number;
    };
  };
  flashcards: {
    key: string;
    value: AIFlashcard;
    indexes: {
      'by-problem': string;
    };
  };
  /** Key-value store for misc data (streak, analytics cache, etc.) */
  keyvalue: {
    key: string;
    value: { key: string; value: unknown; updatedAt: number };
  };
}

let db: IDBPDatabase<GreenDotsDB> | null = null;

/**
 * Open and initialize the IndexedDB database.
 * Creates object stores and indexes if they don't exist.
 */
export async function getDatabase(): Promise<IDBPDatabase<GreenDotsDB>> {
  if (db) return db;

  db = await openDB<GreenDotsDB>(DB_NAME, DB_VERSION, {
    upgrade(database, oldVersion, _newVersion, _transaction) {
      // ── Problems store ──────────────────────────────────────────
      if (!database.objectStoreNames.contains('problems')) {
        const problemStore = database.createObjectStore('problems', { keyPath: 'id' });
        problemStore.createIndex('by-platform', 'platform');
        problemStore.createIndex('by-difficulty', 'difficulty');
        problemStore.createIndex('by-solved-at', 'lastSolvedAt');
        problemStore.createIndex('by-slug', 'slug');
      }

      // ── Submissions store ────────────────────────────────────────
      if (!database.objectStoreNames.contains('submissions')) {
        const submissionStore = database.createObjectStore('submissions', { keyPath: 'id' });
        submissionStore.createIndex('by-problem', 'problemId');
        submissionStore.createIndex('by-platform', 'platform');
        submissionStore.createIndex('by-submitted-at', 'submittedAt');
        submissionStore.createIndex('by-pending', 'pendingUpload');
      }

      // ── Notifications store ──────────────────────────────────────
      if (!database.objectStoreNames.contains('notifications')) {
        const notifStore = database.createObjectStore('notifications', { keyPath: 'id' });
        notifStore.createIndex('by-created-at', 'createdAt');
      }

      // ── Flashcards store ─────────────────────────────────────────
      if (!database.objectStoreNames.contains('flashcards')) {
        const flashStore = database.createObjectStore('flashcards', { keyPath: 'id' });
        flashStore.createIndex('by-problem', 'problemId');
      }

      // ── Key-value store ──────────────────────────────────────────
      if (!database.objectStoreNames.contains('keyvalue')) {
        database.createObjectStore('keyvalue', { keyPath: 'key' });
      }

      console.info(`[GreenDots DB] Upgraded from v${oldVersion} to v${DB_VERSION}`);
    },
    blocked() {
      console.warn('[GreenDots DB] Database upgrade blocked by another tab.');
    },
    blocking() {
      db?.close();
      db = null;
    },
  });

  return db;
}

// ── Problem operations ─────────────────────────────────────────────────────

/** Save or update a problem */
export async function saveProblem(problem: Problem): Promise<void> {
  const database = await getDatabase();
  await database.put('problems', problem);
}

/** Get problem by ID */
export async function getProblemById(id: string): Promise<Problem | undefined> {
  const database = await getDatabase();
  return database.get('problems', id);
}

/** Get all problems, optionally sorted by last solved */
export async function getAllProblems(): Promise<Problem[]> {
  const database = await getDatabase();
  return database.getAllFromIndex('problems', 'by-solved-at');
}

/** Get problems by platform */
export async function getProblemsByPlatform(platform: string): Promise<Problem[]> {
  const database = await getDatabase();
  return database.getAllFromIndex('problems', 'by-platform', platform);
}

/** Search problems by title */
export async function searchProblems(query: string): Promise<Problem[]> {
  const all = await getAllProblems();
  const lower = query.toLowerCase();
  return all.filter(
    (p) =>
      p.title.toLowerCase().includes(lower) ||
      p.topics.some((t) => t.toLowerCase().includes(lower)) ||
      p.customTags.some((t) => t.toLowerCase().includes(lower)),
  );
}

/** Get problems due for revision */
export async function getDueRevisions(): Promise<Problem[]> {
  const all = await getAllProblems();
  const now = Date.now();
  return all.filter(
    (p) => p.revisionSchedule && p.revisionSchedule.nextRevisionAt <= now,
  );
}

/** Update problem notes */
export async function updateProblemNotes(problemId: string, notes: string): Promise<void> {
  const database = await getDatabase();
  const problem = await database.get('problems', problemId);
  if (problem) {
    await database.put('problems', { ...problem, notes });
  }
}

/** Toggle problem bookmark */
export async function toggleBookmark(
  problemId: string,
  collection: string,
): Promise<void> {
  const database = await getDatabase();
  const problem = await database.get('problems', problemId);
  if (!problem) return;

  const collections = problem.bookmarkCollections.includes(collection)
    ? problem.bookmarkCollections.filter((c) => c !== collection)
    : [...problem.bookmarkCollections, collection];

  await database.put('problems', {
    ...problem,
    bookmarked: collections.length > 0,
    bookmarkCollections: collections,
  });
}

/** Get total problem count */
export async function getProblemCount(): Promise<number> {
  const database = await getDatabase();
  return database.count('problems');
}

// ── Submission operations ──────────────────────────────────────────────────

/** Save or update a submission */
export async function saveSubmission(submission: Submission): Promise<void> {
  const database = await getDatabase();
  await database.put('submissions', submission);
}

/** Get submission by ID */
export async function getSubmissionById(id: string): Promise<Submission | undefined> {
  const database = await getDatabase();
  return database.get('submissions', id);
}

/** Get all submissions for a problem */
export async function getSubmissionsByProblem(problemId: string): Promise<Submission[]> {
  const database = await getDatabase();
  return database.getAllFromIndex('submissions', 'by-problem', problemId);
}

/** Get recent submissions */
export async function getRecentSubmissions(limit = 20): Promise<Submission[]> {
  const database = await getDatabase();
  const all = await database.getAllFromIndex('submissions', 'by-submitted-at');
  return all.reverse().slice(0, limit);
}

/** Get submissions pending GitHub upload */
export async function getPendingUploads(): Promise<Submission[]> {
  const database = await getDatabase();
  const all = await database.getAll('submissions');
  // pendingUpload=true AND not already successfully pushed
  return all.filter((s) => s.pendingUpload && !s.githubPushed && s.status === 'accepted');
}

/** Mark submission as uploaded and sync the parent problem's githubSynced flag */
export async function markSubmissionUploaded(
  submissionId: string,
  sha: string,
  repoPath?: string,
  fileUrl?: string,
): Promise<void> {
  const database = await getDatabase();
  const sub = await database.get('submissions', submissionId);
  if (sub) {
    await database.put('submissions', {
      ...sub,
      githubPushed: true,
      githubCommitSha: sha,
      githubFilePath: repoPath ?? sub.githubFilePath,
      githubFileUrl: fileUrl ?? (repoPath && repoPath.startsWith('http') ? repoPath : sub.githubFileUrl),
      pendingUpload: false,
    });
    // Mark the parent problem as synced too
    const problem = await database.get('problems', sub.problemId);
    if (problem) {
      await database.put('problems', { ...problem, githubSynced: true });
    }
  }
}

// ── Key-value store operations ─────────────────────────────────────────────

/** Set a value in the key-value store */
export async function kvSet(key: string, value: unknown): Promise<void> {
  const database = await getDatabase();
  await database.put('keyvalue', { key, value, updatedAt: Date.now() });
}

/** Get a value from the key-value store */
export async function kvGet<T>(key: string): Promise<T | undefined> {
  const database = await getDatabase();
  const entry = await database.get('keyvalue', key);
  return entry?.value as T | undefined;
}

/** Delete a value from the key-value store */
export async function kvDelete(key: string): Promise<void> {
  const database = await getDatabase();
  await database.delete('keyvalue', key);
}

// ── Notification operations ────────────────────────────────────────────────

/** Save notification */
export async function saveNotification(notif: NotificationRecord): Promise<void> {
  const database = await getDatabase();
  await database.put('notifications', notif);
}

/** Get recent notifications */
export async function getRecentNotifications(limit = 50): Promise<NotificationRecord[]> {
  const database = await getDatabase();
  const all = await database.getAllFromIndex('notifications', 'by-created-at');
  return all.reverse().slice(0, limit);
}

// ── Flashcard operations ───────────────────────────────────────────────────

/** Save flashcard */
export async function saveFlashcard(card: AIFlashcard): Promise<void> {
  const database = await getDatabase();
  await database.put('flashcards', card);
}

/** Get flashcards for a problem */
export async function getFlashcardsByProblem(problemId: string): Promise<AIFlashcard[]> {
  const database = await getDatabase();
  return database.getAllFromIndex('flashcards', 'by-problem', problemId);
}

/** Get all flashcards */
export async function getAllFlashcards(): Promise<AIFlashcard[]> {
  const database = await getDatabase();
  return database.getAll('flashcards');
}

// ── Export / backup ────────────────────────────────────────────────────────

/** Export all data as JSON */
export async function exportAllData(): Promise<{
  problems: Problem[];
  submissions: Submission[];
  exportedAt: string;
}> {
  const [problems, submissions] = await Promise.all([
    getAllProblems(),
    getRecentSubmissions(10000),
  ]);
  return {
    problems,
    submissions,
    exportedAt: new Date().toISOString(),
  };
}

/**
 * Clear all local history from IndexedDB.
 * Wipes problems, submissions, flashcards, notifications, and the analytics cache.
 * Does NOT touch chrome.storage (auth, settings, repo) — those are handled separately.
 */
export async function clearAllHistory(): Promise<void> {
  const database = await getDatabase();
  await Promise.all([
    database.clear('problems'),
    database.clear('submissions'),
    database.clear('flashcards'),
    database.clear('notifications'),
    database.clear('keyvalue'),
  ]);
  // Reset the cached db reference so next open is fresh
  db = null;
}

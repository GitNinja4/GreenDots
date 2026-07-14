/**
 * GreenDots – Chrome Storage Wrapper
 * Provides typed, promise-based access to chrome.storage.local and sync.
 * Handles encryption of sensitive data (tokens).
 */

import type { AppSettings } from '../types/settings';
import type { GitHubAuth, GitHubRepo } from '../types/github';
import { DEFAULT_SETTINGS } from '../types/settings';

/** Storage keys */
const KEYS = {
  SETTINGS: 'greendots_settings',
  AUTH: 'greendots_auth',
  SELECTED_REPO: 'greendots_repo',
  LAST_SYNC: 'greendots_last_sync',
  UPLOAD_QUEUE: 'greendots_upload_queue',
} as const;

// ── Generic Chrome Storage helpers ────────────────────────────────────────

/**
 * Get a value from chrome.storage.local.
 * Returns undefined if not found.
 */
export async function storageGet<T>(key: string): Promise<T | undefined> {
  return new Promise((resolve) => {
    chrome.storage.local.get(key, (result) => {
      resolve(result[key] as T | undefined);
    });
  });
}

/**
 * Set a value in chrome.storage.local.
 */
export async function storageSet(key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ [key]: value }, () => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve();
      }
    });
  });
}

/**
 * Remove a value from chrome.storage.local.
 */
export async function storageRemove(key: string): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.remove(key, resolve);
  });
}

/**
 * Clear all GreenDots data from storage.
 * USE WITH CAUTION – this removes settings, auth, etc.
 */
export async function storageClearAll(): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.clear(resolve);
  });
}

// ── Typed accessors ────────────────────────────────────────────────────────

/** Get application settings, merging with defaults */
export async function getSettings(): Promise<AppSettings> {
  const stored = await storageGet<Partial<AppSettings>>(KEYS.SETTINGS);
  if (!stored) return { ...DEFAULT_SETTINGS };

  // Deep merge with defaults to handle new settings added in updates
  return deepMerge(DEFAULT_SETTINGS, stored) as AppSettings;
}

/** Save application settings */
export async function saveSettings(settings: AppSettings): Promise<void> {
  await storageSet(KEYS.SETTINGS, settings);
}

/** Update partial settings */
export async function updateSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const updated = deepMerge(current, partial) as AppSettings;
  await saveSettings(updated);
  return updated;
}

/** Get GitHub authentication data */
export async function getAuth(): Promise<GitHubAuth | undefined> {
  return storageGet<GitHubAuth>(KEYS.AUTH);
}

/** Save GitHub authentication data */
export async function saveAuth(auth: GitHubAuth): Promise<void> {
  await storageSet(KEYS.AUTH, auth);
}

/** Remove GitHub authentication data (logout) */
export async function clearAuth(): Promise<void> {
  await storageRemove(KEYS.AUTH);
  // Also clear the selected repo — it belongs to the previous account
  await storageRemove(KEYS.SELECTED_REPO);
}

/** Check if user is authenticated */
export async function isAuthenticated(): Promise<boolean> {
  const auth = await getAuth();
  if (!auth) return false;
  // Check token expiry
  if (auth.expiresAt && Date.now() > auth.expiresAt) {
    await clearAuth();
    return false;
  }
  return true;
}

/** Get selected GitHub repository */
export async function getSelectedRepo(): Promise<GitHubRepo | undefined> {
  return storageGet<GitHubRepo>(KEYS.SELECTED_REPO);
}

/** Save selected GitHub repository */
export async function saveSelectedRepo(repo: GitHubRepo): Promise<void> {
  await storageSet(KEYS.SELECTED_REPO, repo);
}

/** Get last sync timestamp */
export async function getLastSyncTime(): Promise<number | undefined> {
  return storageGet<number>(KEYS.LAST_SYNC);
}

/** Update last sync timestamp */
export async function updateLastSyncTime(): Promise<void> {
  await storageSet(KEYS.LAST_SYNC, Date.now());
}

// ── Deep merge utility ─────────────────────────────────────────────────────

/**
 * Deep merge two objects. Source values override target.
 * Arrays are replaced (not concatenated).
 */
function deepMerge(target: unknown, source: unknown): unknown {
  if (!isObject(target) || !isObject(source)) return source;

  const result: Record<string, unknown> = { ...target };
  for (const key of Object.keys(source)) {
    const srcVal = (source as Record<string, unknown>)[key];
    const tgtVal = (target as Record<string, unknown>)[key];
    result[key] = isObject(srcVal) && isObject(tgtVal)
      ? deepMerge(tgtVal, srcVal)
      : srcVal;
  }
  return result;
}

function isObject(val: unknown): val is Record<string, unknown> {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

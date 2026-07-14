/**
 * Application settings type definitions.
 */

import type { GoalConfig } from './analytics';
import type { PlatformId } from './platform';

/** App theme */
export type Theme = 'dark' | 'light' | 'system';

/** AI provider */
export type AIProvider = 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'none';

/** Export format */
export type ExportFormat = 'json' | 'csv' | 'markdown' | 'pdf';

/** Application settings stored in Chrome Storage */
export interface AppSettings {
  /** GitHub repo settings */
  github: {
    /** Selected repository full name (owner/repo) */
    repoFullName?: string;
    /** Root folder in repo */
    rootFolder: string;
    /** Auto push on acceptance */
    autoPush: boolean;
    /** Auto sync interval in minutes (0 = off) */
    syncIntervalMinutes: number;
  };
  /** Reminder settings */
  reminders: {
    /** Enable reminders */
    enabled: boolean;
    /** Reminder time (HH:MM) */
    time: string;
    /** Enable weekend reminders */
    weekendEnabled: boolean;
    /** Snooze duration in minutes */
    snoozeDurationMinutes: number;
  };
  /** Goal settings */
  goals: GoalConfig;
  /** UI theme */
  theme: Theme;
  /** AI provider settings */
  ai: {
    provider: AIProvider;
    apiKey?: string;
    model?: string;
    endpoint?: string; // For Ollama
  };
  /** Notification preferences */
  notifications: {
    enabled: boolean;
    onAcceptance: boolean;
    onStreak: boolean;
    onRevisionDue: boolean;
    onMilestone: boolean;
  };
  /** Enabled platforms */
  enabledPlatforms: PlatformId[];
  /** Privacy */
  privacy: {
    /** Anonymize in analytics */
    anonymizeData: boolean;
    /** Share analytics (future) */
    shareAnalytics: boolean;
  };
  /** Export preferences */
  export: {
    defaultFormat: ExportFormat;
    includeCode: boolean;
    includeNotes: boolean;
  };
  /** Onboarding completed */
  onboardingCompleted: boolean;
  /** App version when settings were last updated */
  version: string;
}

/** Default application settings */
export const DEFAULT_SETTINGS: AppSettings = {
  github: {
    rootFolder: 'DSA-Solutions',
    autoPush: true,
    syncIntervalMinutes: 0,
  },
  reminders: {
    enabled: true,
    time: '19:00',
    weekendEnabled: true,
    snoozeDurationMinutes: 30,
  },
  goals: {
    daily: 2,
    weekly: 10,
    monthly: 40,
  },
  theme: 'dark',
  ai: {
    provider: 'none',
  },
  notifications: {
    enabled: true,
    onAcceptance: true,
    onStreak: true,
    onRevisionDue: true,
    onMilestone: true,
  },
  enabledPlatforms: ['leetcode', 'geeksforgeeks', 'hackerrank'],
  privacy: {
    anonymizeData: false,
    shareAnalytics: false,
  },
  export: {
    defaultFormat: 'json',
    includeCode: true,
    includeNotes: true,
  },
  onboardingCompleted: false,
  version: '1.0.0',
};

/**
 * Chrome Extension message passing type definitions.
 * Strongly typed messages between background, content, and popup.
 */

import type { SubmissionDetectedPayload } from './submission';
import type { AppSettings } from './settings';
import type { AIRequest } from './ai';

/** All message types */
export type MessageType =
  | 'SUBMISSION_DETECTED'
  | 'TRIGGER_SYNC'
  | 'GET_AUTH_STATUS'
  | 'START_GITHUB_AUTH'
  | 'GITHUB_AUTH_CALLBACK'
  | 'LOGOUT'
  | 'GET_SETTINGS'
  | 'UPDATE_SETTINGS'
  | 'GET_ANALYTICS'
  | 'GET_SUBMISSIONS'
  | 'GET_PROBLEMS'
  | 'AI_REQUEST'
  | 'OPEN_DASHBOARD'
  | 'GET_UPLOAD_QUEUE'
  | 'RETRY_FAILED_UPLOADS'
  | 'MARK_REVISION_DONE'
  | 'GET_DUE_REVISIONS'
  | 'EXPORT_DATA'
  | 'CLEAR_HISTORY';

/** Base message interface */
interface BaseMessage<T extends MessageType, P = undefined> {
  type: T;
  payload?: P;
}

/** Submission detected by content script */
export type SubmissionDetectedMessage = BaseMessage<'SUBMISSION_DETECTED', SubmissionDetectedPayload>;

/** Trigger manual sync */
export type TriggerSyncMessage = BaseMessage<'TRIGGER_SYNC'>;

/** Auth status request */
export type GetAuthStatusMessage = BaseMessage<'GET_AUTH_STATUS'>;

/** Start GitHub OAuth flow */
export type StartGitHubAuthMessage = BaseMessage<'START_GITHUB_AUTH'>;

/** GitHub OAuth callback */
export type GitHubAuthCallbackMessage = BaseMessage<'GITHUB_AUTH_CALLBACK', { code: string; state: string }>;

/** Logout */
export type LogoutMessage = BaseMessage<'LOGOUT'>;

/** Get settings */
export type GetSettingsMessage = BaseMessage<'GET_SETTINGS'>;

/** Update settings */
export type UpdateSettingsMessage = BaseMessage<'UPDATE_SETTINGS', Partial<AppSettings>>;

/** Get analytics */
export type GetAnalyticsMessage = BaseMessage<'GET_ANALYTICS'>;

/** Get submissions */
export type GetSubmissionsMessage = BaseMessage<'GET_SUBMISSIONS', { limit?: number; offset?: number }>;

/** Get problems */
export type GetProblemsMessage = BaseMessage<'GET_PROBLEMS', { query?: string; platform?: string; difficulty?: string }>;

/** AI request */
export type AIRequestMessage = BaseMessage<'AI_REQUEST', AIRequest>;

/** Open dashboard */
export type OpenDashboardMessage = BaseMessage<'OPEN_DASHBOARD'>;

/** Get upload queue */
export type GetUploadQueueMessage = BaseMessage<'GET_UPLOAD_QUEUE'>;

/** Retry failed uploads */
export type RetryFailedUploadsMessage = BaseMessage<'RETRY_FAILED_UPLOADS'>;

/** Mark revision as done */
export type MarkRevisionDoneMessage = BaseMessage<'MARK_REVISION_DONE', { problemId: string }>;

/** Get due revisions */
export type GetDueRevisionsMessage = BaseMessage<'GET_DUE_REVISIONS'>;

/** Export data */
export type ExportDataMessage = BaseMessage<'EXPORT_DATA', { format: string }>;

/** Clear all local history (keeps auth/settings) */
export type ClearHistoryMessage = BaseMessage<'CLEAR_HISTORY', { keepAuth?: boolean }>;

/** Union of all messages */
export type ExtensionMessage =
  | SubmissionDetectedMessage
  | TriggerSyncMessage
  | GetAuthStatusMessage
  | StartGitHubAuthMessage
  | GitHubAuthCallbackMessage
  | LogoutMessage
  | GetSettingsMessage
  | UpdateSettingsMessage
  | GetAnalyticsMessage
  | GetSubmissionsMessage
  | GetProblemsMessage
  | AIRequestMessage
  | OpenDashboardMessage
  | GetUploadQueueMessage
  | RetryFailedUploadsMessage
  | MarkRevisionDoneMessage
  | GetDueRevisionsMessage
  | ExportDataMessage
  | ClearHistoryMessage;

/** Generic message response */
export interface MessageResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

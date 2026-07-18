/**
 * Submission type definitions.
 * Represents individual solution submissions.
 */

import type { PlatformId, Difficulty, Language, DsaTopic } from './platform';

/** Status of a submission */
export type SubmissionStatus = 'accepted' | 'wrong_answer' | 'tle' | 'mle' | 'runtime_error' | 'compile_error' | 'pending';

/** A single submission extracted from a platform */
export interface Submission {
  /** Unique submission ID (platform:submissionId) */
  id: string;
  /** Platform submission ID */
  platformSubmissionId: string;
  /** Related problem local ID */
  problemId: string;
  /** Problem title */
  problemTitle: string;
  /** Problem number/ID on the platform */
  platformProblemId?: string;
  /** Problem slug */
  problemSlug: string;
  /** Problem URL */
  problemUrl: string;
  /** Source platform */
  platform: PlatformId;
  /** Submission status */
  status: SubmissionStatus;
  /** Programming language */
  language: Language;
  /** Submitted source code */
  code: string;
  /** Submission timestamp */
  submittedAt: number;
  /** Runtime in ms */
  runtime?: string;
  /** Memory usage in MB */
  memory?: string;
  /** Runtime percentile */
  runtimePercentile?: number;
  /** Memory percentile */
  memoryPercentile?: number;
  /** Time complexity (if available or AI-estimated) */
  timeComplexity?: string;
  /** Space complexity (if available or AI-estimated) */
  spaceComplexity?: string;
  /** Problem difficulty */
  difficulty: Difficulty;
  /** Topics */
  topics: DsaTopic[];
  /** Whether pushed to GitHub */
  githubPushed: boolean;
  /** GitHub commit SHA */
  githubCommitSha?: string;
  /** GitHub file path */
  githubFilePath?: string;
  /** Full GitHub web URL to the file (https://github.com/owner/repo/blob/branch/...) */
  githubFileUrl?: string;
  /** Whether in offline upload queue */
  pendingUpload: boolean;
  /** Number of upload retry attempts */
  uploadRetries: number;
}

/** Payload sent from content script to background */
export interface SubmissionDetectedPayload {
  platform: PlatformId;
  submission: Omit<Submission, 'id' | 'githubPushed' | 'githubCommitSha' | 'githubFilePath' | 'pendingUpload' | 'uploadRetries'>;
}

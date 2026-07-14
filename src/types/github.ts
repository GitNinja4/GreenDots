/**
 * GitHub integration type definitions.
 */

/** GitHub authentication state */
export interface GitHubAuth {
  /** OAuth access token (encrypted in storage) */
  accessToken: string;
  /** GitHub username */
  username: string;
  /** GitHub user display name */
  displayName: string;
  /** GitHub avatar URL */
  avatarUrl: string;
  /** GitHub user email */
  email?: string;
  /** Scopes granted */
  scopes: string[];
  /** Token expiry timestamp (null = no expiry) */
  expiresAt?: number;
  /** When the token was obtained */
  authorizedAt: number;
}

/** GitHub repository info */
export interface GitHubRepo {
  /** Owner username */
  owner: string;
  /** Repository name */
  name: string;
  /** Full repo path owner/name */
  fullName: string;
  /** Default branch */
  defaultBranch: string;
  /** Whether repo is private */
  isPrivate: boolean;
  /** Repository description */
  description?: string;
  /** Repository URL */
  htmlUrl: string;
}

/** GitHub commit result */
export interface GitHubCommitResult {
  sha: string;
  message: string;
  url: string;
  timestamp: number;
}

/** File content to commit to GitHub */
export interface GitHubFileContent {
  /** File path in repo (e.g., DSA-Solutions/LeetCode/Arrays/Two Sum/solution.cpp) */
  path: string;
  /** File content */
  content: string;
  /** Commit message */
  message: string;
  /** Existing file SHA (required for updates) */
  existingSha?: string;
}

/** Metadata written to metadata.json */
export interface SolutionMetadata {
  problemName: string;
  problemUrl: string;
  platform: string;
  difficulty: string;
  language: string;
  submissionDate: string;
  topics: string[];
  runtime?: string;
  memory?: string;
  timeComplexity?: string;
  spaceComplexity?: string;
  submissionId: string;
  problemNumber: number;
  githubSyncedAt: string;
}

/** GitHub rate limit info */
export interface GitHubRateLimit {
  limit: number;
  remaining: number;
  resetAt: number;
}

/**
 * GreenDots – GitHub Sync Service
 * Handles uploading solutions to GitHub repositories.
 * Manages file structure, commits, and conflict resolution.
 */

import type { Submission } from '../../types/submission';
import type { GitHubAuth, GitHubRepo, GitHubCommitResult } from '../../types/github';
import type { AppSettings } from '../../types/settings';
import { LANGUAGE_META, PLATFORM_NAMES } from '../../types/platform';

const GITHUB_API_BASE = 'https://api.github.com';

// ── GitHub API client ──────────────────────────────────────────────────────

class GitHubClient {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  private get headers() {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  async request<T>(method: string, path: string, body?: unknown, retries = 3): Promise<T> {
    const url = path.startsWith('http') ? path : `${GITHUB_API_BASE}${path}`;

    for (let attempt = 1; attempt <= retries; attempt++) {
      const response = await fetch(url, {
        method,
        headers: this.headers,
        body: body ? JSON.stringify(body) : undefined,
      });

      if (response.status === 429 || response.status === 403) {
        const resetAt = response.headers.get('X-RateLimit-Reset');
        const waitMs = resetAt
          ? parseInt(resetAt) * 1000 - Date.now() + 1000
          : 60_000 * attempt;
        if (attempt < retries) {
          await sleep(Math.min(waitMs, 120_000));
          continue;
        }
        throw new Error('GitHub API rate limit exceeded');
      }

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(`GitHub API error ${response.status}: ${(errorBody as Record<string, string>).message || response.statusText}`);
      }

      if (response.status === 204) return {} as T;
      return response.json() as Promise<T>;
    }

    throw new Error('GitHub API request failed after retries');
  }

  async getFileSha(owner: string, repo: string, filePath: string, branch: string): Promise<string | null> {
    try {
      // Encode each path segment individually — GitHub needs real slashes between segments
      const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
      const data = await this.request<{ sha: string }>(
        'GET',
        `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
      );
      return data.sha;
    } catch {
      return null;
    }
  }

  /** List files in a folder. Returns [] if the folder doesn't exist. */
  async listFolder(
    owner: string,
    repo: string,
    folderPath: string,
    branch: string,
  ): Promise<Array<{ name: string; sha: string; path: string }>> {
    try {
      const encodedPath = folderPath.split('/').map(encodeURIComponent).join('/');
      const data = await this.request<Array<{ name: string; sha: string; path: string; type: string }>>(
        'GET',
        `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`,
      );
      return Array.isArray(data) ? data.filter((f) => f.type === 'file') : [];
    } catch {
      return [];
    }
  }

  async putFile(
    owner: string,
    repo: string,
    filePath: string,
    content: string,
    message: string,
    branch: string,
    existingSha?: string,
  ): Promise<GitHubCommitResult> {
    const encoded = btoa(unescape(encodeURIComponent(content)));
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');

    const makeBody = (sha?: string) => {
      const body: Record<string, unknown> = { message, content: encoded, branch };
      if (sha) body.sha = sha;
      return body;
    };

    // First attempt
    let currentSha = existingSha;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const response = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${encodedPath}`, {
        method: 'PUT',
        headers: this.headers,
        body: JSON.stringify(makeBody(currentSha)),
      });

      if (response.status === 429 || response.status === 403) {
        const resetAt = response.headers.get('X-RateLimit-Reset');
        const waitMs = resetAt ? parseInt(resetAt) * 1000 - Date.now() + 1000 : 60_000 * attempt;
        if (attempt < 3) { await sleep(Math.min(waitMs, 120_000)); continue; }
        throw new Error('GitHub API rate limit exceeded');
      }

      if (response.status === 409) {
        // SHA mismatch — fetch the current SHA and retry
        const freshSha = await this.getFileSha(owner, repo, filePath, branch);
        if (freshSha && attempt < 3) {
          currentSha = freshSha;
          await sleep(250 * attempt);
          continue;
        }

        // Try listing the parent folder to find the file by extension
        if (attempt < 3) {
          try {
            const folder = filePath.substring(0, filePath.lastIndexOf('/'));
            const fileName = filePath.substring(filePath.lastIndexOf('/') + 1);
            const encodedFolder = folder.split('/').map(encodeURIComponent).join('/');
            const listResp = await fetch(`${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${encodedFolder}?ref=${encodeURIComponent(branch)}`, { headers: this.headers });
            if (listResp.ok) {
              const files = await listResp.json() as Array<{ name: string; sha: string; path: string }>;
              const ext = fileName.includes('.') ? fileName.split('.').pop() : '';
              const match = files.find((f) =>
                f.name === fileName ||
                (ext && f.name.endsWith(`.${ext}`) && f.name.startsWith('solution')) ||
                f.name.startsWith('solution'),
              );
              if (match) {
                currentSha = match.sha;
                await sleep(250 * attempt);
                continue;
              }
            }
          } catch { /* ignore */ }
          await sleep(250 * attempt);
          continue;
        }

        const errorBody = await response.json().catch(() => ({}));
        throw new Error(`GitHub API error 409: ${(errorBody as Record<string, string>).message || 'SHA conflict'}`);
      }

      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(`GitHub API error ${response.status}: ${(errorBody as Record<string, string>).message || response.statusText}`);
      }

      if (response.status === 204) return {} as GitHubCommitResult;

      const data = await response.json() as {
        commit: { sha: string; message: string; html_url: string };
      };
      return {
        sha: data.commit.sha,
        message: data.commit.message,
        url: data.commit.html_url,
        timestamp: Date.now(),
      };
    }

    throw new Error('GitHub putFile failed after retries');
  }

  /** Fetch the current total commit count on a branch to use as a problem number */
  async getCommitCount(owner: string, repo: string, branch: string): Promise<number> {
    try {
      // GitHub API: get commits with per_page=1 and read the last-page link header
      const response = await fetch(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/commits?sha=${branch}&per_page=1`,
        { headers: this.headers },
      );
      if (!response.ok) return 0;
      const link = response.headers.get('Link') ?? '';
      const match = link.match(/page=(\d+)>;\s*rel="last"/);
      return match ? parseInt(match[1], 10) : 1;
    } catch {
      return 0;
    }
  }
}

// ── Path builder ───────────────────────────────────────────────────────────

export class PathBuilder {
  private rootFolder: string;

  constructor(rootFolder = 'DSA-Solutions') {
    this.rootFolder = rootFolder;
  }

  /**
   * Build the folder path.
   * Format: {root}/{Platform}/{Topic}/{#N. Problem Title}/
   * e.g.    DSA-Solutions/LeetCode/Arrays/#3. Two Sum
   */
  buildFolderPath(submission: Submission, problemNumber: number): string {
    const platform = PLATFORM_NAMES[submission.platform] || submission.platform;
    const topic = this.pickPrimaryTopic(submission.topics);
    const num = String(problemNumber).padStart(3, '0');
    const title = this.sanitizePathComponent(submission.problemTitle);
    return `${this.rootFolder}/${platform}/${topic}/#${num}. ${title}`;
  }

  buildSolutionPath(submission: Submission, problemNumber: number): string {
    const folder = this.buildFolderPath(submission, problemNumber);
    const ext = LANGUAGE_META[submission.language]?.ext || 'txt';
    return `${folder}/solution.${ext}`;
  }

  buildMetadataPath(submission: Submission, problemNumber: number): string {
    return `${this.buildFolderPath(submission, problemNumber)}/metadata.json`;
  }

  buildReadmePath(submission: Submission, problemNumber: number): string {
    return `${this.buildFolderPath(submission, problemNumber)}/README.md`;
  }  private pickPrimaryTopic(topics: string[]): string {
    if (topics.length === 0) return 'Misc';
    const primary = topics[0];
    return this.sanitizePathComponent(
      primary.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
    );
  }

  private sanitizePathComponent(name: string): string {
    return name
      .replace(/[/\\:*?"<>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
  }
}

// ── README generator ───────────────────────────────────────────────────────

function generateReadme(submission: Submission, problemNumber: number, isImprovement = false): string {
  const langName = LANGUAGE_META[submission.language]?.name || submission.language;
  const langExt  = LANGUAGE_META[submission.language]?.ext  || 'txt';
  const date = new Date(submission.submittedAt).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
  const platform = PLATFORM_NAMES[submission.platform];
  const diff     = submission.difficulty === 'unknown' ? null : submission.difficulty.charAt(0).toUpperCase() + submission.difficulty.slice(1);
  const diffEmoji = ({ easy: '🟢', medium: '🟡', hard: '🔴' } as Record<string, string>)[submission.difficulty] ?? null;
  const diffDisplay = diff ? `${diffEmoji} ${diff}` : '—';
  const topicBadges = submission.topics.length
    ? submission.topics.map((t) => `\`${t}\``).join(' · ')
    : '—';

  const perfRows = [
    submission.runtime
      ? `| ⏱ Runtime  | \`${submission.runtime}\` | ${submission.runtimePercentile != null ? `Beats ${submission.runtimePercentile.toFixed(1)}%` : '—'} |`
      : null,
    submission.memory
      ? `| 💾 Memory   | \`${submission.memory}\`  | ${submission.memoryPercentile  != null ? `Beats ${submission.memoryPercentile.toFixed(1)}%`  : '—'} |`
      : null,
  ].filter(Boolean).join('\n');

  const perfSection = perfRows
    ? `\n## ⚡ Performance\n\n| Metric | Value | Percentile |\n|--------|-------|------------|\n${perfRows}\n`
    : '';

  const improvementNote = isImprovement
    ? `\n> 🔄 **Improved solution** — see [commit history](${submission.problemUrl}) for the previous attempt.\n`
    : '';

  return `# ${diffEmoji ?? '⚡'} #${problemNumber}. ${submission.problemTitle}

> **[${platform}](${submission.problemUrl})** · ${diffDisplay} · ${isImprovement ? 'Improved on' : 'Solved on'} ${date}
${improvementNote}
## 📋 Details

| Field | Value |
|-------|-------|
| 🔗 **Problem** | [${submission.problemTitle}](${submission.problemUrl}) |
| 🏷 **Difficulty** | ${diffDisplay} |
| 🧩 **Topics** | ${topicBadges} |
| 💻 **Language** | ${langName} |
| 🔢 **Solve #** | #${problemNumber} in this repo |
${submission.runtime ? `| ⏱ **Runtime** | ${submission.runtime}${submission.runtimePercentile != null ? ` (beats ${submission.runtimePercentile.toFixed(1)}%)` : ''} |` : ''}
${submission.memory  ? `| 💾 **Memory**  | ${submission.memory}${submission.memoryPercentile   != null ? ` (beats ${submission.memoryPercentile.toFixed(1)}%)`  : ''} |` : ''}

## 💡 Solution

\`\`\`${langExt}
${submission.code}
\`\`\`
${perfSection}
## 📝 Notes

<!-- Add your approach, key observations, or edge cases here -->

---
*Tracked by [GreenDots](https://github.com/GitNinja4/GreenDots) 🟢*
`;
}

// ── Commit message generator ───────────────────────────────────────────────

/** Pick a motivational prefix based on difficulty */
function difficultyPrefix(difficulty: string): string {
  switch (difficulty) {
    case 'easy':   return '✅ Solved';
    case 'medium': return '⚡ Cracked';
    case 'hard':   return '🔥 Conquered';
    default:       return '✅ Solved';
  }
}

function generateCommitMessage(submission: Submission, problemNumber: number): string {
  const lang     = LANGUAGE_META[submission.language]?.name ?? submission.language;
  const platform = PLATFORM_NAMES[submission.platform];
  const prefix   = difficultyPrefix(submission.difficulty);
  const diff     = submission.difficulty !== 'unknown'
    ? ` [${submission.difficulty.charAt(0).toUpperCase() + submission.difficulty.slice(1)}]`
    : '';
  const topics   = submission.topics.slice(0, 2).join(', ');
  const topicStr = topics ? ` (${topics})` : '';
  return `${prefix} #${problemNumber} · ${submission.problemTitle}${diff} · ${lang} · ${platform}${topicStr}`;
}

function generateReadmeCommitMessage(submission: Submission, problemNumber: number): string {
  const diff = submission.difficulty !== 'unknown'
    ? ` [${submission.difficulty.charAt(0).toUpperCase() + submission.difficulty.slice(1)}]`
    : '';
  return `📝 Add notes · #${problemNumber} ${submission.problemTitle}${diff}`;
}

/** Commit message when re-solving an already-solved problem */
function generateImprovementCommitMessage(submission: Submission, problemNumber: number): string {
  const lang     = LANGUAGE_META[submission.language]?.name ?? submission.language;
  const platform = PLATFORM_NAMES[submission.platform];
  const diff     = submission.difficulty !== 'unknown'
    ? ` [${submission.difficulty.charAt(0).toUpperCase() + submission.difficulty.slice(1)}]`
    : '';
  const perf = submission.runtime ? ` · ${submission.runtime}` : '';
  return `🔄 Improved #${problemNumber} · ${submission.problemTitle}${diff} · ${lang} · ${platform}${perf}`;
}

// ── Code fetcher (LeetCode GraphQL) ────────────────────────────────────────

/**
 * Fetch full submission code from LeetCode's GraphQL API.
 * Falls back to the DOM-extracted code if the API call fails or the
 * submission ID is a fake timestamp-based one (no real ID to query).
 */
async function fetchFullCode(
  platformSubmissionId: string,
  fallbackCode: string,
): Promise<string> {
  // Only works with real numeric submission IDs (not slug-timestamp fakes)
  if (!/^\d+$/.test(platformSubmissionId)) return fallbackCode;

  const query = `
    query submissionDetails($submissionId: Int!) {
      submissionDetails(submissionId: $submissionId) {
        code
        lang { verboseName }
      }
    }`;

  try {
    const response = await fetch('https://leetcode.com/graphql/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        variables: { submissionId: parseInt(platformSubmissionId, 10) },
      }),
      credentials: 'include',
    });

    if (!response.ok) return fallbackCode;

    const json = await response.json() as {
      data?: { submissionDetails?: { code?: string } };
    };

    const code = json?.data?.submissionDetails?.code;
    return code && code.trim().length > 5 ? code : fallbackCode;
  } catch {
    return fallbackCode;
  }
}

// ── Main upload function ───────────────────────────────────────────────────

/**
 * Upload a single accepted submission to GitHub.
 * - First solve: creates a new numbered folder (#NNN. Problem Title)
 * - Re-solve (same problem, better solution): updates the existing folder in-place,
 *   preserving the original problem number. Commit message says "Improved" not "Solved".
 *   Git history keeps the old solution — nothing is lost.
 */
export async function uploadSubmission(
  submission: Submission,
  auth: GitHubAuth,
  repo: GitHubRepo,
  settings: AppSettings,
  previousFilePath?: string,
): Promise<GitHubCommitResult> {
  const client = new GitHubClient(auth.accessToken);
  const pathBuilder = new PathBuilder(settings.github.rootFolder);

  // ── Fetch full code first ────────────────────────────────────────────────
  const fullCode = submission.platform === 'leetcode'
    ? await fetchFullCode(submission.platformSubmissionId, submission.code)
    : submission.code;

  const enriched = { ...submission, code: fullCode };

  // ── Determine paths ──────────────────────────────────────────────────────
  let solutionPath: string;
  let readmePath: string;
  let problemNumber: number;
  let isImprovement = false;

  if (previousFilePath) {
    // Re-solve: derive the folder from the stored path (guaranteed correct)
    // e.g. "DSA-Solutions/LeetCode/Array/#003. Two Sum/solution.cpp"
    //   → folder = "DSA-Solutions/LeetCode/Array/#003. Two Sum"
    //   → number = 3
    const folderMatch = previousFilePath.match(/^(.+)\//);
    const numMatch    = previousFilePath.match(/#(\d+)\./);

    if (folderMatch && numMatch) {
      const folder = folderMatch[1];
      const ext    = LANGUAGE_META[enriched.language]?.ext || 'txt';
      problemNumber  = parseInt(numMatch[1], 10);
      isImprovement  = true;
      // Use the same folder but allow language extension to update
      solutionPath = `${folder}/solution.${ext}`;
      readmePath   = `${folder}/README.md`;
    } else {
      // Couldn't parse existing path — fall back to new entry
      const commitCount = await client.getCommitCount(repo.owner, repo.name, repo.defaultBranch);
      problemNumber = Math.floor(commitCount / 2) + 1;
      solutionPath  = pathBuilder.buildSolutionPath(enriched, problemNumber);
      readmePath    = pathBuilder.buildReadmePath(enriched, problemNumber);
    }
  } else {
    const commitCount = await client.getCommitCount(repo.owner, repo.name, repo.defaultBranch);
    problemNumber = Math.floor(commitCount / 2) + 1;
    solutionPath  = pathBuilder.buildSolutionPath(enriched, problemNumber);
    readmePath    = pathBuilder.buildReadmePath(enriched, problemNumber);
  }

  const readme = generateReadme(enriched, problemNumber, isImprovement);

  const commitMessage = isImprovement
    ? generateImprovementCommitMessage(enriched, problemNumber)
    : generateCommitMessage(enriched, problemNumber);

  const readmeMessage = isImprovement
    ? `📝 Update solution · #${problemNumber} ${enriched.problemTitle}`
    : generateReadmeCommitMessage(enriched, problemNumber);

  // Fetch existing SHAs — check new path, then stored previous path, then scan folder
  let existingSolutionSha = await client.getFileSha(repo.owner, repo.name, solutionPath, repo.defaultBranch);
  let existingReadmeSha   = await client.getFileSha(repo.owner, repo.name, readmePath,   repo.defaultBranch);

  // If SHA not found and this is a re-solve, try the stored previous path
  if (!existingSolutionSha && isImprovement && previousFilePath && previousFilePath !== solutionPath) {
    const oldSha = await client.getFileSha(repo.owner, repo.name, previousFilePath, repo.defaultBranch);
    if (oldSha) {
      existingSolutionSha = oldSha;
      solutionPath = previousFilePath;
      const folderMatch = previousFilePath.match(/^(.+)\//);
      if (folderMatch) readmePath = `${folderMatch[1]}/README.md`;
      existingReadmeSha = await client.getFileSha(repo.owner, repo.name, readmePath, repo.defaultBranch);
    }
  }

  // Last resort: scan the parent folder on GitHub to find any existing solution file.
  // This handles cases where the title changed (e.g. "58. Two Sum" → "Two Sum")
  // and neither the new nor old computed path matches.
  if (!existingSolutionSha) {
    const folder = solutionPath.substring(0, solutionPath.lastIndexOf('/'));
    const ext = LANGUAGE_META[enriched.language]?.ext || 'txt';
    const folderContents = await client.listFolder(repo.owner, repo.name, folder, repo.defaultBranch);
    if (folderContents.length === 0 && previousFilePath) {
      // Try parent of previousFilePath
      const prevFolder = previousFilePath.substring(0, previousFilePath.lastIndexOf('/'));
      const prevContents = await client.listFolder(repo.owner, repo.name, prevFolder, repo.defaultBranch);
      const solutionFile = prevContents.find((f) => f.name.startsWith('solution'));
      const readmeFile   = prevContents.find((f) => f.name === 'README.md');
      if (solutionFile) {
        existingSolutionSha = solutionFile.sha;
        solutionPath = solutionFile.path.replace('solution.' + solutionFile.name.split('.').pop(), `solution.${ext}`);
        if (solutionFile.path !== solutionPath) {
          // Extension changed — use old path for update
          solutionPath = solutionFile.path;
        }
      }
      if (readmeFile) {
        existingReadmeSha = readmeFile.sha;
        readmePath = readmeFile.path;
      }
    } else {
      const solutionFile = folderContents.find((f) => f.name.startsWith('solution'));
      const readmeFile   = folderContents.find((f) => f.name === 'README.md');
      if (solutionFile) { existingSolutionSha = solutionFile.sha; solutionPath = solutionFile.path; }
      if (readmeFile)   { existingReadmeSha   = readmeFile.sha;   readmePath   = readmeFile.path;   }
    }
  }

  const solutionResult = await client.putFile(
    repo.owner, repo.name, solutionPath,
    fullCode, commitMessage, repo.defaultBranch,
    existingSolutionSha || undefined,
  );

  // Fetch README SHA AFTER the solution commit — the solution commit changes
  // the tree, making any pre-fetched SHA for sibling files stale (409).
  const freshReadmeSha = await client.getFileSha(repo.owner, repo.name, readmePath, repo.defaultBranch);

  await client.putFile(
    repo.owner, repo.name, readmePath,
    readme, readmeMessage, repo.defaultBranch,
    freshReadmeSha || undefined,
  );

  // Build a stable web URL to the file in the repo (blob view)
  const encodedPath = solutionPath.split('/').map(encodeURIComponent).join('/');
  const fileUrl = `https://github.com/${repo.owner}/${repo.name}/blob/${repo.defaultBranch}/${encodedPath}`;

  return { ...solutionResult, repoPath: solutionPath, fileUrl } as unknown as GitHubCommitResult & { repoPath: string; fileUrl: string };
}

// ── Root README ────────────────────────────────────────────────────────────

export async function updateRootReadme(
  auth: GitHubAuth,
  repo: GitHubRepo,
  stats: {
    totalSolved: number;
    byPlatform: Record<string, number>;
    byLanguage: Record<string, number>;
    byDifficulty: Record<string, number>;
    streak: number;
    recentProblems: Array<{ title: string; platform: string; difficulty: string; url: string }>;
  },
): Promise<void> {
  const client = new GitHubClient(auth.accessToken);

  const platformTable = Object.entries(stats.byPlatform)
    .filter(([, c]) => c > 0)
    .map(([p, c]) => `| ${PLATFORM_NAMES[p as keyof typeof PLATFORM_NAMES] ?? p} | ${c} |`)
    .join('\n');

  const diffEmojis: Record<string, string> = { easy: '🟢', medium: '🟡', hard: '🔴', unknown: '⚪' };
  const diffTable = (['easy', 'medium', 'hard'] as const)
    .map((d) => `| ${diffEmojis[d]} ${d.charAt(0).toUpperCase() + d.slice(1)} | ${stats.byDifficulty[d] ?? 0} |`)
    .join('\n');

  const langTable = Object.entries(stats.byLanguage)
    .filter(([lang, c]) => lang !== 'unknown' && (c ?? 0) > 0)
    .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))
    .map(([lang, c]) => {
      const name = LANGUAGE_META[lang as keyof typeof LANGUAGE_META]?.name ?? lang;
      return `| ${name} | ${c} |`;
    })
    .join('\n');

  const recentTable = stats.recentProblems
    .slice(0, 10)
    .map((p, i) => {
      const diff = p.difficulty;
      const emoji = diffEmojis[diff] ?? '⚪';
      const platformName = PLATFORM_NAMES[p.platform as keyof typeof PLATFORM_NAMES] ?? p.platform;
      return `| ${i + 1} | [${p.title}](${p.url}) | ${platformName} | ${emoji} ${diff.charAt(0).toUpperCase() + diff.slice(1)} |`;
    })
    .join('\n');

  const totalEasy   = stats.byDifficulty.easy   ?? 0;
  const totalMedium = stats.byDifficulty.medium ?? 0;
  const totalHard   = stats.byDifficulty.hard   ?? 0;

  const readmeContent = `# 🟢 DSA Solutions

> Competitive programming solutions auto-tracked by **[GreenDots](https://github.com/GitNinja4/GreenDots)**

---

## 🏆 At a Glance

| 📊 Metric | Count |
|-----------|-------|
| ✅ **Total Solved** | **${stats.totalSolved}** |
| 🔥 **Current Streak** | **${stats.streak} days** |
| 🟢 Easy | ${totalEasy} |
| 🟡 Medium | ${totalMedium} |
| 🔴 Hard | ${totalHard} |

---

## 📈 By Platform

| Platform | Problems |
|----------|---------|
${platformTable || '| — | — |'}

## 💻 By Language

| Language | Solutions |
|----------|----------|
${langTable || '| — | — |'}

## ⚡ By Difficulty

| Difficulty | Count |
|-----------|-------|
${diffTable}

---

## 🕐 Recently Solved

| # | Problem | Platform | Difficulty |
|---|---------|----------|-----------|
${recentTable || '| — | — | — | — |'}

---

*🤖 Auto-updated by [GreenDots](https://github.com/GitNinja4/GreenDots) · Last sync: ${new Date().toISOString().replace('T', ' ').slice(0, 16)} UTC*
`;

  const existingSha = await client.getFileSha(repo.owner, repo.name, 'README.md', repo.defaultBranch);
  await client.putFile(
    repo.owner, repo.name, 'README.md',
    readmeContent,
    `📊 Progress update · ${stats.totalSolved} solved · 🔥 ${stats.streak} day streak`,
    repo.defaultBranch,
    existingSha || undefined,
  );
}

// ── Utilities ──────────────────────────────────────────────────────────────

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

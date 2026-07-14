/**
 * GreenDots – GitHub OAuth Authentication Service
 * Uses Chrome Identity API for secure OAuth 2.0 flow.
 * Tokens are stored in chrome.storage.local (never exposed).
 */

import type { GitHubAuth, GitHubRepo } from '../../types/github';
import { saveAuth, clearAuth, getAuth, saveSelectedRepo } from '../../storage/chromeStorage';

/** GitHub OAuth configuration */
const GITHUB_AUTH_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_API_BASE = 'https://api.github.com';

/** Required OAuth scopes */
const SCOPES = ['repo', 'user:email', 'read:user'];

/**
 * Start the GitHub OAuth flow using chrome.identity.launchWebAuthFlow.
 * This opens a browser window for the user to authorize the app.
 * 
 * NOTE: In production, the OAuth callback must go through a backend
 * to exchange the code for a token (to keep client_secret safe).
 * For extension use, we use the chrome.identity API which handles
 * the callback redirect securely.
 */
export async function startGitHubAuth(): Promise<GitHubAuth> {
  // Client ID is hardcoded at build time from manifest.json
  // If this shows "not configured", remove the extension and reload the dist/ folder fresh
  const clientId = __GITHUB_CLIENT_ID__;

  // Generate a random state for CSRF protection
  const state = generateState();

  const redirectUri = chrome.identity.getRedirectURL('github');
  
  const authUrl = new URL(GITHUB_AUTH_URL);
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('scope', SCOPES.join(' '));
  authUrl.searchParams.set('state', state);
  // Always show the GitHub account picker — prevents silently reusing the
  // previous session when the user wants to connect a different account.
  authUrl.searchParams.set('prompt', 'select_account');

  return new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow(
      {
        url: authUrl.toString(),
        interactive: true,
      },
      async (responseUrl) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }

        if (!responseUrl) {
          reject(new Error('No response URL from OAuth flow'));
          return;
        }

        try {
          const url = new URL(responseUrl);
          const code = url.searchParams.get('code');
          const returnedState = url.searchParams.get('state');

          // Verify state for CSRF protection
          if (returnedState !== state) {
            reject(new Error('OAuth state mismatch – possible CSRF attack'));
            return;
          }

          if (!code) {
            reject(new Error('No authorization code in response'));
            return;
          }

          // Exchange code for access token via background proxy
          // In a real extension, this goes through your backend
          // For development, we use a token exchange proxy
          const token = await exchangeCodeForToken(code, clientId, redirectUri);
          
          // Fetch user profile
          const auth = await fetchUserProfile(token);
          
          await saveAuth(auth);
          resolve(auth);
        } catch (err) {
          reject(err);
        }
      },
    );
  });
}

/**
 * Exchange OAuth code for access token.
 * In production, this should go through a secure backend endpoint.
 * The client_secret must NEVER be in the extension bundle.
 */
async function exchangeCodeForToken(
  code: string,
  clientId: string,
  redirectUri: string,
): Promise<string> {
  // This endpoint should be YOUR secure backend that holds the client_secret
  // Example: https://your-greendots-backend.vercel.app/api/auth/github
  const EXCHANGE_ENDPOINT = 'https://greendots-auth.vercel.app/api/github/token';

  const response = await fetch(EXCHANGE_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, clientId, redirectUri }),
  });

  if (!response.ok) {
    throw new Error(`Token exchange failed: ${response.statusText}`);
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(data.error_description || data.error);
  }

  return data.access_token;
}

/**
 * Fetch GitHub user profile with the access token.
 */
async function fetchUserProfile(token: string): Promise<GitHubAuth> {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github.v3+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const [userRes, emailsRes] = await Promise.all([
    fetch(`${GITHUB_API_BASE}/user`, { headers }),
    fetch(`${GITHUB_API_BASE}/user/emails`, { headers }),
  ]);

  if (!userRes.ok) {
    throw new Error(`Failed to fetch GitHub user: ${userRes.statusText}`);
  }

  const user = await userRes.json();
  const emails: Array<{ email: string; primary: boolean }> = emailsRes.ok
    ? await emailsRes.json()
    : [];

  const primaryEmail = emails.find((e) => e.primary)?.email || user.email;

  return {
    accessToken: token,
    username: user.login,
    displayName: user.name || user.login,
    avatarUrl: user.avatar_url,
    email: primaryEmail,
    scopes: SCOPES,
    authorizedAt: Date.now(),
  };
}

/**
 * Log out by clearing stored auth data and Chrome's identity cache.
 * Clears both the stored token and Chrome's cached OAuth token so the
 * next Connect always opens a fresh GitHub account picker.
 */
export async function logout(): Promise<void> {
  // Clear stored auth + selected repo so the user starts completely fresh
  await clearAuth();

  // Clear Chrome Identity's token cache — without this, launchWebAuthFlow
  // silently reuses the previous session and skips the GitHub login page.
  await new Promise<void>((resolve) => {
    chrome.identity.clearAllCachedAuthTokens(() => resolve());
  });
}

/**
 * Get the current authentication state.
 */
export async function getAuthState(): Promise<GitHubAuth | null> {
  return (await getAuth()) || null;
}

/**
 * Fetch user's repositories from GitHub.
 */
export async function fetchUserRepos(token: string): Promise<GitHubRepo[]> {
  const response = await fetch(
    `${GITHUB_API_BASE}/user/repos?sort=updated&per_page=100&type=all`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github.v3+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    },
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch repos: ${response.statusText}`);
  }

  const repos = await response.json();
  return repos.map((r: Record<string, unknown>) => ({
    owner: (r.owner as Record<string, string>).login,
    name: r.name as string,
    fullName: r.full_name as string,
    defaultBranch: (r.default_branch as string) || 'main',
    isPrivate: r.private as boolean,
    description: r.description as string | undefined,
    htmlUrl: r.html_url as string,
  }));
}

/**
 * Create a new repository for DSA solutions.
 */
export async function createSolutionsRepo(
  token: string,
  name = 'DSA-Solutions',
): Promise<GitHubRepo> {
  const response = await fetch(`${GITHUB_API_BASE}/user/repos`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github.v3+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    body: JSON.stringify({
      name,
      description: 'My competitive programming solutions – tracked by GreenDots 🟢',
      private: false,
      auto_init: true,
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to create repo: ${response.statusText}`);
  }

  const repo = await response.json();
  const created: GitHubRepo = {
    owner: repo.owner.login,
    name: repo.name,
    fullName: repo.full_name,
    defaultBranch: repo.default_branch || 'main',
    isPrivate: repo.private,
    description: repo.description,
    htmlUrl: repo.html_url,
  };

  await saveSelectedRepo(created);
  return created;
}

/** Generate a cryptographically random state string for OAuth CSRF */
function generateState(): string {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('');
}

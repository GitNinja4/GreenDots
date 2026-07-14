const DEFAULT_SETTINGS = {
  github: {
    rootFolder: "DSA-Solutions",
    autoPush: true,
    syncIntervalMinutes: 0
  },
  reminders: {
    enabled: true,
    time: "19:00",
    weekendEnabled: true,
    snoozeDurationMinutes: 30
  },
  goals: {
    daily: 2,
    weekly: 10,
    monthly: 40
  },
  theme: "dark",
  ai: {
    provider: "none"
  },
  notifications: {
    enabled: true,
    onAcceptance: true,
    onStreak: true,
    onRevisionDue: true,
    onMilestone: true
  },
  enabledPlatforms: ["leetcode", "geeksforgeeks", "hackerrank"],
  privacy: {
    anonymizeData: false,
    shareAnalytics: false
  },
  export: {
    defaultFormat: "json",
    includeCode: true,
    includeNotes: true
  },
  onboardingCompleted: false,
  version: "1.0.0"
};

const KEYS = {
  SETTINGS: "greendots_settings",
  AUTH: "greendots_auth",
  SELECTED_REPO: "greendots_repo",
  LAST_SYNC: "greendots_last_sync"};
async function storageGet(key) {
  return new Promise((resolve) => {
    chrome.storage.local.get(key, (result) => {
      resolve(result[key]);
    });
  });
}
async function storageSet(key, value) {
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
async function storageRemove(key) {
  return new Promise((resolve) => {
    chrome.storage.local.remove(key, resolve);
  });
}
async function getSettings() {
  const stored = await storageGet(KEYS.SETTINGS);
  if (!stored) return { ...DEFAULT_SETTINGS };
  return deepMerge(DEFAULT_SETTINGS, stored);
}
async function saveSettings(settings) {
  await storageSet(KEYS.SETTINGS, settings);
}
async function updateSettings(partial) {
  const current = await getSettings();
  const updated = deepMerge(current, partial);
  await saveSettings(updated);
  return updated;
}
async function getAuth() {
  return storageGet(KEYS.AUTH);
}
async function saveAuth(auth) {
  await storageSet(KEYS.AUTH, auth);
}
async function clearAuth() {
  await storageRemove(KEYS.AUTH);
  await storageRemove(KEYS.SELECTED_REPO);
}
async function isAuthenticated() {
  const auth = await getAuth();
  if (!auth) return false;
  if (auth.expiresAt && Date.now() > auth.expiresAt) {
    await clearAuth();
    return false;
  }
  return true;
}
async function getSelectedRepo() {
  return storageGet(KEYS.SELECTED_REPO);
}
async function saveSelectedRepo(repo) {
  await storageSet(KEYS.SELECTED_REPO, repo);
}
async function updateLastSyncTime() {
  await storageSet(KEYS.LAST_SYNC, Date.now());
}
function deepMerge(target, source) {
  if (!isObject(target) || !isObject(source)) return source;
  const result = { ...target };
  for (const key of Object.keys(source)) {
    const srcVal = source[key];
    const tgtVal = target[key];
    result[key] = isObject(srcVal) && isObject(tgtVal) ? deepMerge(tgtVal, srcVal) : srcVal;
  }
  return result;
}
function isObject(val) {
  return val !== null && typeof val === "object" && !Array.isArray(val);
}

const GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize";
const GITHUB_API_BASE = "https://api.github.com";
const SCOPES = ["repo", "user:email", "read:user"];
async function startGitHubAuth() {
  const clientId = "Ov23li1R7acMDToXlmVO";
  const state = generateState();
  const redirectUri = chrome.identity.getRedirectURL("github");
  const authUrl = new URL(GITHUB_AUTH_URL);
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", SCOPES.join(" "));
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");
  return new Promise((resolve, reject) => {
    chrome.identity.launchWebAuthFlow(
      {
        url: authUrl.toString(),
        interactive: true
      },
      async (responseUrl) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (!responseUrl) {
          reject(new Error("No response URL from OAuth flow"));
          return;
        }
        try {
          const url = new URL(responseUrl);
          const code = url.searchParams.get("code");
          const returnedState = url.searchParams.get("state");
          if (returnedState !== state) {
            reject(new Error("OAuth state mismatch – possible CSRF attack"));
            return;
          }
          if (!code) {
            reject(new Error("No authorization code in response"));
            return;
          }
          const token = await exchangeCodeForToken(code, clientId, redirectUri);
          const auth = await fetchUserProfile(token);
          await saveAuth(auth);
          resolve(auth);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}
async function exchangeCodeForToken(code, clientId, redirectUri) {
  const EXCHANGE_ENDPOINT = "https://greendots-auth.vercel.app/api/github/token";
  const response = await fetch(EXCHANGE_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, clientId, redirectUri })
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
async function fetchUserProfile(token) {
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github.v3+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  const [userRes, emailsRes] = await Promise.all([
    fetch(`${GITHUB_API_BASE}/user`, { headers }),
    fetch(`${GITHUB_API_BASE}/user/emails`, { headers })
  ]);
  if (!userRes.ok) {
    throw new Error(`Failed to fetch GitHub user: ${userRes.statusText}`);
  }
  const user = await userRes.json();
  const emails = emailsRes.ok ? await emailsRes.json() : [];
  const primaryEmail = emails.find((e) => e.primary)?.email || user.email;
  return {
    accessToken: token,
    username: user.login,
    displayName: user.name || user.login,
    avatarUrl: user.avatar_url,
    email: primaryEmail,
    scopes: SCOPES,
    authorizedAt: Date.now()
  };
}
async function logout() {
  await clearAuth();
  await new Promise((resolve) => {
    chrome.identity.clearAllCachedAuthTokens(() => resolve());
  });
}
async function getAuthState() {
  return await getAuth() || null;
}
async function fetchUserRepos(token) {
  const response = await fetch(
    `${GITHUB_API_BASE}/user/repos?sort=updated&per_page=100&type=all`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github.v3+json",
        "X-GitHub-Api-Version": "2022-11-28"
      }
    }
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch repos: ${response.statusText}`);
  }
  const repos = await response.json();
  return repos.map((r) => ({
    owner: r.owner.login,
    name: r.name,
    fullName: r.full_name,
    defaultBranch: r.default_branch || "main",
    isPrivate: r.private,
    description: r.description,
    htmlUrl: r.html_url
  }));
}
async function createSolutionsRepo(token, name = "DSA-Solutions") {
  const response = await fetch(`${GITHUB_API_BASE}/user/repos`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28"
    },
    body: JSON.stringify({
      name,
      description: "My competitive programming solutions – tracked by GreenDots 🟢",
      private: false,
      auto_init: true
    })
  });
  if (!response.ok) {
    throw new Error(`Failed to create repo: ${response.statusText}`);
  }
  const repo = await response.json();
  const created = {
    owner: repo.owner.login,
    name: repo.name,
    fullName: repo.full_name,
    defaultBranch: repo.default_branch || "main",
    isPrivate: repo.private,
    description: repo.description,
    htmlUrl: repo.html_url
  };
  await saveSelectedRepo(created);
  return created;
}
function generateState() {
  const array = new Uint8Array(16);
  crypto.getRandomValues(array);
  return Array.from(array, (b) => b.toString(16).padStart(2, "0")).join("");
}

const auth = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  createSolutionsRepo,
  fetchUserRepos,
  getAuthState,
  logout,
  startGitHubAuth
}, Symbol.toStringTag, { value: 'Module' }));

export { getAuth as a, getSelectedRepo as b, updateSettings as c, startGitHubAuth as d, getAuthState as e, auth as f, getSettings as g, isAuthenticated as i, logout as l, saveSelectedRepo as s, updateLastSyncTime as u };
//# sourceMappingURL=auth-AVWv9g7n.js.map

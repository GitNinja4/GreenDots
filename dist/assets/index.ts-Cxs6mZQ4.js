import { g as getSettings, i as isAuthenticated, a as getAuth, b as getSelectedRepo, s as saveSelectedRepo, u as updateLastSyncTime, l as logout, c as updateSettings, d as startGitHubAuth, e as getAuthState } from './auth-AVWv9g7n.js';
import { L as LANGUAGE_META, P as PLATFORM_NAMES } from './platform-CCJxtFr6.js';

const REVISION_INTERVALS = [1, 3, 7, 15, 30, 90, 365];

const instanceOfAny = (object, constructors) => constructors.some((c) => object instanceof c);

let idbProxyableTypes;
let cursorAdvanceMethods;
// This is a function to prevent it throwing up in node environments.
function getIdbProxyableTypes() {
    return (idbProxyableTypes ||
        (idbProxyableTypes = [
            IDBDatabase,
            IDBObjectStore,
            IDBIndex,
            IDBCursor,
            IDBTransaction,
        ]));
}
// This is a function to prevent it throwing up in node environments.
function getCursorAdvanceMethods() {
    return (cursorAdvanceMethods ||
        (cursorAdvanceMethods = [
            IDBCursor.prototype.advance,
            IDBCursor.prototype.continue,
            IDBCursor.prototype.continuePrimaryKey,
        ]));
}
const transactionDoneMap = new WeakMap();
const transformCache = new WeakMap();
const reverseTransformCache = new WeakMap();
function promisifyRequest(request) {
    const promise = new Promise((resolve, reject) => {
        const unlisten = () => {
            request.removeEventListener('success', success);
            request.removeEventListener('error', error);
        };
        const success = () => {
            resolve(wrap(request.result));
            unlisten();
        };
        const error = () => {
            reject(request.error);
            unlisten();
        };
        request.addEventListener('success', success);
        request.addEventListener('error', error);
    });
    // This mapping exists in reverseTransformCache but doesn't exist in transformCache. This
    // is because we create many promises from a single IDBRequest.
    reverseTransformCache.set(promise, request);
    return promise;
}
function cacheDonePromiseForTransaction(tx) {
    // Early bail if we've already created a done promise for this transaction.
    if (transactionDoneMap.has(tx))
        return;
    const done = new Promise((resolve, reject) => {
        const unlisten = () => {
            tx.removeEventListener('complete', complete);
            tx.removeEventListener('error', error);
            tx.removeEventListener('abort', error);
        };
        const complete = () => {
            resolve();
            unlisten();
        };
        const error = () => {
            reject(tx.error || new DOMException('AbortError', 'AbortError'));
            unlisten();
        };
        tx.addEventListener('complete', complete);
        tx.addEventListener('error', error);
        tx.addEventListener('abort', error);
    });
    // Cache it for later retrieval.
    transactionDoneMap.set(tx, done);
}
let idbProxyTraps = {
    get(target, prop, receiver) {
        if (target instanceof IDBTransaction) {
            // Special handling for transaction.done.
            if (prop === 'done')
                return transactionDoneMap.get(target);
            // Make tx.store return the only store in the transaction, or undefined if there are many.
            if (prop === 'store') {
                return receiver.objectStoreNames[1]
                    ? undefined
                    : receiver.objectStore(receiver.objectStoreNames[0]);
            }
        }
        // Else transform whatever we get back.
        return wrap(target[prop]);
    },
    set(target, prop, value) {
        target[prop] = value;
        return true;
    },
    has(target, prop) {
        if (target instanceof IDBTransaction &&
            (prop === 'done' || prop === 'store')) {
            return true;
        }
        return prop in target;
    },
};
function replaceTraps(callback) {
    idbProxyTraps = callback(idbProxyTraps);
}
function wrapFunction(func) {
    // Due to expected object equality (which is enforced by the caching in `wrap`), we
    // only create one new func per func.
    // Cursor methods are special, as the behaviour is a little more different to standard IDB. In
    // IDB, you advance the cursor and wait for a new 'success' on the IDBRequest that gave you the
    // cursor. It's kinda like a promise that can resolve with many values. That doesn't make sense
    // with real promises, so each advance methods returns a new promise for the cursor object, or
    // undefined if the end of the cursor has been reached.
    if (getCursorAdvanceMethods().includes(func)) {
        return function (...args) {
            // Calling the original function with the proxy as 'this' causes ILLEGAL INVOCATION, so we use
            // the original object.
            func.apply(unwrap(this), args);
            return wrap(this.request);
        };
    }
    return function (...args) {
        // Calling the original function with the proxy as 'this' causes ILLEGAL INVOCATION, so we use
        // the original object.
        return wrap(func.apply(unwrap(this), args));
    };
}
function transformCachableValue(value) {
    if (typeof value === 'function')
        return wrapFunction(value);
    // This doesn't return, it just creates a 'done' promise for the transaction,
    // which is later returned for transaction.done (see idbObjectHandler).
    if (value instanceof IDBTransaction)
        cacheDonePromiseForTransaction(value);
    if (instanceOfAny(value, getIdbProxyableTypes()))
        return new Proxy(value, idbProxyTraps);
    // Return the same value back if we're not going to transform it.
    return value;
}
function wrap(value) {
    // We sometimes generate multiple promises from a single IDBRequest (eg when cursoring), because
    // IDB is weird and a single IDBRequest can yield many responses, so these can't be cached.
    if (value instanceof IDBRequest)
        return promisifyRequest(value);
    // If we've already transformed this value before, reuse the transformed value.
    // This is faster, but it also provides object equality.
    if (transformCache.has(value))
        return transformCache.get(value);
    const newValue = transformCachableValue(value);
    // Not all types are transformed.
    // These may be primitive types, so they can't be WeakMap keys.
    if (newValue !== value) {
        transformCache.set(value, newValue);
        reverseTransformCache.set(newValue, value);
    }
    return newValue;
}
const unwrap = (value) => reverseTransformCache.get(value);

/**
 * Open a database.
 *
 * @param name Name of the database.
 * @param version Schema version.
 * @param callbacks Additional callbacks.
 */
function openDB(name, version, { blocked, upgrade, blocking, terminated } = {}) {
    const request = indexedDB.open(name, version);
    const openPromise = wrap(request);
    if (upgrade) {
        request.addEventListener('upgradeneeded', (event) => {
            upgrade(wrap(request.result), event.oldVersion, event.newVersion, wrap(request.transaction), event);
        });
    }
    if (blocked) {
        request.addEventListener('blocked', (event) => blocked(
        // Casting due to https://github.com/microsoft/TypeScript-DOM-lib-generator/pull/1405
        event.oldVersion, event.newVersion, event));
    }
    openPromise
        .then((db) => {
        if (terminated)
            db.addEventListener('close', () => terminated());
        if (blocking) {
            db.addEventListener('versionchange', (event) => blocking(event.oldVersion, event.newVersion, event));
        }
    })
        .catch(() => { });
    return openPromise;
}

const readMethods = ['get', 'getKey', 'getAll', 'getAllKeys', 'count'];
const writeMethods = ['put', 'add', 'delete', 'clear'];
const cachedMethods = new Map();
function getMethod(target, prop) {
    if (!(target instanceof IDBDatabase &&
        !(prop in target) &&
        typeof prop === 'string')) {
        return;
    }
    if (cachedMethods.get(prop))
        return cachedMethods.get(prop);
    const targetFuncName = prop.replace(/FromIndex$/, '');
    const useIndex = prop !== targetFuncName;
    const isWrite = writeMethods.includes(targetFuncName);
    if (
    // Bail if the target doesn't exist on the target. Eg, getAll isn't in Edge.
    !(targetFuncName in (useIndex ? IDBIndex : IDBObjectStore).prototype) ||
        !(isWrite || readMethods.includes(targetFuncName))) {
        return;
    }
    const method = async function (storeName, ...args) {
        // isWrite ? 'readwrite' : undefined gzipps better, but fails in Edge :(
        const tx = this.transaction(storeName, isWrite ? 'readwrite' : 'readonly');
        let target = tx.store;
        if (useIndex)
            target = target.index(args.shift());
        // Must reject if op rejects.
        // If it's a write operation, must reject if tx.done rejects.
        // Must reject with op rejection first.
        // Must resolve with op value.
        // Must handle both promises (no unhandled rejections)
        return (await Promise.all([
            target[targetFuncName](...args),
            isWrite && tx.done,
        ]))[0];
    };
    cachedMethods.set(prop, method);
    return method;
}
replaceTraps((oldTraps) => ({
    ...oldTraps,
    get: (target, prop, receiver) => getMethod(target, prop) || oldTraps.get(target, prop, receiver),
    has: (target, prop) => !!getMethod(target, prop) || oldTraps.has(target, prop),
}));

const advanceMethodProps = ['continue', 'continuePrimaryKey', 'advance'];
const methodMap = {};
const advanceResults = new WeakMap();
const ittrProxiedCursorToOriginalProxy = new WeakMap();
const cursorIteratorTraps = {
    get(target, prop) {
        if (!advanceMethodProps.includes(prop))
            return target[prop];
        let cachedFunc = methodMap[prop];
        if (!cachedFunc) {
            cachedFunc = methodMap[prop] = function (...args) {
                advanceResults.set(this, ittrProxiedCursorToOriginalProxy.get(this)[prop](...args));
            };
        }
        return cachedFunc;
    },
};
async function* iterate(...args) {
    // tslint:disable-next-line:no-this-assignment
    let cursor = this;
    if (!(cursor instanceof IDBCursor)) {
        cursor = await cursor.openCursor(...args);
    }
    if (!cursor)
        return;
    cursor = cursor;
    const proxiedCursor = new Proxy(cursor, cursorIteratorTraps);
    ittrProxiedCursorToOriginalProxy.set(proxiedCursor, cursor);
    // Map this double-proxy back to the original, so other cursor methods work.
    reverseTransformCache.set(proxiedCursor, unwrap(cursor));
    while (cursor) {
        yield proxiedCursor;
        // If one of the advancing methods was not called, call continue().
        cursor = await (advanceResults.get(proxiedCursor) || cursor.continue());
        advanceResults.delete(proxiedCursor);
    }
}
function isIteratorProp(target, prop) {
    return ((prop === Symbol.asyncIterator &&
        instanceOfAny(target, [IDBIndex, IDBObjectStore, IDBCursor])) ||
        (prop === 'iterate' && instanceOfAny(target, [IDBIndex, IDBObjectStore])));
}
replaceTraps((oldTraps) => ({
    ...oldTraps,
    get(target, prop, receiver) {
        if (isIteratorProp(target, prop))
            return iterate;
        return oldTraps.get(target, prop, receiver);
    },
    has(target, prop) {
        return isIteratorProp(target, prop) || oldTraps.has(target, prop);
    },
}));

const DB_NAME = "greendots-db";
const DB_VERSION = 1;
let db = null;
async function getDatabase() {
  if (db) return db;
  db = await openDB(DB_NAME, DB_VERSION, {
    upgrade(database, oldVersion, _newVersion, _transaction) {
      if (!database.objectStoreNames.contains("problems")) {
        const problemStore = database.createObjectStore("problems", { keyPath: "id" });
        problemStore.createIndex("by-platform", "platform");
        problemStore.createIndex("by-difficulty", "difficulty");
        problemStore.createIndex("by-solved-at", "lastSolvedAt");
        problemStore.createIndex("by-slug", "slug");
      }
      if (!database.objectStoreNames.contains("submissions")) {
        const submissionStore = database.createObjectStore("submissions", { keyPath: "id" });
        submissionStore.createIndex("by-problem", "problemId");
        submissionStore.createIndex("by-platform", "platform");
        submissionStore.createIndex("by-submitted-at", "submittedAt");
        submissionStore.createIndex("by-pending", "pendingUpload");
      }
      if (!database.objectStoreNames.contains("notifications")) {
        const notifStore = database.createObjectStore("notifications", { keyPath: "id" });
        notifStore.createIndex("by-created-at", "createdAt");
      }
      if (!database.objectStoreNames.contains("flashcards")) {
        const flashStore = database.createObjectStore("flashcards", { keyPath: "id" });
        flashStore.createIndex("by-problem", "problemId");
      }
      if (!database.objectStoreNames.contains("keyvalue")) {
        database.createObjectStore("keyvalue", { keyPath: "key" });
      }
      console.info(`[GreenDots DB] Upgraded from v${oldVersion} to v${DB_VERSION}`);
    },
    blocked() {
      console.warn("[GreenDots DB] Database upgrade blocked by another tab.");
    },
    blocking() {
      db?.close();
      db = null;
    }
  });
  return db;
}
async function saveProblem(problem) {
  const database = await getDatabase();
  await database.put("problems", problem);
}
async function getProblemById(id) {
  const database = await getDatabase();
  return database.get("problems", id);
}
async function getAllProblems() {
  const database = await getDatabase();
  return database.getAllFromIndex("problems", "by-solved-at");
}
async function searchProblems(query) {
  const all = await getAllProblems();
  const lower = query.toLowerCase();
  return all.filter(
    (p) => p.title.toLowerCase().includes(lower) || p.topics.some((t) => t.toLowerCase().includes(lower)) || p.customTags.some((t) => t.toLowerCase().includes(lower))
  );
}
async function getDueRevisions() {
  const all = await getAllProblems();
  const now = Date.now();
  return all.filter(
    (p) => p.revisionSchedule && p.revisionSchedule.nextRevisionAt <= now
  );
}
async function saveSubmission(submission) {
  const database = await getDatabase();
  await database.put("submissions", submission);
}
async function getRecentSubmissions(limit = 20) {
  const database = await getDatabase();
  const all = await database.getAllFromIndex("submissions", "by-submitted-at");
  return all.reverse().slice(0, limit);
}
async function getPendingUploads() {
  const database = await getDatabase();
  const all = await database.getAll("submissions");
  return all.filter((s) => s.pendingUpload && !s.githubPushed && s.status === "accepted");
}
async function markSubmissionUploaded(submissionId, sha, repoPath, fileUrl) {
  const database = await getDatabase();
  const sub = await database.get("submissions", submissionId);
  if (sub) {
    await database.put("submissions", {
      ...sub,
      githubPushed: true,
      githubCommitSha: sha,
      githubFilePath: repoPath ?? sub.githubFilePath,
      githubFileUrl: fileUrl ?? (repoPath && repoPath.startsWith("http") ? repoPath : sub.githubFileUrl),
      pendingUpload: false
    });
    const problem = await database.get("problems", sub.problemId);
    if (problem) {
      await database.put("problems", { ...problem, githubSynced: true });
    }
  }
}
async function kvSet(key, value) {
  const database = await getDatabase();
  await database.put("keyvalue", { key, value, updatedAt: Date.now() });
}
async function kvGet(key) {
  const database = await getDatabase();
  const entry = await database.get("keyvalue", key);
  return entry?.value;
}
async function saveNotification(notif) {
  const database = await getDatabase();
  await database.put("notifications", notif);
}
async function exportAllData() {
  const [problems, submissions] = await Promise.all([
    getAllProblems(),
    getRecentSubmissions(1e4)
  ]);
  return {
    problems,
    submissions,
    exportedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function clearAllHistory() {
  const database = await getDatabase();
  await Promise.all([
    database.clear("problems"),
    database.clear("submissions"),
    database.clear("flashcards"),
    database.clear("notifications"),
    database.clear("keyvalue")
  ]);
  db = null;
}

const GITHUB_API_BASE = "https://api.github.com";
class GitHubClient {
  token;
  constructor(token) {
    this.token = token;
  }
  get headers() {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
  }
  async request(method, path, body, retries = 3) {
    const url = path.startsWith("http") ? path : `${GITHUB_API_BASE}${path}`;
    for (let attempt = 1; attempt <= retries; attempt++) {
      const response = await fetch(url, {
        method,
        headers: this.headers,
        body: body ? JSON.stringify(body) : void 0
      });
      if (response.status === 429 || response.status === 403) {
        const resetAt = response.headers.get("X-RateLimit-Reset");
        const waitMs = resetAt ? parseInt(resetAt) * 1e3 - Date.now() + 1e3 : 6e4 * attempt;
        if (attempt < retries) {
          await sleep(Math.min(waitMs, 12e4));
          continue;
        }
        throw new Error("GitHub API rate limit exceeded");
      }
      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(`GitHub API error ${response.status}: ${errorBody.message || response.statusText}`);
      }
      if (response.status === 204) return {};
      return response.json();
    }
    throw new Error("GitHub API request failed after retries");
  }
  async getFileSha(owner, repo, filePath, branch) {
    try {
      const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
      const data = await this.request(
        "GET",
        `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`
      );
      return data.sha;
    } catch {
      return null;
    }
  }
  /** List files in a folder. Returns [] if the folder doesn't exist. */
  async listFolder(owner, repo, folderPath, branch) {
    try {
      const encodedPath = folderPath.split("/").map(encodeURIComponent).join("/");
      const data = await this.request(
        "GET",
        `/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`
      );
      return Array.isArray(data) ? data.filter((f) => f.type === "file") : [];
    } catch {
      return [];
    }
  }
  async putFile(owner, repo, filePath, content, message, branch, existingSha) {
    const encoded = btoa(unescape(encodeURIComponent(content)));
    const encodedPath = filePath.split("/").map(encodeURIComponent).join("/");
    const url = `${GITHUB_API_BASE}/repos/${owner}/${repo}/contents/${encodedPath}`;
    const tryPut = async (sha) => {
      const body = { message, content: encoded, branch };
      if (sha) body.sha = sha;
      return fetch(url, { method: "PUT", headers: this.headers, body: JSON.stringify(body) });
    };
    let response = await tryPut(existingSha);
    if (response.status === 429 || response.status === 403) {
      const resetAt = response.headers.get("X-RateLimit-Reset");
      const waitMs = resetAt ? parseInt(resetAt) * 1e3 - Date.now() + 1e3 : 6e4;
      await sleep(Math.min(waitMs, 12e4));
      response = await tryPut(existingSha);
    }
    if (response.status === 409) {
      const freshSha = await this.getFileSha(owner, repo, filePath, branch);
      response = await tryPut(freshSha || void 0);
    }
    if (response.status === 404) {
      response = await tryPut(void 0);
    }
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      throw new Error(`GitHub API error ${response.status}: ${errorBody.message || response.statusText}`);
    }
    if (response.status === 204) return {};
    const data = await response.json();
    return {
      sha: data.commit.sha,
      message: data.commit.message,
      url: data.commit.html_url,
      timestamp: Date.now()
    };
  }
  /** Fetch the current total commit count on a branch to use as a problem number */
  async getCommitCount(owner, repo, branch) {
    try {
      const response = await fetch(
        `${GITHUB_API_BASE}/repos/${owner}/${repo}/commits?sha=${branch}&per_page=1`,
        { headers: this.headers }
      );
      if (!response.ok) return 0;
      const link = response.headers.get("Link") ?? "";
      const match = link.match(/page=(\d+)>;\s*rel="last"/);
      return match ? parseInt(match[1], 10) : 1;
    } catch {
      return 0;
    }
  }
}
function extractNumericProblemId(value) {
  const match = value?.trim().match(/(\d+)/);
  return match ? parseInt(match[1], 10) : void 0;
}
function resolveProblemNumber(submission) {
  return extractNumericProblemId(submission.platformProblemId);
}
class PathBuilder {
  rootFolder;
  constructor(rootFolder = "DSA-Solutions") {
    this.rootFolder = rootFolder;
  }
  /**
   * Build the folder path.
   * Format: {root}/{Platform}/{Topic}/{Problem Title}/
   * or {root}/{Platform}/{Topic}/{NNN. Problem Title}/ when a platform number is available.
   * Note: no '#' — GitHub Contents API misinterprets %23 in URL path segments.
   */
  buildFolderPath(submission, problemNumber) {
    const platform = PLATFORM_NAMES[submission.platform] || submission.platform;
    const topic = this.pickPrimaryTopic(submission.topics);
    const title = this.sanitizePathComponent(submission.problemTitle);
    const prefix = problemNumber != null ? `${String(problemNumber).padStart(3, "0")}. ` : "";
    return `${this.rootFolder}/${platform}/${topic}/${prefix}${title}`;
  }
  buildSolutionPath(submission, problemNumber) {
    const folder = this.buildFolderPath(submission, problemNumber);
    const ext = LANGUAGE_META[submission.language]?.ext || "txt";
    return `${folder}/solution.${ext}`;
  }
  buildMetadataPath(submission, problemNumber) {
    return `${this.buildFolderPath(submission, problemNumber)}/metadata.json`;
  }
  buildReadmePath(submission, problemNumber) {
    return `${this.buildFolderPath(submission, problemNumber)}/README.md`;
  }
  pickPrimaryTopic(topics) {
    if (topics.length === 0) return "Misc";
    const primary = topics[0];
    return this.sanitizePathComponent(
      primary.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
    );
  }
  sanitizePathComponent(name) {
    return name.replace(/[/\\:*?"<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
  }
}
function generateReadme(submission, problemNumber, isImprovement = false) {
  const langName = LANGUAGE_META[submission.language]?.name || submission.language;
  const langExt = LANGUAGE_META[submission.language]?.ext || "txt";
  const date = new Date(submission.submittedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric"
  });
  const platform = PLATFORM_NAMES[submission.platform] || submission.platform;
  const diff = submission.difficulty === "unknown" ? null : submission.difficulty.charAt(0).toUpperCase() + submission.difficulty.slice(1);
  const diffEmoji = { easy: "🟢", medium: "🟡", hard: "🔴" }[submission.difficulty] ?? null;
  const diffDisplay = diff ? `${diffEmoji} ${diff}` : "—";
  const topicBadges = submission.topics.length ? submission.topics.map((t) => `\`${t}\``).join(" · ") : "—";
  const improvementNote = isImprovement ? `
> 🔄 **Improved solution** — see [commit history](${submission.problemUrl}) for the previous attempt.
` : "";
  const headingNumber = problemNumber != null ? `#${problemNumber}. ` : "";
  return `# ${diffEmoji ?? "⚡"} ${headingNumber}${submission.problemTitle}

> **[${platform}](${submission.problemUrl})** · ${diffDisplay} · ${isImprovement ? "Improved on" : "Solved on"} ${date}
${improvementNote}
## 📋 Details

| Field | Value |
|-------|-------|
| 🔗 **Problem** | [${submission.problemTitle}](${submission.problemUrl}) |
| 🏷 **Difficulty** | ${diffDisplay} |
| 🧩 **Topics** | ${topicBadges} |
| 💻 **Language** | ${langName} |
| 🔢 **Solve #** | ${problemNumber != null ? `#${problemNumber} in this repo` : "Platform problem number unavailable"} |
${submission.runtime ? `| ⏱ **Runtime** | ${submission.runtime}${submission.runtimePercentile != null ? ` (beats ${submission.runtimePercentile.toFixed(1)}%)` : ""} |` : ""}
${submission.memory ? `| 💾 **Memory**  | ${submission.memory}${submission.memoryPercentile != null ? ` (beats ${submission.memoryPercentile.toFixed(1)}%)` : ""} |` : ""}

## 💡 Solution

\`\`\`${langExt}
${submission.code}
\`\`\`

## 📝 Notes

<!-- Add your approach, key observations, or edge cases here -->

---
*Tracked by [GreenDots](https://github.com/GitNinja4/GreenDots) 🟢*
`;
}
function difficultyPrefix(difficulty) {
  switch (difficulty) {
    case "easy":
      return "✅ Solved";
    case "medium":
      return "⚡ Cracked";
    case "hard":
      return "🔥 Conquered";
    default:
      return "✅ Solved";
  }
}
function generateCommitMessage(submission, problemNumber) {
  const lang = LANGUAGE_META[submission.language]?.name ?? submission.language;
  const platform = PLATFORM_NAMES[submission.platform] || submission.platform;
  const prefix = difficultyPrefix(submission.difficulty);
  const diff = submission.difficulty !== "unknown" ? ` [${submission.difficulty.charAt(0).toUpperCase() + submission.difficulty.slice(1)}]` : "";
  const topics = submission.topics.slice(0, 2).join(", ");
  const topicStr = topics ? ` (${topics})` : "";
  const numberPart = problemNumber != null ? ` #${problemNumber}` : "";
  return `${prefix}${numberPart} · ${submission.problemTitle}${diff} · ${lang} · ${platform}${topicStr}`;
}
function generateReadmeCommitMessage(submission, problemNumber) {
  const diff = submission.difficulty !== "unknown" ? ` [${submission.difficulty.charAt(0).toUpperCase() + submission.difficulty.slice(1)}]` : "";
  const numberPart = problemNumber != null ? ` #${problemNumber}` : "";
  return `📝 Add notes${numberPart} ${submission.problemTitle}${diff}`;
}
function generateImprovementCommitMessage(submission, problemNumber) {
  const lang = LANGUAGE_META[submission.language]?.name ?? submission.language;
  const platform = PLATFORM_NAMES[submission.platform] || submission.platform;
  const diff = submission.difficulty !== "unknown" ? ` [${submission.difficulty.charAt(0).toUpperCase() + submission.difficulty.slice(1)}]` : "";
  const perf = submission.runtime ? ` · ${submission.runtime}` : "";
  const numberPart = problemNumber != null ? ` #${problemNumber}` : "";
  return `🔄 Improved${numberPart} · ${submission.problemTitle}${diff} · ${lang} · ${platform}${perf}`;
}
async function fetchFullCode(platformSubmissionId, fallbackCode) {
  if (!/^\d+$/.test(platformSubmissionId)) return fallbackCode;
  const query = `
    query submissionDetails($submissionId: Int!) {
      submissionDetails(submissionId: $submissionId) {
        code
        lang { verboseName }
      }
    }`;
  try {
    const response = await fetch("https://leetcode.com/graphql/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        variables: { submissionId: parseInt(platformSubmissionId, 10) }
      }),
      credentials: "include"
    });
    if (!response.ok) return fallbackCode;
    const json = await response.json();
    const code = json?.data?.submissionDetails?.code;
    return code && code.trim().length > 5 ? code : fallbackCode;
  } catch {
    return fallbackCode;
  }
}
async function uploadSubmission(submission, auth, repo, settings, previousFilePath) {
  const client = new GitHubClient(auth.accessToken);
  const pathBuilder = new PathBuilder(settings.github.rootFolder);
  const fullCode = submission.platform === "leetcode" ? await fetchFullCode(submission.platformSubmissionId, submission.code) : submission.code;
  const enriched = { ...submission, code: fullCode };
  let solutionPath;
  let readmePath;
  let problemNumber;
  let isImprovement = false;
  if (previousFilePath) {
    const currentRoot = settings.github.rootFolder || "DSA-Solutions";
    const pathParts = previousFilePath.split("/");
    const storedRoot = pathParts[0];
    const normalizedPath = storedRoot !== currentRoot ? previousFilePath.replace(storedRoot, currentRoot) : previousFilePath;
    const folderMatch = normalizedPath.match(/^(.+)\//);
    const numMatch = normalizedPath.match(/\/(\d{3})\. /);
    if (folderMatch && numMatch) {
      const folder = folderMatch[1];
      const ext = LANGUAGE_META[enriched.language]?.ext || "txt";
      problemNumber = parseInt(numMatch[1], 10);
      isImprovement = true;
      solutionPath = `${folder}/solution.${ext}`;
      readmePath = `${folder}/README.md`;
    } else {
      problemNumber = resolveProblemNumber(enriched);
      solutionPath = pathBuilder.buildSolutionPath(enriched, problemNumber);
      readmePath = pathBuilder.buildReadmePath(enriched, problemNumber);
    }
  } else {
    problemNumber = resolveProblemNumber(enriched);
    solutionPath = pathBuilder.buildSolutionPath(enriched, problemNumber);
    readmePath = pathBuilder.buildReadmePath(enriched, problemNumber);
  }
  const readme = generateReadme(enriched, problemNumber, isImprovement);
  const commitMessage = isImprovement ? generateImprovementCommitMessage(enriched, problemNumber) : generateCommitMessage(enriched, problemNumber);
  const readmeMessage = isImprovement ? `📝 Update solution${problemNumber != null ? ` · #${problemNumber}` : ""} ${enriched.problemTitle}` : generateReadmeCommitMessage(enriched, problemNumber);
  let existingSolutionSha = await client.getFileSha(repo.owner, repo.name, solutionPath, repo.defaultBranch);
  await client.getFileSha(repo.owner, repo.name, readmePath, repo.defaultBranch);
  if (!existingSolutionSha && isImprovement && previousFilePath && previousFilePath !== solutionPath) {
    const oldSha = await client.getFileSha(repo.owner, repo.name, previousFilePath, repo.defaultBranch);
    if (oldSha) {
      existingSolutionSha = oldSha;
      solutionPath = previousFilePath;
      const folderMatch = previousFilePath.match(/^(.+)\//);
      if (folderMatch) readmePath = `${folderMatch[1]}/README.md`;
      await client.getFileSha(repo.owner, repo.name, readmePath, repo.defaultBranch);
    }
  }
  if (!existingSolutionSha) {
    const folder = solutionPath.substring(0, solutionPath.lastIndexOf("/"));
    const ext = LANGUAGE_META[enriched.language]?.ext || "txt";
    const folderContents = await client.listFolder(repo.owner, repo.name, folder, repo.defaultBranch);
    if (folderContents.length === 0 && previousFilePath) {
      const prevFolder = previousFilePath.substring(0, previousFilePath.lastIndexOf("/"));
      const prevContents = await client.listFolder(repo.owner, repo.name, prevFolder, repo.defaultBranch);
      const solutionFile = prevContents.find((f) => f.name.startsWith("solution"));
      const readmeFile = prevContents.find((f) => f.name === "README.md");
      if (solutionFile) {
        existingSolutionSha = solutionFile.sha;
        solutionPath = solutionFile.path.replace("solution." + solutionFile.name.split(".").pop(), `solution.${ext}`);
        if (solutionFile.path !== solutionPath) {
          solutionPath = solutionFile.path;
        }
      }
      if (readmeFile) {
        readmeFile.sha;
        readmePath = readmeFile.path;
      }
    } else {
      const solutionFile = folderContents.find((f) => f.name.startsWith("solution"));
      const readmeFile = folderContents.find((f) => f.name === "README.md");
      if (solutionFile) {
        existingSolutionSha = solutionFile.sha;
        solutionPath = solutionFile.path;
      }
      if (readmeFile) {
        readmeFile.sha;
        readmePath = readmeFile.path;
      }
    }
  }
  const solutionResult = await client.putFile(
    repo.owner,
    repo.name,
    solutionPath,
    fullCode,
    commitMessage,
    repo.defaultBranch,
    existingSolutionSha || void 0
  );
  const freshReadmeSha = await client.getFileSha(repo.owner, repo.name, readmePath, repo.defaultBranch);
  await client.putFile(
    repo.owner,
    repo.name,
    readmePath,
    readme,
    readmeMessage,
    repo.defaultBranch,
    freshReadmeSha || void 0
  );
  const encodedPath = solutionPath.split("/").map(encodeURIComponent).join("/");
  const fileUrl = `https://github.com/${repo.owner}/${repo.name}/blob/${repo.defaultBranch}/${encodedPath}`;
  return { ...solutionResult, repoPath: solutionPath, fileUrl };
}
async function updateRootReadme(auth, repo, stats) {
  const client = new GitHubClient(auth.accessToken);
  const platformTable = Object.entries(stats.byPlatform).filter(([, c]) => c > 0).map(([p, c]) => `| ${PLATFORM_NAMES[p] ?? p} | ${c} |`).join("\n");
  const diffEmojis = { easy: "🟢", medium: "🟡", hard: "🔴", unknown: "⚪" };
  const diffTable = ["easy", "medium", "hard"].map((d) => `| ${diffEmojis[d]} ${d.charAt(0).toUpperCase() + d.slice(1)} | ${stats.byDifficulty[d] ?? 0} |`).join("\n");
  const langTable = Object.entries(stats.byLanguage).filter(([lang, c]) => lang !== "unknown" && (c ?? 0) > 0).sort(([, a], [, b]) => (b ?? 0) - (a ?? 0)).map(([lang, c]) => {
    const name = LANGUAGE_META[lang]?.name ?? lang;
    return `| ${name} | ${c} |`;
  }).join("\n");
  const recentTable = stats.recentProblems.slice(0, 10).map((p, i) => {
    const diff = p.difficulty;
    const emoji = diffEmojis[diff] ?? "⚪";
    const platformName = PLATFORM_NAMES[p.platform] ?? p.platform;
    return `| ${i + 1} | [${p.title}](${p.url}) | ${platformName} | ${emoji} ${diff.charAt(0).toUpperCase() + diff.slice(1)} |`;
  }).join("\n");
  const totalEasy = stats.byDifficulty.easy ?? 0;
  const totalMedium = stats.byDifficulty.medium ?? 0;
  const totalHard = stats.byDifficulty.hard ?? 0;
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
${platformTable || "| — | — |"}

## 💻 By Language

| Language | Solutions |
|----------|----------|
${langTable || "| — | — |"}

## ⚡ By Difficulty

| Difficulty | Count |
|-----------|-------|
${diffTable}

---

## 🕐 Recently Solved

| # | Problem | Platform | Difficulty |
|---|---------|----------|-----------|
${recentTable || "| — | — | — | — |"}

---

*🤖 Auto-updated by [GreenDots](https://github.com/GitNinja4/GreenDots) · Last sync: ${(/* @__PURE__ */ new Date()).toISOString().replace("T", " ").slice(0, 16)} UTC*
`;
  const existingSha = await client.getFileSha(repo.owner, repo.name, "README.md", repo.defaultBranch);
  await client.putFile(
    repo.owner,
    repo.name,
    "README.md",
    readmeContent,
    `📊 Progress update · ${stats.totalSolved} solved · 🔥 ${stats.streak} day streak`,
    repo.defaultBranch,
    existingSha || void 0
  );
}
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * @name toDate
 * @category Common Helpers
 * @summary Convert the given argument to an instance of Date.
 *
 * @description
 * Convert the given argument to an instance of Date.
 *
 * If the argument is an instance of Date, the function returns its clone.
 *
 * If the argument is a number, it is treated as a timestamp.
 *
 * If the argument is none of the above, the function returns Invalid Date.
 *
 * **Note**: *all* Date arguments passed to any *date-fns* function is processed by `toDate`.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param argument - The value to convert
 *
 * @returns The parsed date in the local time zone
 *
 * @example
 * // Clone the date:
 * const result = toDate(new Date(2014, 1, 11, 11, 30, 30))
 * //=> Tue Feb 11 2014 11:30:30
 *
 * @example
 * // Convert the timestamp to date:
 * const result = toDate(1392098430000)
 * //=> Tue Feb 11 2014 11:30:30
 */
function toDate(argument) {
  const argStr = Object.prototype.toString.call(argument);

  // Clone the date
  if (
    argument instanceof Date ||
    (typeof argument === "object" && argStr === "[object Date]")
  ) {
    // Prevent the date to lose the milliseconds when passed to new Date() in IE10
    return new argument.constructor(+argument);
  } else if (
    typeof argument === "number" ||
    argStr === "[object Number]" ||
    typeof argument === "string" ||
    argStr === "[object String]"
  ) {
    // TODO: Can we get rid of as?
    return new Date(argument);
  } else {
    // TODO: Can we get rid of as?
    return new Date(NaN);
  }
}

/**
 * @name constructFrom
 * @category Generic Helpers
 * @summary Constructs a date using the reference date and the value
 *
 * @description
 * The function constructs a new date using the constructor from the reference
 * date and the given value. It helps to build generic functions that accept
 * date extensions.
 *
 * It defaults to `Date` if the passed reference date is a number or a string.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The reference date to take constructor from
 * @param value - The value to create the date
 *
 * @returns Date initialized using the given date and value
 *
 * @example
 * import { constructFrom } from 'date-fns'
 *
 * // A function that clones a date preserving the original type
 * function cloneDate<DateType extends Date(date: DateType): DateType {
 *   return constructFrom(
 *     date, // Use contrustor from the given date
 *     date.getTime() // Use the date value to create a new date
 *   )
 * }
 */
function constructFrom(date, value) {
  if (date instanceof Date) {
    return new date.constructor(value);
  } else {
    return new Date(value);
  }
}

/**
 * @name addDays
 * @category Day Helpers
 * @summary Add the specified number of days to the given date.
 *
 * @description
 * Add the specified number of days to the given date.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The date to be changed
 * @param amount - The amount of days to be added.
 *
 * @returns The new date with the days added
 *
 * @example
 * // Add 10 days to 1 September 2014:
 * const result = addDays(new Date(2014, 8, 1), 10)
 * //=> Thu Sep 11 2014 00:00:00
 */
function addDays(date, amount) {
  const _date = toDate(date);
  if (isNaN(amount)) return constructFrom(date, NaN);
  if (!amount) {
    // If 0 days, no-op to avoid changing times in the hour before end of DST
    return _date;
  }
  _date.setDate(_date.getDate() + amount);
  return _date;
}

/**
 * @module constants
 * @summary Useful constants
 * @description
 * Collection of useful date constants.
 *
 * The constants could be imported from `date-fns/constants`:
 *
 * ```ts
 * import { maxTime, minTime } from "./constants/date-fns/constants";
 *
 * function isAllowedTime(time) {
 *   return time <= maxTime && time >= minTime;
 * }
 * ```
 */


/**
 * @constant
 * @name millisecondsInWeek
 * @summary Milliseconds in 1 week.
 */
const millisecondsInWeek = 604800000;

/**
 * @constant
 * @name millisecondsInDay
 * @summary Milliseconds in 1 day.
 */
const millisecondsInDay = 86400000;

/**
 * @constant
 * @name millisecondsInMinute
 * @summary Milliseconds in 1 minute
 */
const millisecondsInMinute = 60000;

/**
 * @constant
 * @name millisecondsInHour
 * @summary Milliseconds in 1 hour
 */
const millisecondsInHour = 3600000;

let defaultOptions = {};

function getDefaultOptions() {
  return defaultOptions;
}

/**
 * The {@link startOfWeek} function options.
 */

/**
 * @name startOfWeek
 * @category Week Helpers
 * @summary Return the start of a week for the given date.
 *
 * @description
 * Return the start of a week for the given date.
 * The result will be in the local timezone.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The original date
 * @param options - An object with options
 *
 * @returns The start of a week
 *
 * @example
 * // The start of a week for 2 September 2014 11:55:00:
 * const result = startOfWeek(new Date(2014, 8, 2, 11, 55, 0))
 * //=> Sun Aug 31 2014 00:00:00
 *
 * @example
 * // If the week starts on Monday, the start of the week for 2 September 2014 11:55:00:
 * const result = startOfWeek(new Date(2014, 8, 2, 11, 55, 0), { weekStartsOn: 1 })
 * //=> Mon Sep 01 2014 00:00:00
 */
function startOfWeek(date, options) {
  const defaultOptions = getDefaultOptions();
  const weekStartsOn =
    options?.weekStartsOn ??
    options?.locale?.options?.weekStartsOn ??
    defaultOptions.weekStartsOn ??
    defaultOptions.locale?.options?.weekStartsOn ??
    0;

  const _date = toDate(date);
  const day = _date.getDay();
  const diff = (day < weekStartsOn ? 7 : 0) + day - weekStartsOn;

  _date.setDate(_date.getDate() - diff);
  _date.setHours(0, 0, 0, 0);
  return _date;
}

/**
 * @name startOfISOWeek
 * @category ISO Week Helpers
 * @summary Return the start of an ISO week for the given date.
 *
 * @description
 * Return the start of an ISO week for the given date.
 * The result will be in the local timezone.
 *
 * ISO week-numbering year: http://en.wikipedia.org/wiki/ISO_week_date
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The original date
 *
 * @returns The start of an ISO week
 *
 * @example
 * // The start of an ISO week for 2 September 2014 11:55:00:
 * const result = startOfISOWeek(new Date(2014, 8, 2, 11, 55, 0))
 * //=> Mon Sep 01 2014 00:00:00
 */
function startOfISOWeek(date) {
  return startOfWeek(date, { weekStartsOn: 1 });
}

/**
 * @name getISOWeekYear
 * @category ISO Week-Numbering Year Helpers
 * @summary Get the ISO week-numbering year of the given date.
 *
 * @description
 * Get the ISO week-numbering year of the given date,
 * which always starts 3 days before the year's first Thursday.
 *
 * ISO week-numbering year: http://en.wikipedia.org/wiki/ISO_week_date
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The given date
 *
 * @returns The ISO week-numbering year
 *
 * @example
 * // Which ISO-week numbering year is 2 January 2005?
 * const result = getISOWeekYear(new Date(2005, 0, 2))
 * //=> 2004
 */
function getISOWeekYear(date) {
  const _date = toDate(date);
  const year = _date.getFullYear();

  const fourthOfJanuaryOfNextYear = constructFrom(date, 0);
  fourthOfJanuaryOfNextYear.setFullYear(year + 1, 0, 4);
  fourthOfJanuaryOfNextYear.setHours(0, 0, 0, 0);
  const startOfNextYear = startOfISOWeek(fourthOfJanuaryOfNextYear);

  const fourthOfJanuaryOfThisYear = constructFrom(date, 0);
  fourthOfJanuaryOfThisYear.setFullYear(year, 0, 4);
  fourthOfJanuaryOfThisYear.setHours(0, 0, 0, 0);
  const startOfThisYear = startOfISOWeek(fourthOfJanuaryOfThisYear);

  if (_date.getTime() >= startOfNextYear.getTime()) {
    return year + 1;
  } else if (_date.getTime() >= startOfThisYear.getTime()) {
    return year;
  } else {
    return year - 1;
  }
}

/**
 * @name startOfDay
 * @category Day Helpers
 * @summary Return the start of a day for the given date.
 *
 * @description
 * Return the start of a day for the given date.
 * The result will be in the local timezone.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The original date
 *
 * @returns The start of a day
 *
 * @example
 * // The start of a day for 2 September 2014 11:55:00:
 * const result = startOfDay(new Date(2014, 8, 2, 11, 55, 0))
 * //=> Tue Sep 02 2014 00:00:00
 */
function startOfDay(date) {
  const _date = toDate(date);
  _date.setHours(0, 0, 0, 0);
  return _date;
}

/**
 * Google Chrome as of 67.0.3396.87 introduced timezones with offset that includes seconds.
 * They usually appear for dates that denote time before the timezones were introduced
 * (e.g. for 'Europe/Prague' timezone the offset is GMT+00:57:44 before 1 October 1891
 * and GMT+01:00:00 after that date)
 *
 * Date#getTimezoneOffset returns the offset in minutes and would return 57 for the example above,
 * which would lead to incorrect calculations.
 *
 * This function returns the timezone offset in milliseconds that takes seconds in account.
 */
function getTimezoneOffsetInMilliseconds(date) {
  const _date = toDate(date);
  const utcDate = new Date(
    Date.UTC(
      _date.getFullYear(),
      _date.getMonth(),
      _date.getDate(),
      _date.getHours(),
      _date.getMinutes(),
      _date.getSeconds(),
      _date.getMilliseconds(),
    ),
  );
  utcDate.setUTCFullYear(_date.getFullYear());
  return +date - +utcDate;
}

/**
 * @name differenceInCalendarDays
 * @category Day Helpers
 * @summary Get the number of calendar days between the given dates.
 *
 * @description
 * Get the number of calendar days between the given dates. This means that the times are removed
 * from the dates and then the difference in days is calculated.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param dateLeft - The later date
 * @param dateRight - The earlier date
 *
 * @returns The number of calendar days
 *
 * @example
 * // How many calendar days are between
 * // 2 July 2011 23:00:00 and 2 July 2012 00:00:00?
 * const result = differenceInCalendarDays(
 *   new Date(2012, 6, 2, 0, 0),
 *   new Date(2011, 6, 2, 23, 0)
 * )
 * //=> 366
 * // How many calendar days are between
 * // 2 July 2011 23:59:00 and 3 July 2011 00:01:00?
 * const result = differenceInCalendarDays(
 *   new Date(2011, 6, 3, 0, 1),
 *   new Date(2011, 6, 2, 23, 59)
 * )
 * //=> 1
 */
function differenceInCalendarDays(dateLeft, dateRight) {
  const startOfDayLeft = startOfDay(dateLeft);
  const startOfDayRight = startOfDay(dateRight);

  const timestampLeft =
    +startOfDayLeft - getTimezoneOffsetInMilliseconds(startOfDayLeft);
  const timestampRight =
    +startOfDayRight - getTimezoneOffsetInMilliseconds(startOfDayRight);

  // Round the number of days to the nearest integer because the number of
  // milliseconds in a day is not constant (e.g. it's different in the week of
  // the daylight saving time clock shift).
  return Math.round((timestampLeft - timestampRight) / millisecondsInDay);
}

/**
 * @name startOfISOWeekYear
 * @category ISO Week-Numbering Year Helpers
 * @summary Return the start of an ISO week-numbering year for the given date.
 *
 * @description
 * Return the start of an ISO week-numbering year,
 * which always starts 3 days before the year's first Thursday.
 * The result will be in the local timezone.
 *
 * ISO week-numbering year: http://en.wikipedia.org/wiki/ISO_week_date
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The original date
 *
 * @returns The start of an ISO week-numbering year
 *
 * @example
 * // The start of an ISO week-numbering year for 2 July 2005:
 * const result = startOfISOWeekYear(new Date(2005, 6, 2))
 * //=> Mon Jan 03 2005 00:00:00
 */
function startOfISOWeekYear(date) {
  const year = getISOWeekYear(date);
  const fourthOfJanuary = constructFrom(date, 0);
  fourthOfJanuary.setFullYear(year, 0, 4);
  fourthOfJanuary.setHours(0, 0, 0, 0);
  return startOfISOWeek(fourthOfJanuary);
}

/**
 * @name isDate
 * @category Common Helpers
 * @summary Is the given value a date?
 *
 * @description
 * Returns true if the given value is an instance of Date. The function works for dates transferred across iframes.
 *
 * @param value - The value to check
 *
 * @returns True if the given value is a date
 *
 * @example
 * // For a valid date:
 * const result = isDate(new Date())
 * //=> true
 *
 * @example
 * // For an invalid date:
 * const result = isDate(new Date(NaN))
 * //=> true
 *
 * @example
 * // For some value:
 * const result = isDate('2014-02-31')
 * //=> false
 *
 * @example
 * // For an object:
 * const result = isDate({})
 * //=> false
 */
function isDate(value) {
  return (
    value instanceof Date ||
    (typeof value === "object" &&
      Object.prototype.toString.call(value) === "[object Date]")
  );
}

/**
 * @name isValid
 * @category Common Helpers
 * @summary Is the given date valid?
 *
 * @description
 * Returns false if argument is Invalid Date and true otherwise.
 * Argument is converted to Date using `toDate`. See [toDate](https://date-fns.org/docs/toDate)
 * Invalid Date is a Date, whose time value is NaN.
 *
 * Time value of Date: http://es5.github.io/#x15.9.1.1
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The date to check
 *
 * @returns The date is valid
 *
 * @example
 * // For the valid date:
 * const result = isValid(new Date(2014, 1, 31))
 * //=> true
 *
 * @example
 * // For the value, convertable into a date:
 * const result = isValid(1393804800000)
 * //=> true
 *
 * @example
 * // For the invalid date:
 * const result = isValid(new Date(''))
 * //=> false
 */
function isValid(date) {
  if (!isDate(date) && typeof date !== "number") {
    return false;
  }
  const _date = toDate(date);
  return !isNaN(Number(_date));
}

/**
 * @name startOfMonth
 * @category Month Helpers
 * @summary Return the start of a month for the given date.
 *
 * @description
 * Return the start of a month for the given date.
 * The result will be in the local timezone.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The original date
 *
 * @returns The start of a month
 *
 * @example
 * // The start of a month for 2 September 2014 11:55:00:
 * const result = startOfMonth(new Date(2014, 8, 2, 11, 55, 0))
 * //=> Mon Sep 01 2014 00:00:00
 */
function startOfMonth(date) {
  const _date = toDate(date);
  _date.setDate(1);
  _date.setHours(0, 0, 0, 0);
  return _date;
}

/**
 * @name startOfYear
 * @category Year Helpers
 * @summary Return the start of a year for the given date.
 *
 * @description
 * Return the start of a year for the given date.
 * The result will be in the local timezone.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The original date
 *
 * @returns The start of a year
 *
 * @example
 * // The start of a year for 2 September 2014 11:55:00:
 * const result = startOfYear(new Date(2014, 8, 2, 11, 55, 00))
 * //=> Wed Jan 01 2014 00:00:00
 */
function startOfYear(date) {
  const cleanDate = toDate(date);
  const _date = constructFrom(date, 0);
  _date.setFullYear(cleanDate.getFullYear(), 0, 1);
  _date.setHours(0, 0, 0, 0);
  return _date;
}

const formatDistanceLocale = {
  lessThanXSeconds: {
    one: "less than a second",
    other: "less than {{count}} seconds",
  },

  xSeconds: {
    one: "1 second",
    other: "{{count}} seconds",
  },

  halfAMinute: "half a minute",

  lessThanXMinutes: {
    one: "less than a minute",
    other: "less than {{count}} minutes",
  },

  xMinutes: {
    one: "1 minute",
    other: "{{count}} minutes",
  },

  aboutXHours: {
    one: "about 1 hour",
    other: "about {{count}} hours",
  },

  xHours: {
    one: "1 hour",
    other: "{{count}} hours",
  },

  xDays: {
    one: "1 day",
    other: "{{count}} days",
  },

  aboutXWeeks: {
    one: "about 1 week",
    other: "about {{count}} weeks",
  },

  xWeeks: {
    one: "1 week",
    other: "{{count}} weeks",
  },

  aboutXMonths: {
    one: "about 1 month",
    other: "about {{count}} months",
  },

  xMonths: {
    one: "1 month",
    other: "{{count}} months",
  },

  aboutXYears: {
    one: "about 1 year",
    other: "about {{count}} years",
  },

  xYears: {
    one: "1 year",
    other: "{{count}} years",
  },

  overXYears: {
    one: "over 1 year",
    other: "over {{count}} years",
  },

  almostXYears: {
    one: "almost 1 year",
    other: "almost {{count}} years",
  },
};

const formatDistance = (token, count, options) => {
  let result;

  const tokenValue = formatDistanceLocale[token];
  if (typeof tokenValue === "string") {
    result = tokenValue;
  } else if (count === 1) {
    result = tokenValue.one;
  } else {
    result = tokenValue.other.replace("{{count}}", count.toString());
  }

  if (options?.addSuffix) {
    if (options.comparison && options.comparison > 0) {
      return "in " + result;
    } else {
      return result + " ago";
    }
  }

  return result;
};

function buildFormatLongFn(args) {
  return (options = {}) => {
    // TODO: Remove String()
    const width = options.width ? String(options.width) : args.defaultWidth;
    const format = args.formats[width] || args.formats[args.defaultWidth];
    return format;
  };
}

const dateFormats = {
  full: "EEEE, MMMM do, y",
  long: "MMMM do, y",
  medium: "MMM d, y",
  short: "MM/dd/yyyy",
};

const timeFormats = {
  full: "h:mm:ss a zzzz",
  long: "h:mm:ss a z",
  medium: "h:mm:ss a",
  short: "h:mm a",
};

const dateTimeFormats = {
  full: "{{date}} 'at' {{time}}",
  long: "{{date}} 'at' {{time}}",
  medium: "{{date}}, {{time}}",
  short: "{{date}}, {{time}}",
};

const formatLong = {
  date: buildFormatLongFn({
    formats: dateFormats,
    defaultWidth: "full",
  }),

  time: buildFormatLongFn({
    formats: timeFormats,
    defaultWidth: "full",
  }),

  dateTime: buildFormatLongFn({
    formats: dateTimeFormats,
    defaultWidth: "full",
  }),
};

const formatRelativeLocale = {
  lastWeek: "'last' eeee 'at' p",
  yesterday: "'yesterday at' p",
  today: "'today at' p",
  tomorrow: "'tomorrow at' p",
  nextWeek: "eeee 'at' p",
  other: "P",
};

const formatRelative = (token, _date, _baseDate, _options) =>
  formatRelativeLocale[token];

/* eslint-disable no-unused-vars */

/**
 * The localize function argument callback which allows to convert raw value to
 * the actual type.
 *
 * @param value - The value to convert
 *
 * @returns The converted value
 */

/**
 * The map of localized values for each width.
 */

/**
 * The index type of the locale unit value. It types conversion of units of
 * values that don't start at 0 (i.e. quarters).
 */

/**
 * Converts the unit value to the tuple of values.
 */

/**
 * The tuple of localized era values. The first element represents BC,
 * the second element represents AD.
 */

/**
 * The tuple of localized quarter values. The first element represents Q1.
 */

/**
 * The tuple of localized day values. The first element represents Sunday.
 */

/**
 * The tuple of localized month values. The first element represents January.
 */

function buildLocalizeFn(args) {
  return (value, options) => {
    const context = options?.context ? String(options.context) : "standalone";

    let valuesArray;
    if (context === "formatting" && args.formattingValues) {
      const defaultWidth = args.defaultFormattingWidth || args.defaultWidth;
      const width = options?.width ? String(options.width) : defaultWidth;

      valuesArray =
        args.formattingValues[width] || args.formattingValues[defaultWidth];
    } else {
      const defaultWidth = args.defaultWidth;
      const width = options?.width ? String(options.width) : args.defaultWidth;

      valuesArray = args.values[width] || args.values[defaultWidth];
    }
    const index = args.argumentCallback ? args.argumentCallback(value) : value;

    // @ts-expect-error - For some reason TypeScript just don't want to match it, no matter how hard we try. I challenge you to try to remove it!
    return valuesArray[index];
  };
}

const eraValues = {
  narrow: ["B", "A"],
  abbreviated: ["BC", "AD"],
  wide: ["Before Christ", "Anno Domini"],
};

const quarterValues = {
  narrow: ["1", "2", "3", "4"],
  abbreviated: ["Q1", "Q2", "Q3", "Q4"],
  wide: ["1st quarter", "2nd quarter", "3rd quarter", "4th quarter"],
};

// Note: in English, the names of days of the week and months are capitalized.
// If you are making a new locale based on this one, check if the same is true for the language you're working on.
// Generally, formatted dates should look like they are in the middle of a sentence,
// e.g. in Spanish language the weekdays and months should be in the lowercase.
const monthValues = {
  narrow: ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"],
  abbreviated: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ],

  wide: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
};

const dayValues = {
  narrow: ["S", "M", "T", "W", "T", "F", "S"],
  short: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  abbreviated: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  wide: [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ],
};

const dayPeriodValues = {
  narrow: {
    am: "a",
    pm: "p",
    midnight: "mi",
    noon: "n",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night",
  },
  abbreviated: {
    am: "AM",
    pm: "PM",
    midnight: "midnight",
    noon: "noon",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night",
  },
  wide: {
    am: "a.m.",
    pm: "p.m.",
    midnight: "midnight",
    noon: "noon",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night",
  },
};

const formattingDayPeriodValues = {
  narrow: {
    am: "a",
    pm: "p",
    midnight: "mi",
    noon: "n",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night",
  },
  abbreviated: {
    am: "AM",
    pm: "PM",
    midnight: "midnight",
    noon: "noon",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night",
  },
  wide: {
    am: "a.m.",
    pm: "p.m.",
    midnight: "midnight",
    noon: "noon",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night",
  },
};

const ordinalNumber = (dirtyNumber, _options) => {
  const number = Number(dirtyNumber);

  // If ordinal numbers depend on context, for example,
  // if they are different for different grammatical genders,
  // use `options.unit`.
  //
  // `unit` can be 'year', 'quarter', 'month', 'week', 'date', 'dayOfYear',
  // 'day', 'hour', 'minute', 'second'.

  const rem100 = number % 100;
  if (rem100 > 20 || rem100 < 10) {
    switch (rem100 % 10) {
      case 1:
        return number + "st";
      case 2:
        return number + "nd";
      case 3:
        return number + "rd";
    }
  }
  return number + "th";
};

const localize = {
  ordinalNumber,

  era: buildLocalizeFn({
    values: eraValues,
    defaultWidth: "wide",
  }),

  quarter: buildLocalizeFn({
    values: quarterValues,
    defaultWidth: "wide",
    argumentCallback: (quarter) => quarter - 1,
  }),

  month: buildLocalizeFn({
    values: monthValues,
    defaultWidth: "wide",
  }),

  day: buildLocalizeFn({
    values: dayValues,
    defaultWidth: "wide",
  }),

  dayPeriod: buildLocalizeFn({
    values: dayPeriodValues,
    defaultWidth: "wide",
    formattingValues: formattingDayPeriodValues,
    defaultFormattingWidth: "wide",
  }),
};

function buildMatchFn(args) {
  return (string, options = {}) => {
    const width = options.width;

    const matchPattern =
      (width && args.matchPatterns[width]) ||
      args.matchPatterns[args.defaultMatchWidth];
    const matchResult = string.match(matchPattern);

    if (!matchResult) {
      return null;
    }
    const matchedString = matchResult[0];

    const parsePatterns =
      (width && args.parsePatterns[width]) ||
      args.parsePatterns[args.defaultParseWidth];

    const key = Array.isArray(parsePatterns)
      ? findIndex(parsePatterns, (pattern) => pattern.test(matchedString))
      : // eslint-disable-next-line @typescript-eslint/no-explicit-any -- I challange you to fix the type
        findKey(parsePatterns, (pattern) => pattern.test(matchedString));

    let value;

    value = args.valueCallback ? args.valueCallback(key) : key;
    value = options.valueCallback
      ? // eslint-disable-next-line @typescript-eslint/no-explicit-any -- I challange you to fix the type
        options.valueCallback(value)
      : value;

    const rest = string.slice(matchedString.length);

    return { value, rest };
  };
}

function findKey(object, predicate) {
  for (const key in object) {
    if (
      Object.prototype.hasOwnProperty.call(object, key) &&
      predicate(object[key])
    ) {
      return key;
    }
  }
  return undefined;
}

function findIndex(array, predicate) {
  for (let key = 0; key < array.length; key++) {
    if (predicate(array[key])) {
      return key;
    }
  }
  return undefined;
}

function buildMatchPatternFn(args) {
  return (string, options = {}) => {
    const matchResult = string.match(args.matchPattern);
    if (!matchResult) return null;
    const matchedString = matchResult[0];

    const parseResult = string.match(args.parsePattern);
    if (!parseResult) return null;
    let value = args.valueCallback
      ? args.valueCallback(parseResult[0])
      : parseResult[0];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- I challange you to fix the type
    value = options.valueCallback ? options.valueCallback(value) : value;

    const rest = string.slice(matchedString.length);

    return { value, rest };
  };
}

const matchOrdinalNumberPattern = /^(\d+)(th|st|nd|rd)?/i;
const parseOrdinalNumberPattern = /\d+/i;

const matchEraPatterns = {
  narrow: /^(b|a)/i,
  abbreviated: /^(b\.?\s?c\.?|b\.?\s?c\.?\s?e\.?|a\.?\s?d\.?|c\.?\s?e\.?)/i,
  wide: /^(before christ|before common era|anno domini|common era)/i,
};
const parseEraPatterns = {
  any: [/^b/i, /^(a|c)/i],
};

const matchQuarterPatterns = {
  narrow: /^[1234]/i,
  abbreviated: /^q[1234]/i,
  wide: /^[1234](th|st|nd|rd)? quarter/i,
};
const parseQuarterPatterns = {
  any: [/1/i, /2/i, /3/i, /4/i],
};

const matchMonthPatterns = {
  narrow: /^[jfmasond]/i,
  abbreviated: /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i,
  wide: /^(january|february|march|april|may|june|july|august|september|october|november|december)/i,
};
const parseMonthPatterns = {
  narrow: [
    /^j/i,
    /^f/i,
    /^m/i,
    /^a/i,
    /^m/i,
    /^j/i,
    /^j/i,
    /^a/i,
    /^s/i,
    /^o/i,
    /^n/i,
    /^d/i,
  ],

  any: [
    /^ja/i,
    /^f/i,
    /^mar/i,
    /^ap/i,
    /^may/i,
    /^jun/i,
    /^jul/i,
    /^au/i,
    /^s/i,
    /^o/i,
    /^n/i,
    /^d/i,
  ],
};

const matchDayPatterns = {
  narrow: /^[smtwf]/i,
  short: /^(su|mo|tu|we|th|fr|sa)/i,
  abbreviated: /^(sun|mon|tue|wed|thu|fri|sat)/i,
  wide: /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/i,
};
const parseDayPatterns = {
  narrow: [/^s/i, /^m/i, /^t/i, /^w/i, /^t/i, /^f/i, /^s/i],
  any: [/^su/i, /^m/i, /^tu/i, /^w/i, /^th/i, /^f/i, /^sa/i],
};

const matchDayPeriodPatterns = {
  narrow: /^(a|p|mi|n|(in the|at) (morning|afternoon|evening|night))/i,
  any: /^([ap]\.?\s?m\.?|midnight|noon|(in the|at) (morning|afternoon|evening|night))/i,
};
const parseDayPeriodPatterns = {
  any: {
    am: /^a/i,
    pm: /^p/i,
    midnight: /^mi/i,
    noon: /^no/i,
    morning: /morning/i,
    afternoon: /afternoon/i,
    evening: /evening/i,
    night: /night/i,
  },
};

const match = {
  ordinalNumber: buildMatchPatternFn({
    matchPattern: matchOrdinalNumberPattern,
    parsePattern: parseOrdinalNumberPattern,
    valueCallback: (value) => parseInt(value, 10),
  }),

  era: buildMatchFn({
    matchPatterns: matchEraPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseEraPatterns,
    defaultParseWidth: "any",
  }),

  quarter: buildMatchFn({
    matchPatterns: matchQuarterPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseQuarterPatterns,
    defaultParseWidth: "any",
    valueCallback: (index) => index + 1,
  }),

  month: buildMatchFn({
    matchPatterns: matchMonthPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseMonthPatterns,
    defaultParseWidth: "any",
  }),

  day: buildMatchFn({
    matchPatterns: matchDayPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseDayPatterns,
    defaultParseWidth: "any",
  }),

  dayPeriod: buildMatchFn({
    matchPatterns: matchDayPeriodPatterns,
    defaultMatchWidth: "any",
    parsePatterns: parseDayPeriodPatterns,
    defaultParseWidth: "any",
  }),
};

/**
 * @category Locales
 * @summary English locale (United States).
 * @language English
 * @iso-639-2 eng
 * @author Sasha Koss [@kossnocorp](https://github.com/kossnocorp)
 * @author Lesha Koss [@leshakoss](https://github.com/leshakoss)
 */
const enUS = {
  code: "en-US",
  formatDistance: formatDistance,
  formatLong: formatLong,
  formatRelative: formatRelative,
  localize: localize,
  match: match,
  options: {
    weekStartsOn: 0 /* Sunday */,
    firstWeekContainsDate: 1,
  },
};

/**
 * @name getDayOfYear
 * @category Day Helpers
 * @summary Get the day of the year of the given date.
 *
 * @description
 * Get the day of the year of the given date.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The given date
 *
 * @returns The day of year
 *
 * @example
 * // Which day of the year is 2 July 2014?
 * const result = getDayOfYear(new Date(2014, 6, 2))
 * //=> 183
 */
function getDayOfYear(date) {
  const _date = toDate(date);
  const diff = differenceInCalendarDays(_date, startOfYear(_date));
  const dayOfYear = diff + 1;
  return dayOfYear;
}

/**
 * @name getISOWeek
 * @category ISO Week Helpers
 * @summary Get the ISO week of the given date.
 *
 * @description
 * Get the ISO week of the given date.
 *
 * ISO week-numbering year: http://en.wikipedia.org/wiki/ISO_week_date
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The given date
 *
 * @returns The ISO week
 *
 * @example
 * // Which week of the ISO-week numbering year is 2 January 2005?
 * const result = getISOWeek(new Date(2005, 0, 2))
 * //=> 53
 */
function getISOWeek(date) {
  const _date = toDate(date);
  const diff = +startOfISOWeek(_date) - +startOfISOWeekYear(_date);

  // Round the number of weeks to the nearest integer because the number of
  // milliseconds in a week is not constant (e.g. it's different in the week of
  // the daylight saving time clock shift).
  return Math.round(diff / millisecondsInWeek) + 1;
}

/**
 * The {@link getWeekYear} function options.
 */

/**
 * @name getWeekYear
 * @category Week-Numbering Year Helpers
 * @summary Get the local week-numbering year of the given date.
 *
 * @description
 * Get the local week-numbering year of the given date.
 * The exact calculation depends on the values of
 * `options.weekStartsOn` (which is the index of the first day of the week)
 * and `options.firstWeekContainsDate` (which is the day of January, which is always in
 * the first week of the week-numbering year)
 *
 * Week numbering: https://en.wikipedia.org/wiki/Week#The_ISO_week_date_system
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The given date
 * @param options - An object with options.
 *
 * @returns The local week-numbering year
 *
 * @example
 * // Which week numbering year is 26 December 2004 with the default settings?
 * const result = getWeekYear(new Date(2004, 11, 26))
 * //=> 2005
 *
 * @example
 * // Which week numbering year is 26 December 2004 if week starts on Saturday?
 * const result = getWeekYear(new Date(2004, 11, 26), { weekStartsOn: 6 })
 * //=> 2004
 *
 * @example
 * // Which week numbering year is 26 December 2004 if the first week contains 4 January?
 * const result = getWeekYear(new Date(2004, 11, 26), { firstWeekContainsDate: 4 })
 * //=> 2004
 */
function getWeekYear(date, options) {
  const _date = toDate(date);
  const year = _date.getFullYear();

  const defaultOptions = getDefaultOptions();
  const firstWeekContainsDate =
    options?.firstWeekContainsDate ??
    options?.locale?.options?.firstWeekContainsDate ??
    defaultOptions.firstWeekContainsDate ??
    defaultOptions.locale?.options?.firstWeekContainsDate ??
    1;

  const firstWeekOfNextYear = constructFrom(date, 0);
  firstWeekOfNextYear.setFullYear(year + 1, 0, firstWeekContainsDate);
  firstWeekOfNextYear.setHours(0, 0, 0, 0);
  const startOfNextYear = startOfWeek(firstWeekOfNextYear, options);

  const firstWeekOfThisYear = constructFrom(date, 0);
  firstWeekOfThisYear.setFullYear(year, 0, firstWeekContainsDate);
  firstWeekOfThisYear.setHours(0, 0, 0, 0);
  const startOfThisYear = startOfWeek(firstWeekOfThisYear, options);

  if (_date.getTime() >= startOfNextYear.getTime()) {
    return year + 1;
  } else if (_date.getTime() >= startOfThisYear.getTime()) {
    return year;
  } else {
    return year - 1;
  }
}

/**
 * The {@link startOfWeekYear} function options.
 */

/**
 * @name startOfWeekYear
 * @category Week-Numbering Year Helpers
 * @summary Return the start of a local week-numbering year for the given date.
 *
 * @description
 * Return the start of a local week-numbering year.
 * The exact calculation depends on the values of
 * `options.weekStartsOn` (which is the index of the first day of the week)
 * and `options.firstWeekContainsDate` (which is the day of January, which is always in
 * the first week of the week-numbering year)
 *
 * Week numbering: https://en.wikipedia.org/wiki/Week#The_ISO_week_date_system
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The original date
 * @param options - An object with options
 *
 * @returns The start of a week-numbering year
 *
 * @example
 * // The start of an a week-numbering year for 2 July 2005 with default settings:
 * const result = startOfWeekYear(new Date(2005, 6, 2))
 * //=> Sun Dec 26 2004 00:00:00
 *
 * @example
 * // The start of a week-numbering year for 2 July 2005
 * // if Monday is the first day of week
 * // and 4 January is always in the first week of the year:
 * const result = startOfWeekYear(new Date(2005, 6, 2), {
 *   weekStartsOn: 1,
 *   firstWeekContainsDate: 4
 * })
 * //=> Mon Jan 03 2005 00:00:00
 */
function startOfWeekYear(date, options) {
  const defaultOptions = getDefaultOptions();
  const firstWeekContainsDate =
    options?.firstWeekContainsDate ??
    options?.locale?.options?.firstWeekContainsDate ??
    defaultOptions.firstWeekContainsDate ??
    defaultOptions.locale?.options?.firstWeekContainsDate ??
    1;

  const year = getWeekYear(date, options);
  const firstWeek = constructFrom(date, 0);
  firstWeek.setFullYear(year, 0, firstWeekContainsDate);
  firstWeek.setHours(0, 0, 0, 0);
  const _date = startOfWeek(firstWeek, options);
  return _date;
}

/**
 * The {@link getWeek} function options.
 */

/**
 * @name getWeek
 * @category Week Helpers
 * @summary Get the local week index of the given date.
 *
 * @description
 * Get the local week index of the given date.
 * The exact calculation depends on the values of
 * `options.weekStartsOn` (which is the index of the first day of the week)
 * and `options.firstWeekContainsDate` (which is the day of January, which is always in
 * the first week of the week-numbering year)
 *
 * Week numbering: https://en.wikipedia.org/wiki/Week#The_ISO_week_date_system
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The given date
 * @param options - An object with options
 *
 * @returns The week
 *
 * @example
 * // Which week of the local week numbering year is 2 January 2005 with default options?
 * const result = getWeek(new Date(2005, 0, 2))
 * //=> 2
 *
 * @example
 * // Which week of the local week numbering year is 2 January 2005,
 * // if Monday is the first day of the week,
 * // and the first week of the year always contains 4 January?
 * const result = getWeek(new Date(2005, 0, 2), {
 *   weekStartsOn: 1,
 *   firstWeekContainsDate: 4
 * })
 * //=> 53
 */

function getWeek(date, options) {
  const _date = toDate(date);
  const diff = +startOfWeek(_date, options) - +startOfWeekYear(_date, options);

  // Round the number of weeks to the nearest integer because the number of
  // milliseconds in a week is not constant (e.g. it's different in the week of
  // the daylight saving time clock shift).
  return Math.round(diff / millisecondsInWeek) + 1;
}

function addLeadingZeros(number, targetLength) {
  const sign = number < 0 ? "-" : "";
  const output = Math.abs(number).toString().padStart(targetLength, "0");
  return sign + output;
}

/*
 * |     | Unit                           |     | Unit                           |
 * |-----|--------------------------------|-----|--------------------------------|
 * |  a  | AM, PM                         |  A* |                                |
 * |  d  | Day of month                   |  D  |                                |
 * |  h  | Hour [1-12]                    |  H  | Hour [0-23]                    |
 * |  m  | Minute                         |  M  | Month                          |
 * |  s  | Second                         |  S  | Fraction of second             |
 * |  y  | Year (abs)                     |  Y  |                                |
 *
 * Letters marked by * are not implemented but reserved by Unicode standard.
 */

const lightFormatters = {
  // Year
  y(date, token) {
    // From http://www.unicode.org/reports/tr35/tr35-31/tr35-dates.html#Date_Format_tokens
    // | Year     |     y | yy |   yyy |  yyyy | yyyyy |
    // |----------|-------|----|-------|-------|-------|
    // | AD 1     |     1 | 01 |   001 |  0001 | 00001 |
    // | AD 12    |    12 | 12 |   012 |  0012 | 00012 |
    // | AD 123   |   123 | 23 |   123 |  0123 | 00123 |
    // | AD 1234  |  1234 | 34 |  1234 |  1234 | 01234 |
    // | AD 12345 | 12345 | 45 | 12345 | 12345 | 12345 |

    const signedYear = date.getFullYear();
    // Returns 1 for 1 BC (which is year 0 in JavaScript)
    const year = signedYear > 0 ? signedYear : 1 - signedYear;
    return addLeadingZeros(token === "yy" ? year % 100 : year, token.length);
  },

  // Month
  M(date, token) {
    const month = date.getMonth();
    return token === "M" ? String(month + 1) : addLeadingZeros(month + 1, 2);
  },

  // Day of the month
  d(date, token) {
    return addLeadingZeros(date.getDate(), token.length);
  },

  // AM or PM
  a(date, token) {
    const dayPeriodEnumValue = date.getHours() / 12 >= 1 ? "pm" : "am";

    switch (token) {
      case "a":
      case "aa":
        return dayPeriodEnumValue.toUpperCase();
      case "aaa":
        return dayPeriodEnumValue;
      case "aaaaa":
        return dayPeriodEnumValue[0];
      case "aaaa":
      default:
        return dayPeriodEnumValue === "am" ? "a.m." : "p.m.";
    }
  },

  // Hour [1-12]
  h(date, token) {
    return addLeadingZeros(date.getHours() % 12 || 12, token.length);
  },

  // Hour [0-23]
  H(date, token) {
    return addLeadingZeros(date.getHours(), token.length);
  },

  // Minute
  m(date, token) {
    return addLeadingZeros(date.getMinutes(), token.length);
  },

  // Second
  s(date, token) {
    return addLeadingZeros(date.getSeconds(), token.length);
  },

  // Fraction of second
  S(date, token) {
    const numberOfDigits = token.length;
    const milliseconds = date.getMilliseconds();
    const fractionalSeconds = Math.trunc(
      milliseconds * Math.pow(10, numberOfDigits - 3),
    );
    return addLeadingZeros(fractionalSeconds, token.length);
  },
};

const dayPeriodEnum = {
  midnight: "midnight",
  noon: "noon",
  morning: "morning",
  afternoon: "afternoon",
  evening: "evening",
  night: "night",
};

/*
 * |     | Unit                           |     | Unit                           |
 * |-----|--------------------------------|-----|--------------------------------|
 * |  a  | AM, PM                         |  A* | Milliseconds in day            |
 * |  b  | AM, PM, noon, midnight         |  B  | Flexible day period            |
 * |  c  | Stand-alone local day of week  |  C* | Localized hour w/ day period   |
 * |  d  | Day of month                   |  D  | Day of year                    |
 * |  e  | Local day of week              |  E  | Day of week                    |
 * |  f  |                                |  F* | Day of week in month           |
 * |  g* | Modified Julian day            |  G  | Era                            |
 * |  h  | Hour [1-12]                    |  H  | Hour [0-23]                    |
 * |  i! | ISO day of week                |  I! | ISO week of year               |
 * |  j* | Localized hour w/ day period   |  J* | Localized hour w/o day period  |
 * |  k  | Hour [1-24]                    |  K  | Hour [0-11]                    |
 * |  l* | (deprecated)                   |  L  | Stand-alone month              |
 * |  m  | Minute                         |  M  | Month                          |
 * |  n  |                                |  N  |                                |
 * |  o! | Ordinal number modifier        |  O  | Timezone (GMT)                 |
 * |  p! | Long localized time            |  P! | Long localized date            |
 * |  q  | Stand-alone quarter            |  Q  | Quarter                        |
 * |  r* | Related Gregorian year         |  R! | ISO week-numbering year        |
 * |  s  | Second                         |  S  | Fraction of second             |
 * |  t! | Seconds timestamp              |  T! | Milliseconds timestamp         |
 * |  u  | Extended year                  |  U* | Cyclic year                    |
 * |  v* | Timezone (generic non-locat.)  |  V* | Timezone (location)            |
 * |  w  | Local week of year             |  W* | Week of month                  |
 * |  x  | Timezone (ISO-8601 w/o Z)      |  X  | Timezone (ISO-8601)            |
 * |  y  | Year (abs)                     |  Y  | Local week-numbering year      |
 * |  z  | Timezone (specific non-locat.) |  Z* | Timezone (aliases)             |
 *
 * Letters marked by * are not implemented but reserved by Unicode standard.
 *
 * Letters marked by ! are non-standard, but implemented by date-fns:
 * - `o` modifies the previous token to turn it into an ordinal (see `format` docs)
 * - `i` is ISO day of week. For `i` and `ii` is returns numeric ISO week days,
 *   i.e. 7 for Sunday, 1 for Monday, etc.
 * - `I` is ISO week of year, as opposed to `w` which is local week of year.
 * - `R` is ISO week-numbering year, as opposed to `Y` which is local week-numbering year.
 *   `R` is supposed to be used in conjunction with `I` and `i`
 *   for universal ISO week-numbering date, whereas
 *   `Y` is supposed to be used in conjunction with `w` and `e`
 *   for week-numbering date specific to the locale.
 * - `P` is long localized date format
 * - `p` is long localized time format
 */

const formatters = {
  // Era
  G: function (date, token, localize) {
    const era = date.getFullYear() > 0 ? 1 : 0;
    switch (token) {
      // AD, BC
      case "G":
      case "GG":
      case "GGG":
        return localize.era(era, { width: "abbreviated" });
      // A, B
      case "GGGGG":
        return localize.era(era, { width: "narrow" });
      // Anno Domini, Before Christ
      case "GGGG":
      default:
        return localize.era(era, { width: "wide" });
    }
  },

  // Year
  y: function (date, token, localize) {
    // Ordinal number
    if (token === "yo") {
      const signedYear = date.getFullYear();
      // Returns 1 for 1 BC (which is year 0 in JavaScript)
      const year = signedYear > 0 ? signedYear : 1 - signedYear;
      return localize.ordinalNumber(year, { unit: "year" });
    }

    return lightFormatters.y(date, token);
  },

  // Local week-numbering year
  Y: function (date, token, localize, options) {
    const signedWeekYear = getWeekYear(date, options);
    // Returns 1 for 1 BC (which is year 0 in JavaScript)
    const weekYear = signedWeekYear > 0 ? signedWeekYear : 1 - signedWeekYear;

    // Two digit year
    if (token === "YY") {
      const twoDigitYear = weekYear % 100;
      return addLeadingZeros(twoDigitYear, 2);
    }

    // Ordinal number
    if (token === "Yo") {
      return localize.ordinalNumber(weekYear, { unit: "year" });
    }

    // Padding
    return addLeadingZeros(weekYear, token.length);
  },

  // ISO week-numbering year
  R: function (date, token) {
    const isoWeekYear = getISOWeekYear(date);

    // Padding
    return addLeadingZeros(isoWeekYear, token.length);
  },

  // Extended year. This is a single number designating the year of this calendar system.
  // The main difference between `y` and `u` localizers are B.C. years:
  // | Year | `y` | `u` |
  // |------|-----|-----|
  // | AC 1 |   1 |   1 |
  // | BC 1 |   1 |   0 |
  // | BC 2 |   2 |  -1 |
  // Also `yy` always returns the last two digits of a year,
  // while `uu` pads single digit years to 2 characters and returns other years unchanged.
  u: function (date, token) {
    const year = date.getFullYear();
    return addLeadingZeros(year, token.length);
  },

  // Quarter
  Q: function (date, token, localize) {
    const quarter = Math.ceil((date.getMonth() + 1) / 3);
    switch (token) {
      // 1, 2, 3, 4
      case "Q":
        return String(quarter);
      // 01, 02, 03, 04
      case "QQ":
        return addLeadingZeros(quarter, 2);
      // 1st, 2nd, 3rd, 4th
      case "Qo":
        return localize.ordinalNumber(quarter, { unit: "quarter" });
      // Q1, Q2, Q3, Q4
      case "QQQ":
        return localize.quarter(quarter, {
          width: "abbreviated",
          context: "formatting",
        });
      // 1, 2, 3, 4 (narrow quarter; could be not numerical)
      case "QQQQQ":
        return localize.quarter(quarter, {
          width: "narrow",
          context: "formatting",
        });
      // 1st quarter, 2nd quarter, ...
      case "QQQQ":
      default:
        return localize.quarter(quarter, {
          width: "wide",
          context: "formatting",
        });
    }
  },

  // Stand-alone quarter
  q: function (date, token, localize) {
    const quarter = Math.ceil((date.getMonth() + 1) / 3);
    switch (token) {
      // 1, 2, 3, 4
      case "q":
        return String(quarter);
      // 01, 02, 03, 04
      case "qq":
        return addLeadingZeros(quarter, 2);
      // 1st, 2nd, 3rd, 4th
      case "qo":
        return localize.ordinalNumber(quarter, { unit: "quarter" });
      // Q1, Q2, Q3, Q4
      case "qqq":
        return localize.quarter(quarter, {
          width: "abbreviated",
          context: "standalone",
        });
      // 1, 2, 3, 4 (narrow quarter; could be not numerical)
      case "qqqqq":
        return localize.quarter(quarter, {
          width: "narrow",
          context: "standalone",
        });
      // 1st quarter, 2nd quarter, ...
      case "qqqq":
      default:
        return localize.quarter(quarter, {
          width: "wide",
          context: "standalone",
        });
    }
  },

  // Month
  M: function (date, token, localize) {
    const month = date.getMonth();
    switch (token) {
      case "M":
      case "MM":
        return lightFormatters.M(date, token);
      // 1st, 2nd, ..., 12th
      case "Mo":
        return localize.ordinalNumber(month + 1, { unit: "month" });
      // Jan, Feb, ..., Dec
      case "MMM":
        return localize.month(month, {
          width: "abbreviated",
          context: "formatting",
        });
      // J, F, ..., D
      case "MMMMM":
        return localize.month(month, {
          width: "narrow",
          context: "formatting",
        });
      // January, February, ..., December
      case "MMMM":
      default:
        return localize.month(month, { width: "wide", context: "formatting" });
    }
  },

  // Stand-alone month
  L: function (date, token, localize) {
    const month = date.getMonth();
    switch (token) {
      // 1, 2, ..., 12
      case "L":
        return String(month + 1);
      // 01, 02, ..., 12
      case "LL":
        return addLeadingZeros(month + 1, 2);
      // 1st, 2nd, ..., 12th
      case "Lo":
        return localize.ordinalNumber(month + 1, { unit: "month" });
      // Jan, Feb, ..., Dec
      case "LLL":
        return localize.month(month, {
          width: "abbreviated",
          context: "standalone",
        });
      // J, F, ..., D
      case "LLLLL":
        return localize.month(month, {
          width: "narrow",
          context: "standalone",
        });
      // January, February, ..., December
      case "LLLL":
      default:
        return localize.month(month, { width: "wide", context: "standalone" });
    }
  },

  // Local week of year
  w: function (date, token, localize, options) {
    const week = getWeek(date, options);

    if (token === "wo") {
      return localize.ordinalNumber(week, { unit: "week" });
    }

    return addLeadingZeros(week, token.length);
  },

  // ISO week of year
  I: function (date, token, localize) {
    const isoWeek = getISOWeek(date);

    if (token === "Io") {
      return localize.ordinalNumber(isoWeek, { unit: "week" });
    }

    return addLeadingZeros(isoWeek, token.length);
  },

  // Day of the month
  d: function (date, token, localize) {
    if (token === "do") {
      return localize.ordinalNumber(date.getDate(), { unit: "date" });
    }

    return lightFormatters.d(date, token);
  },

  // Day of year
  D: function (date, token, localize) {
    const dayOfYear = getDayOfYear(date);

    if (token === "Do") {
      return localize.ordinalNumber(dayOfYear, { unit: "dayOfYear" });
    }

    return addLeadingZeros(dayOfYear, token.length);
  },

  // Day of week
  E: function (date, token, localize) {
    const dayOfWeek = date.getDay();
    switch (token) {
      // Tue
      case "E":
      case "EE":
      case "EEE":
        return localize.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting",
        });
      // T
      case "EEEEE":
        return localize.day(dayOfWeek, {
          width: "narrow",
          context: "formatting",
        });
      // Tu
      case "EEEEEE":
        return localize.day(dayOfWeek, {
          width: "short",
          context: "formatting",
        });
      // Tuesday
      case "EEEE":
      default:
        return localize.day(dayOfWeek, {
          width: "wide",
          context: "formatting",
        });
    }
  },

  // Local day of week
  e: function (date, token, localize, options) {
    const dayOfWeek = date.getDay();
    const localDayOfWeek = (dayOfWeek - options.weekStartsOn + 8) % 7 || 7;
    switch (token) {
      // Numerical value (Nth day of week with current locale or weekStartsOn)
      case "e":
        return String(localDayOfWeek);
      // Padded numerical value
      case "ee":
        return addLeadingZeros(localDayOfWeek, 2);
      // 1st, 2nd, ..., 7th
      case "eo":
        return localize.ordinalNumber(localDayOfWeek, { unit: "day" });
      case "eee":
        return localize.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting",
        });
      // T
      case "eeeee":
        return localize.day(dayOfWeek, {
          width: "narrow",
          context: "formatting",
        });
      // Tu
      case "eeeeee":
        return localize.day(dayOfWeek, {
          width: "short",
          context: "formatting",
        });
      // Tuesday
      case "eeee":
      default:
        return localize.day(dayOfWeek, {
          width: "wide",
          context: "formatting",
        });
    }
  },

  // Stand-alone local day of week
  c: function (date, token, localize, options) {
    const dayOfWeek = date.getDay();
    const localDayOfWeek = (dayOfWeek - options.weekStartsOn + 8) % 7 || 7;
    switch (token) {
      // Numerical value (same as in `e`)
      case "c":
        return String(localDayOfWeek);
      // Padded numerical value
      case "cc":
        return addLeadingZeros(localDayOfWeek, token.length);
      // 1st, 2nd, ..., 7th
      case "co":
        return localize.ordinalNumber(localDayOfWeek, { unit: "day" });
      case "ccc":
        return localize.day(dayOfWeek, {
          width: "abbreviated",
          context: "standalone",
        });
      // T
      case "ccccc":
        return localize.day(dayOfWeek, {
          width: "narrow",
          context: "standalone",
        });
      // Tu
      case "cccccc":
        return localize.day(dayOfWeek, {
          width: "short",
          context: "standalone",
        });
      // Tuesday
      case "cccc":
      default:
        return localize.day(dayOfWeek, {
          width: "wide",
          context: "standalone",
        });
    }
  },

  // ISO day of week
  i: function (date, token, localize) {
    const dayOfWeek = date.getDay();
    const isoDayOfWeek = dayOfWeek === 0 ? 7 : dayOfWeek;
    switch (token) {
      // 2
      case "i":
        return String(isoDayOfWeek);
      // 02
      case "ii":
        return addLeadingZeros(isoDayOfWeek, token.length);
      // 2nd
      case "io":
        return localize.ordinalNumber(isoDayOfWeek, { unit: "day" });
      // Tue
      case "iii":
        return localize.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting",
        });
      // T
      case "iiiii":
        return localize.day(dayOfWeek, {
          width: "narrow",
          context: "formatting",
        });
      // Tu
      case "iiiiii":
        return localize.day(dayOfWeek, {
          width: "short",
          context: "formatting",
        });
      // Tuesday
      case "iiii":
      default:
        return localize.day(dayOfWeek, {
          width: "wide",
          context: "formatting",
        });
    }
  },

  // AM or PM
  a: function (date, token, localize) {
    const hours = date.getHours();
    const dayPeriodEnumValue = hours / 12 >= 1 ? "pm" : "am";

    switch (token) {
      case "a":
      case "aa":
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting",
        });
      case "aaa":
        return localize
          .dayPeriod(dayPeriodEnumValue, {
            width: "abbreviated",
            context: "formatting",
          })
          .toLowerCase();
      case "aaaaa":
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting",
        });
      case "aaaa":
      default:
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting",
        });
    }
  },

  // AM, PM, midnight, noon
  b: function (date, token, localize) {
    const hours = date.getHours();
    let dayPeriodEnumValue;
    if (hours === 12) {
      dayPeriodEnumValue = dayPeriodEnum.noon;
    } else if (hours === 0) {
      dayPeriodEnumValue = dayPeriodEnum.midnight;
    } else {
      dayPeriodEnumValue = hours / 12 >= 1 ? "pm" : "am";
    }

    switch (token) {
      case "b":
      case "bb":
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting",
        });
      case "bbb":
        return localize
          .dayPeriod(dayPeriodEnumValue, {
            width: "abbreviated",
            context: "formatting",
          })
          .toLowerCase();
      case "bbbbb":
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting",
        });
      case "bbbb":
      default:
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting",
        });
    }
  },

  // in the morning, in the afternoon, in the evening, at night
  B: function (date, token, localize) {
    const hours = date.getHours();
    let dayPeriodEnumValue;
    if (hours >= 17) {
      dayPeriodEnumValue = dayPeriodEnum.evening;
    } else if (hours >= 12) {
      dayPeriodEnumValue = dayPeriodEnum.afternoon;
    } else if (hours >= 4) {
      dayPeriodEnumValue = dayPeriodEnum.morning;
    } else {
      dayPeriodEnumValue = dayPeriodEnum.night;
    }

    switch (token) {
      case "B":
      case "BB":
      case "BBB":
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting",
        });
      case "BBBBB":
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting",
        });
      case "BBBB":
      default:
        return localize.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting",
        });
    }
  },

  // Hour [1-12]
  h: function (date, token, localize) {
    if (token === "ho") {
      let hours = date.getHours() % 12;
      if (hours === 0) hours = 12;
      return localize.ordinalNumber(hours, { unit: "hour" });
    }

    return lightFormatters.h(date, token);
  },

  // Hour [0-23]
  H: function (date, token, localize) {
    if (token === "Ho") {
      return localize.ordinalNumber(date.getHours(), { unit: "hour" });
    }

    return lightFormatters.H(date, token);
  },

  // Hour [0-11]
  K: function (date, token, localize) {
    const hours = date.getHours() % 12;

    if (token === "Ko") {
      return localize.ordinalNumber(hours, { unit: "hour" });
    }

    return addLeadingZeros(hours, token.length);
  },

  // Hour [1-24]
  k: function (date, token, localize) {
    let hours = date.getHours();
    if (hours === 0) hours = 24;

    if (token === "ko") {
      return localize.ordinalNumber(hours, { unit: "hour" });
    }

    return addLeadingZeros(hours, token.length);
  },

  // Minute
  m: function (date, token, localize) {
    if (token === "mo") {
      return localize.ordinalNumber(date.getMinutes(), { unit: "minute" });
    }

    return lightFormatters.m(date, token);
  },

  // Second
  s: function (date, token, localize) {
    if (token === "so") {
      return localize.ordinalNumber(date.getSeconds(), { unit: "second" });
    }

    return lightFormatters.s(date, token);
  },

  // Fraction of second
  S: function (date, token) {
    return lightFormatters.S(date, token);
  },

  // Timezone (ISO-8601. If offset is 0, output is always `'Z'`)
  X: function (date, token, _localize) {
    const timezoneOffset = date.getTimezoneOffset();

    if (timezoneOffset === 0) {
      return "Z";
    }

    switch (token) {
      // Hours and optional minutes
      case "X":
        return formatTimezoneWithOptionalMinutes(timezoneOffset);

      // Hours, minutes and optional seconds without `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `XX`
      case "XXXX":
      case "XX": // Hours and minutes without `:` delimiter
        return formatTimezone(timezoneOffset);

      // Hours, minutes and optional seconds with `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `XXX`
      case "XXXXX":
      case "XXX": // Hours and minutes with `:` delimiter
      default:
        return formatTimezone(timezoneOffset, ":");
    }
  },

  // Timezone (ISO-8601. If offset is 0, output is `'+00:00'` or equivalent)
  x: function (date, token, _localize) {
    const timezoneOffset = date.getTimezoneOffset();

    switch (token) {
      // Hours and optional minutes
      case "x":
        return formatTimezoneWithOptionalMinutes(timezoneOffset);

      // Hours, minutes and optional seconds without `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `xx`
      case "xxxx":
      case "xx": // Hours and minutes without `:` delimiter
        return formatTimezone(timezoneOffset);

      // Hours, minutes and optional seconds with `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `xxx`
      case "xxxxx":
      case "xxx": // Hours and minutes with `:` delimiter
      default:
        return formatTimezone(timezoneOffset, ":");
    }
  },

  // Timezone (GMT)
  O: function (date, token, _localize) {
    const timezoneOffset = date.getTimezoneOffset();

    switch (token) {
      // Short
      case "O":
      case "OO":
      case "OOO":
        return "GMT" + formatTimezoneShort(timezoneOffset, ":");
      // Long
      case "OOOO":
      default:
        return "GMT" + formatTimezone(timezoneOffset, ":");
    }
  },

  // Timezone (specific non-location)
  z: function (date, token, _localize) {
    const timezoneOffset = date.getTimezoneOffset();

    switch (token) {
      // Short
      case "z":
      case "zz":
      case "zzz":
        return "GMT" + formatTimezoneShort(timezoneOffset, ":");
      // Long
      case "zzzz":
      default:
        return "GMT" + formatTimezone(timezoneOffset, ":");
    }
  },

  // Seconds timestamp
  t: function (date, token, _localize) {
    const timestamp = Math.trunc(date.getTime() / 1000);
    return addLeadingZeros(timestamp, token.length);
  },

  // Milliseconds timestamp
  T: function (date, token, _localize) {
    const timestamp = date.getTime();
    return addLeadingZeros(timestamp, token.length);
  },
};

function formatTimezoneShort(offset, delimiter = "") {
  const sign = offset > 0 ? "-" : "+";
  const absOffset = Math.abs(offset);
  const hours = Math.trunc(absOffset / 60);
  const minutes = absOffset % 60;
  if (minutes === 0) {
    return sign + String(hours);
  }
  return sign + String(hours) + delimiter + addLeadingZeros(minutes, 2);
}

function formatTimezoneWithOptionalMinutes(offset, delimiter) {
  if (offset % 60 === 0) {
    const sign = offset > 0 ? "-" : "+";
    return sign + addLeadingZeros(Math.abs(offset) / 60, 2);
  }
  return formatTimezone(offset, delimiter);
}

function formatTimezone(offset, delimiter = "") {
  const sign = offset > 0 ? "-" : "+";
  const absOffset = Math.abs(offset);
  const hours = addLeadingZeros(Math.trunc(absOffset / 60), 2);
  const minutes = addLeadingZeros(absOffset % 60, 2);
  return sign + hours + delimiter + minutes;
}

const dateLongFormatter = (pattern, formatLong) => {
  switch (pattern) {
    case "P":
      return formatLong.date({ width: "short" });
    case "PP":
      return formatLong.date({ width: "medium" });
    case "PPP":
      return formatLong.date({ width: "long" });
    case "PPPP":
    default:
      return formatLong.date({ width: "full" });
  }
};

const timeLongFormatter = (pattern, formatLong) => {
  switch (pattern) {
    case "p":
      return formatLong.time({ width: "short" });
    case "pp":
      return formatLong.time({ width: "medium" });
    case "ppp":
      return formatLong.time({ width: "long" });
    case "pppp":
    default:
      return formatLong.time({ width: "full" });
  }
};

const dateTimeLongFormatter = (pattern, formatLong) => {
  const matchResult = pattern.match(/(P+)(p+)?/) || [];
  const datePattern = matchResult[1];
  const timePattern = matchResult[2];

  if (!timePattern) {
    return dateLongFormatter(pattern, formatLong);
  }

  let dateTimeFormat;

  switch (datePattern) {
    case "P":
      dateTimeFormat = formatLong.dateTime({ width: "short" });
      break;
    case "PP":
      dateTimeFormat = formatLong.dateTime({ width: "medium" });
      break;
    case "PPP":
      dateTimeFormat = formatLong.dateTime({ width: "long" });
      break;
    case "PPPP":
    default:
      dateTimeFormat = formatLong.dateTime({ width: "full" });
      break;
  }

  return dateTimeFormat
    .replace("{{date}}", dateLongFormatter(datePattern, formatLong))
    .replace("{{time}}", timeLongFormatter(timePattern, formatLong));
};

const longFormatters = {
  p: timeLongFormatter,
  P: dateTimeLongFormatter,
};

const dayOfYearTokenRE = /^D+$/;
const weekYearTokenRE = /^Y+$/;

const throwTokens = ["D", "DD", "YY", "YYYY"];

function isProtectedDayOfYearToken(token) {
  return dayOfYearTokenRE.test(token);
}

function isProtectedWeekYearToken(token) {
  return weekYearTokenRE.test(token);
}

function warnOrThrowProtectedError(token, format, input) {
  const _message = message(token, format, input);
  console.warn(_message);
  if (throwTokens.includes(token)) throw new RangeError(_message);
}

function message(token, format, input) {
  const subject = token[0] === "Y" ? "years" : "days of the month";
  return `Use \`${token.toLowerCase()}\` instead of \`${token}\` (in \`${format}\`) for formatting ${subject} to the input \`${input}\`; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md`;
}

// This RegExp consists of three parts separated by `|`:
// - [yYQqMLwIdDecihHKkms]o matches any available ordinal number token
//   (one of the certain letters followed by `o`)
// - (\w)\1* matches any sequences of the same letter
// - '' matches two quote characters in a row
// - '(''|[^'])+('|$) matches anything surrounded by two quote characters ('),
//   except a single quote symbol, which ends the sequence.
//   Two quote characters do not end the sequence.
//   If there is no matching single quote
//   then the sequence will continue until the end of the string.
// - . matches any single character unmatched by previous parts of the RegExps
const formattingTokensRegExp =
  /[yYQqMLwIdDecihHKkms]o|(\w)\1*|''|'(''|[^'])+('|$)|./g;

// This RegExp catches symbols escaped by quotes, and also
// sequences of symbols P, p, and the combinations like `PPPPPPPppppp`
const longFormattingTokensRegExp = /P+p+|P+|p+|''|'(''|[^'])+('|$)|./g;

const escapedStringRegExp = /^'([^]*?)'?$/;
const doubleQuoteRegExp = /''/g;
const unescapedLatinCharacterRegExp = /[a-zA-Z]/;

/**
 * The {@link format} function options.
 */

/**
 * @name format
 * @alias formatDate
 * @category Common Helpers
 * @summary Format the date.
 *
 * @description
 * Return the formatted date string in the given format. The result may vary by locale.
 *
 * > ⚠️ Please note that the `format` tokens differ from Moment.js and other libraries.
 * > See: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
 *
 * The characters wrapped between two single quotes characters (') are escaped.
 * Two single quotes in a row, whether inside or outside a quoted sequence, represent a 'real' single quote.
 * (see the last example)
 *
 * Format of the string is based on Unicode Technical Standard #35:
 * https://www.unicode.org/reports/tr35/tr35-dates.html#Date_Field_Symbol_Table
 * with a few additions (see note 7 below the table).
 *
 * Accepted patterns:
 * | Unit                            | Pattern | Result examples                   | Notes |
 * |---------------------------------|---------|-----------------------------------|-------|
 * | Era                             | G..GGG  | AD, BC                            |       |
 * |                                 | GGGG    | Anno Domini, Before Christ        | 2     |
 * |                                 | GGGGG   | A, B                              |       |
 * | Calendar year                   | y       | 44, 1, 1900, 2017                 | 5     |
 * |                                 | yo      | 44th, 1st, 0th, 17th              | 5,7   |
 * |                                 | yy      | 44, 01, 00, 17                    | 5     |
 * |                                 | yyy     | 044, 001, 1900, 2017              | 5     |
 * |                                 | yyyy    | 0044, 0001, 1900, 2017            | 5     |
 * |                                 | yyyyy   | ...                               | 3,5   |
 * | Local week-numbering year       | Y       | 44, 1, 1900, 2017                 | 5     |
 * |                                 | Yo      | 44th, 1st, 1900th, 2017th         | 5,7   |
 * |                                 | YY      | 44, 01, 00, 17                    | 5,8   |
 * |                                 | YYY     | 044, 001, 1900, 2017              | 5     |
 * |                                 | YYYY    | 0044, 0001, 1900, 2017            | 5,8   |
 * |                                 | YYYYY   | ...                               | 3,5   |
 * | ISO week-numbering year         | R       | -43, 0, 1, 1900, 2017             | 5,7   |
 * |                                 | RR      | -43, 00, 01, 1900, 2017           | 5,7   |
 * |                                 | RRR     | -043, 000, 001, 1900, 2017        | 5,7   |
 * |                                 | RRRR    | -0043, 0000, 0001, 1900, 2017     | 5,7   |
 * |                                 | RRRRR   | ...                               | 3,5,7 |
 * | Extended year                   | u       | -43, 0, 1, 1900, 2017             | 5     |
 * |                                 | uu      | -43, 01, 1900, 2017               | 5     |
 * |                                 | uuu     | -043, 001, 1900, 2017             | 5     |
 * |                                 | uuuu    | -0043, 0001, 1900, 2017           | 5     |
 * |                                 | uuuuu   | ...                               | 3,5   |
 * | Quarter (formatting)            | Q       | 1, 2, 3, 4                        |       |
 * |                                 | Qo      | 1st, 2nd, 3rd, 4th                | 7     |
 * |                                 | QQ      | 01, 02, 03, 04                    |       |
 * |                                 | QQQ     | Q1, Q2, Q3, Q4                    |       |
 * |                                 | QQQQ    | 1st quarter, 2nd quarter, ...     | 2     |
 * |                                 | QQQQQ   | 1, 2, 3, 4                        | 4     |
 * | Quarter (stand-alone)           | q       | 1, 2, 3, 4                        |       |
 * |                                 | qo      | 1st, 2nd, 3rd, 4th                | 7     |
 * |                                 | qq      | 01, 02, 03, 04                    |       |
 * |                                 | qqq     | Q1, Q2, Q3, Q4                    |       |
 * |                                 | qqqq    | 1st quarter, 2nd quarter, ...     | 2     |
 * |                                 | qqqqq   | 1, 2, 3, 4                        | 4     |
 * | Month (formatting)              | M       | 1, 2, ..., 12                     |       |
 * |                                 | Mo      | 1st, 2nd, ..., 12th               | 7     |
 * |                                 | MM      | 01, 02, ..., 12                   |       |
 * |                                 | MMM     | Jan, Feb, ..., Dec                |       |
 * |                                 | MMMM    | January, February, ..., December  | 2     |
 * |                                 | MMMMM   | J, F, ..., D                      |       |
 * | Month (stand-alone)             | L       | 1, 2, ..., 12                     |       |
 * |                                 | Lo      | 1st, 2nd, ..., 12th               | 7     |
 * |                                 | LL      | 01, 02, ..., 12                   |       |
 * |                                 | LLL     | Jan, Feb, ..., Dec                |       |
 * |                                 | LLLL    | January, February, ..., December  | 2     |
 * |                                 | LLLLL   | J, F, ..., D                      |       |
 * | Local week of year              | w       | 1, 2, ..., 53                     |       |
 * |                                 | wo      | 1st, 2nd, ..., 53th               | 7     |
 * |                                 | ww      | 01, 02, ..., 53                   |       |
 * | ISO week of year                | I       | 1, 2, ..., 53                     | 7     |
 * |                                 | Io      | 1st, 2nd, ..., 53th               | 7     |
 * |                                 | II      | 01, 02, ..., 53                   | 7     |
 * | Day of month                    | d       | 1, 2, ..., 31                     |       |
 * |                                 | do      | 1st, 2nd, ..., 31st               | 7     |
 * |                                 | dd      | 01, 02, ..., 31                   |       |
 * | Day of year                     | D       | 1, 2, ..., 365, 366               | 9     |
 * |                                 | Do      | 1st, 2nd, ..., 365th, 366th       | 7     |
 * |                                 | DD      | 01, 02, ..., 365, 366             | 9     |
 * |                                 | DDD     | 001, 002, ..., 365, 366           |       |
 * |                                 | DDDD    | ...                               | 3     |
 * | Day of week (formatting)        | E..EEE  | Mon, Tue, Wed, ..., Sun           |       |
 * |                                 | EEEE    | Monday, Tuesday, ..., Sunday      | 2     |
 * |                                 | EEEEE   | M, T, W, T, F, S, S               |       |
 * |                                 | EEEEEE  | Mo, Tu, We, Th, Fr, Sa, Su        |       |
 * | ISO day of week (formatting)    | i       | 1, 2, 3, ..., 7                   | 7     |
 * |                                 | io      | 1st, 2nd, ..., 7th                | 7     |
 * |                                 | ii      | 01, 02, ..., 07                   | 7     |
 * |                                 | iii     | Mon, Tue, Wed, ..., Sun           | 7     |
 * |                                 | iiii    | Monday, Tuesday, ..., Sunday      | 2,7   |
 * |                                 | iiiii   | M, T, W, T, F, S, S               | 7     |
 * |                                 | iiiiii  | Mo, Tu, We, Th, Fr, Sa, Su        | 7     |
 * | Local day of week (formatting)  | e       | 2, 3, 4, ..., 1                   |       |
 * |                                 | eo      | 2nd, 3rd, ..., 1st                | 7     |
 * |                                 | ee      | 02, 03, ..., 01                   |       |
 * |                                 | eee     | Mon, Tue, Wed, ..., Sun           |       |
 * |                                 | eeee    | Monday, Tuesday, ..., Sunday      | 2     |
 * |                                 | eeeee   | M, T, W, T, F, S, S               |       |
 * |                                 | eeeeee  | Mo, Tu, We, Th, Fr, Sa, Su        |       |
 * | Local day of week (stand-alone) | c       | 2, 3, 4, ..., 1                   |       |
 * |                                 | co      | 2nd, 3rd, ..., 1st                | 7     |
 * |                                 | cc      | 02, 03, ..., 01                   |       |
 * |                                 | ccc     | Mon, Tue, Wed, ..., Sun           |       |
 * |                                 | cccc    | Monday, Tuesday, ..., Sunday      | 2     |
 * |                                 | ccccc   | M, T, W, T, F, S, S               |       |
 * |                                 | cccccc  | Mo, Tu, We, Th, Fr, Sa, Su        |       |
 * | AM, PM                          | a..aa   | AM, PM                            |       |
 * |                                 | aaa     | am, pm                            |       |
 * |                                 | aaaa    | a.m., p.m.                        | 2     |
 * |                                 | aaaaa   | a, p                              |       |
 * | AM, PM, noon, midnight          | b..bb   | AM, PM, noon, midnight            |       |
 * |                                 | bbb     | am, pm, noon, midnight            |       |
 * |                                 | bbbb    | a.m., p.m., noon, midnight        | 2     |
 * |                                 | bbbbb   | a, p, n, mi                       |       |
 * | Flexible day period             | B..BBB  | at night, in the morning, ...     |       |
 * |                                 | BBBB    | at night, in the morning, ...     | 2     |
 * |                                 | BBBBB   | at night, in the morning, ...     |       |
 * | Hour [1-12]                     | h       | 1, 2, ..., 11, 12                 |       |
 * |                                 | ho      | 1st, 2nd, ..., 11th, 12th         | 7     |
 * |                                 | hh      | 01, 02, ..., 11, 12               |       |
 * | Hour [0-23]                     | H       | 0, 1, 2, ..., 23                  |       |
 * |                                 | Ho      | 0th, 1st, 2nd, ..., 23rd          | 7     |
 * |                                 | HH      | 00, 01, 02, ..., 23               |       |
 * | Hour [0-11]                     | K       | 1, 2, ..., 11, 0                  |       |
 * |                                 | Ko      | 1st, 2nd, ..., 11th, 0th          | 7     |
 * |                                 | KK      | 01, 02, ..., 11, 00               |       |
 * | Hour [1-24]                     | k       | 24, 1, 2, ..., 23                 |       |
 * |                                 | ko      | 24th, 1st, 2nd, ..., 23rd         | 7     |
 * |                                 | kk      | 24, 01, 02, ..., 23               |       |
 * | Minute                          | m       | 0, 1, ..., 59                     |       |
 * |                                 | mo      | 0th, 1st, ..., 59th               | 7     |
 * |                                 | mm      | 00, 01, ..., 59                   |       |
 * | Second                          | s       | 0, 1, ..., 59                     |       |
 * |                                 | so      | 0th, 1st, ..., 59th               | 7     |
 * |                                 | ss      | 00, 01, ..., 59                   |       |
 * | Fraction of second              | S       | 0, 1, ..., 9                      |       |
 * |                                 | SS      | 00, 01, ..., 99                   |       |
 * |                                 | SSS     | 000, 001, ..., 999                |       |
 * |                                 | SSSS    | ...                               | 3     |
 * | Timezone (ISO-8601 w/ Z)        | X       | -08, +0530, Z                     |       |
 * |                                 | XX      | -0800, +0530, Z                   |       |
 * |                                 | XXX     | -08:00, +05:30, Z                 |       |
 * |                                 | XXXX    | -0800, +0530, Z, +123456          | 2     |
 * |                                 | XXXXX   | -08:00, +05:30, Z, +12:34:56      |       |
 * | Timezone (ISO-8601 w/o Z)       | x       | -08, +0530, +00                   |       |
 * |                                 | xx      | -0800, +0530, +0000               |       |
 * |                                 | xxx     | -08:00, +05:30, +00:00            | 2     |
 * |                                 | xxxx    | -0800, +0530, +0000, +123456      |       |
 * |                                 | xxxxx   | -08:00, +05:30, +00:00, +12:34:56 |       |
 * | Timezone (GMT)                  | O...OOO | GMT-8, GMT+5:30, GMT+0            |       |
 * |                                 | OOOO    | GMT-08:00, GMT+05:30, GMT+00:00   | 2     |
 * | Timezone (specific non-locat.)  | z...zzz | GMT-8, GMT+5:30, GMT+0            | 6     |
 * |                                 | zzzz    | GMT-08:00, GMT+05:30, GMT+00:00   | 2,6   |
 * | Seconds timestamp               | t       | 512969520                         | 7     |
 * |                                 | tt      | ...                               | 3,7   |
 * | Milliseconds timestamp          | T       | 512969520900                      | 7     |
 * |                                 | TT      | ...                               | 3,7   |
 * | Long localized date             | P       | 04/29/1453                        | 7     |
 * |                                 | PP      | Apr 29, 1453                      | 7     |
 * |                                 | PPP     | April 29th, 1453                  | 7     |
 * |                                 | PPPP    | Friday, April 29th, 1453          | 2,7   |
 * | Long localized time             | p       | 12:00 AM                          | 7     |
 * |                                 | pp      | 12:00:00 AM                       | 7     |
 * |                                 | ppp     | 12:00:00 AM GMT+2                 | 7     |
 * |                                 | pppp    | 12:00:00 AM GMT+02:00             | 2,7   |
 * | Combination of date and time    | Pp      | 04/29/1453, 12:00 AM              | 7     |
 * |                                 | PPpp    | Apr 29, 1453, 12:00:00 AM         | 7     |
 * |                                 | PPPppp  | April 29th, 1453 at ...           | 7     |
 * |                                 | PPPPpppp| Friday, April 29th, 1453 at ...   | 2,7   |
 * Notes:
 * 1. "Formatting" units (e.g. formatting quarter) in the default en-US locale
 *    are the same as "stand-alone" units, but are different in some languages.
 *    "Formatting" units are declined according to the rules of the language
 *    in the context of a date. "Stand-alone" units are always nominative singular:
 *
 *    `format(new Date(2017, 10, 6), 'do LLLL', {locale: cs}) //=> '6. listopad'`
 *
 *    `format(new Date(2017, 10, 6), 'do MMMM', {locale: cs}) //=> '6. listopadu'`
 *
 * 2. Any sequence of the identical letters is a pattern, unless it is escaped by
 *    the single quote characters (see below).
 *    If the sequence is longer than listed in table (e.g. `EEEEEEEEEEE`)
 *    the output will be the same as default pattern for this unit, usually
 *    the longest one (in case of ISO weekdays, `EEEE`). Default patterns for units
 *    are marked with "2" in the last column of the table.
 *
 *    `format(new Date(2017, 10, 6), 'MMM') //=> 'Nov'`
 *
 *    `format(new Date(2017, 10, 6), 'MMMM') //=> 'November'`
 *
 *    `format(new Date(2017, 10, 6), 'MMMMM') //=> 'N'`
 *
 *    `format(new Date(2017, 10, 6), 'MMMMMM') //=> 'November'`
 *
 *    `format(new Date(2017, 10, 6), 'MMMMMMM') //=> 'November'`
 *
 * 3. Some patterns could be unlimited length (such as `yyyyyyyy`).
 *    The output will be padded with zeros to match the length of the pattern.
 *
 *    `format(new Date(2017, 10, 6), 'yyyyyyyy') //=> '00002017'`
 *
 * 4. `QQQQQ` and `qqqqq` could be not strictly numerical in some locales.
 *    These tokens represent the shortest form of the quarter.
 *
 * 5. The main difference between `y` and `u` patterns are B.C. years:
 *
 *    | Year | `y` | `u` |
 *    |------|-----|-----|
 *    | AC 1 |   1 |   1 |
 *    | BC 1 |   1 |   0 |
 *    | BC 2 |   2 |  -1 |
 *
 *    Also `yy` always returns the last two digits of a year,
 *    while `uu` pads single digit years to 2 characters and returns other years unchanged:
 *
 *    | Year | `yy` | `uu` |
 *    |------|------|------|
 *    | 1    |   01 |   01 |
 *    | 14   |   14 |   14 |
 *    | 376  |   76 |  376 |
 *    | 1453 |   53 | 1453 |
 *
 *    The same difference is true for local and ISO week-numbering years (`Y` and `R`),
 *    except local week-numbering years are dependent on `options.weekStartsOn`
 *    and `options.firstWeekContainsDate` (compare [getISOWeekYear](https://date-fns.org/docs/getISOWeekYear)
 *    and [getWeekYear](https://date-fns.org/docs/getWeekYear)).
 *
 * 6. Specific non-location timezones are currently unavailable in `date-fns`,
 *    so right now these tokens fall back to GMT timezones.
 *
 * 7. These patterns are not in the Unicode Technical Standard #35:
 *    - `i`: ISO day of week
 *    - `I`: ISO week of year
 *    - `R`: ISO week-numbering year
 *    - `t`: seconds timestamp
 *    - `T`: milliseconds timestamp
 *    - `o`: ordinal number modifier
 *    - `P`: long localized date
 *    - `p`: long localized time
 *
 * 8. `YY` and `YYYY` tokens represent week-numbering years but they are often confused with years.
 *    You should enable `options.useAdditionalWeekYearTokens` to use them. See: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
 *
 * 9. `D` and `DD` tokens represent days of the year but they are often confused with days of the month.
 *    You should enable `options.useAdditionalDayOfYearTokens` to use them. See: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The original date
 * @param format - The string of tokens
 * @param options - An object with options
 *
 * @returns The formatted date string
 *
 * @throws `date` must not be Invalid Date
 * @throws `options.locale` must contain `localize` property
 * @throws `options.locale` must contain `formatLong` property
 * @throws use `yyyy` instead of `YYYY` for formatting years using [format provided] to the input [input provided]; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
 * @throws use `yy` instead of `YY` for formatting years using [format provided] to the input [input provided]; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
 * @throws use `d` instead of `D` for formatting days of the month using [format provided] to the input [input provided]; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
 * @throws use `dd` instead of `DD` for formatting days of the month using [format provided] to the input [input provided]; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md
 * @throws format string contains an unescaped latin alphabet character
 *
 * @example
 * // Represent 11 February 2014 in middle-endian format:
 * const result = format(new Date(2014, 1, 11), 'MM/dd/yyyy')
 * //=> '02/11/2014'
 *
 * @example
 * // Represent 2 July 2014 in Esperanto:
 * import { eoLocale } from 'date-fns/locale/eo'
 * const result = format(new Date(2014, 6, 2), "do 'de' MMMM yyyy", {
 *   locale: eoLocale
 * })
 * //=> '2-a de julio 2014'
 *
 * @example
 * // Escape string by single quote characters:
 * const result = format(new Date(2014, 6, 2, 15), "h 'o''clock'")
 * //=> "3 o'clock"
 */
function format(date, formatStr, options) {
  const defaultOptions = getDefaultOptions();
  const locale = defaultOptions.locale ?? enUS;

  const firstWeekContainsDate =
    defaultOptions.firstWeekContainsDate ??
    defaultOptions.locale?.options?.firstWeekContainsDate ??
    1;

  const weekStartsOn =
    defaultOptions.weekStartsOn ??
    defaultOptions.locale?.options?.weekStartsOn ??
    0;

  const originalDate = toDate(date);

  if (!isValid(originalDate)) {
    throw new RangeError("Invalid time value");
  }

  let parts = formatStr
    .match(longFormattingTokensRegExp)
    .map((substring) => {
      const firstCharacter = substring[0];
      if (firstCharacter === "p" || firstCharacter === "P") {
        const longFormatter = longFormatters[firstCharacter];
        return longFormatter(substring, locale.formatLong);
      }
      return substring;
    })
    .join("")
    .match(formattingTokensRegExp)
    .map((substring) => {
      // Replace two single quote characters with one single quote character
      if (substring === "''") {
        return { isToken: false, value: "'" };
      }

      const firstCharacter = substring[0];
      if (firstCharacter === "'") {
        return { isToken: false, value: cleanEscapedString(substring) };
      }

      if (formatters[firstCharacter]) {
        return { isToken: true, value: substring };
      }

      if (firstCharacter.match(unescapedLatinCharacterRegExp)) {
        throw new RangeError(
          "Format string contains an unescaped latin alphabet character `" +
            firstCharacter +
            "`",
        );
      }

      return { isToken: false, value: substring };
    });

  // invoke localize preprocessor (only for french locales at the moment)
  if (locale.localize.preprocessor) {
    parts = locale.localize.preprocessor(originalDate, parts);
  }

  const formatterOptions = {
    firstWeekContainsDate,
    weekStartsOn,
    locale,
  };

  return parts
    .map((part) => {
      if (!part.isToken) return part.value;

      const token = part.value;

      if (
        (isProtectedWeekYearToken(token)) ||
        (isProtectedDayOfYearToken(token))
      ) {
        warnOrThrowProtectedError(token, formatStr, String(date));
      }

      const formatter = formatters[token[0]];
      return formatter(originalDate, token, locale.localize, formatterOptions);
    })
    .join("");
}

function cleanEscapedString(input) {
  const matched = input.match(escapedStringRegExp);

  if (!matched) {
    return input;
  }

  return matched[1].replace(doubleQuoteRegExp, "'");
}

/**
 * @name subDays
 * @category Day Helpers
 * @summary Subtract the specified number of days from the given date.
 *
 * @description
 * Subtract the specified number of days from the given date.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param date - The date to be changed
 * @param amount - The amount of days to be subtracted.
 *
 * @returns The new date with the days subtracted
 *
 * @example
 * // Subtract 10 days from 1 September 2014:
 * const result = subDays(new Date(2014, 8, 1), 10)
 * //=> Fri Aug 22 2014 00:00:00
 */
function subDays(date, amount) {
  return addDays(date, -amount);
}

/**
 * The {@link parseISO} function options.
 */

/**
 * @name parseISO
 * @category Common Helpers
 * @summary Parse ISO string
 *
 * @description
 * Parse the given string in ISO 8601 format and return an instance of Date.
 *
 * Function accepts complete ISO 8601 formats as well as partial implementations.
 * ISO 8601: http://en.wikipedia.org/wiki/ISO_8601
 *
 * If the argument isn't a string, the function cannot parse the string or
 * the values are invalid, it returns Invalid Date.
 *
 * @typeParam DateType - The `Date` type, the function operates on. Gets inferred from passed arguments. Allows to use extensions like [`UTCDate`](https://github.com/date-fns/utc).
 *
 * @param argument - The value to convert
 * @param options - An object with options
 *
 * @returns The parsed date in the local time zone
 *
 * @example
 * // Convert string '2014-02-11T11:30:30' to date:
 * const result = parseISO('2014-02-11T11:30:30')
 * //=> Tue Feb 11 2014 11:30:30
 *
 * @example
 * // Convert string '+02014101' to date,
 * // if the additional number of digits in the extended year format is 1:
 * const result = parseISO('+02014101', { additionalDigits: 1 })
 * //=> Fri Apr 11 2014 00:00:00
 */
function parseISO(argument, options) {
  const additionalDigits = 2;
  const dateStrings = splitDateString(argument);

  let date;
  if (dateStrings.date) {
    const parseYearResult = parseYear(dateStrings.date, additionalDigits);
    date = parseDate(parseYearResult.restDateString, parseYearResult.year);
  }

  if (!date || isNaN(date.getTime())) {
    return new Date(NaN);
  }

  const timestamp = date.getTime();
  let time = 0;
  let offset;

  if (dateStrings.time) {
    time = parseTime(dateStrings.time);
    if (isNaN(time)) {
      return new Date(NaN);
    }
  }

  if (dateStrings.timezone) {
    offset = parseTimezone(dateStrings.timezone);
    if (isNaN(offset)) {
      return new Date(NaN);
    }
  } else {
    const dirtyDate = new Date(timestamp + time);
    // JS parsed string assuming it's in UTC timezone
    // but we need it to be parsed in our timezone
    // so we use utc values to build date in our timezone.
    // Year values from 0 to 99 map to the years 1900 to 1999
    // so set year explicitly with setFullYear.
    const result = new Date(0);
    result.setFullYear(
      dirtyDate.getUTCFullYear(),
      dirtyDate.getUTCMonth(),
      dirtyDate.getUTCDate(),
    );
    result.setHours(
      dirtyDate.getUTCHours(),
      dirtyDate.getUTCMinutes(),
      dirtyDate.getUTCSeconds(),
      dirtyDate.getUTCMilliseconds(),
    );
    return result;
  }

  return new Date(timestamp + time + offset);
}

const patterns = {
  dateTimeDelimiter: /[T ]/,
  timeZoneDelimiter: /[Z ]/i,
  timezone: /([Z+-].*)$/,
};

const dateRegex =
  /^-?(?:(\d{3})|(\d{2})(?:-?(\d{2}))?|W(\d{2})(?:-?(\d{1}))?|)$/;
const timeRegex =
  /^(\d{2}(?:[.,]\d*)?)(?::?(\d{2}(?:[.,]\d*)?))?(?::?(\d{2}(?:[.,]\d*)?))?$/;
const timezoneRegex = /^([+-])(\d{2})(?::?(\d{2}))?$/;

function splitDateString(dateString) {
  const dateStrings = {};
  const array = dateString.split(patterns.dateTimeDelimiter);
  let timeString;

  // The regex match should only return at maximum two array elements.
  // [date], [time], or [date, time].
  if (array.length > 2) {
    return dateStrings;
  }

  if (/:/.test(array[0])) {
    timeString = array[0];
  } else {
    dateStrings.date = array[0];
    timeString = array[1];
    if (patterns.timeZoneDelimiter.test(dateStrings.date)) {
      dateStrings.date = dateString.split(patterns.timeZoneDelimiter)[0];
      timeString = dateString.substr(
        dateStrings.date.length,
        dateString.length,
      );
    }
  }

  if (timeString) {
    const token = patterns.timezone.exec(timeString);
    if (token) {
      dateStrings.time = timeString.replace(token[1], "");
      dateStrings.timezone = token[1];
    } else {
      dateStrings.time = timeString;
    }
  }

  return dateStrings;
}

function parseYear(dateString, additionalDigits) {
  const regex = new RegExp(
    "^(?:(\\d{4}|[+-]\\d{" +
      (4 + additionalDigits) +
      "})|(\\d{2}|[+-]\\d{" +
      (2 + additionalDigits) +
      "})$)",
  );

  const captures = dateString.match(regex);
  // Invalid ISO-formatted year
  if (!captures) return { year: NaN, restDateString: "" };

  const year = captures[1] ? parseInt(captures[1]) : null;
  const century = captures[2] ? parseInt(captures[2]) : null;

  // either year or century is null, not both
  return {
    year: century === null ? year : century * 100,
    restDateString: dateString.slice((captures[1] || captures[2]).length),
  };
}

function parseDate(dateString, year) {
  // Invalid ISO-formatted year
  if (year === null) return new Date(NaN);

  const captures = dateString.match(dateRegex);
  // Invalid ISO-formatted string
  if (!captures) return new Date(NaN);

  const isWeekDate = !!captures[4];
  const dayOfYear = parseDateUnit(captures[1]);
  const month = parseDateUnit(captures[2]) - 1;
  const day = parseDateUnit(captures[3]);
  const week = parseDateUnit(captures[4]);
  const dayOfWeek = parseDateUnit(captures[5]) - 1;

  if (isWeekDate) {
    if (!validateWeekDate(year, week, dayOfWeek)) {
      return new Date(NaN);
    }
    return dayOfISOWeekYear(year, week, dayOfWeek);
  } else {
    const date = new Date(0);
    if (
      !validateDate(year, month, day) ||
      !validateDayOfYearDate(year, dayOfYear)
    ) {
      return new Date(NaN);
    }
    date.setUTCFullYear(year, month, Math.max(dayOfYear, day));
    return date;
  }
}

function parseDateUnit(value) {
  return value ? parseInt(value) : 1;
}

function parseTime(timeString) {
  const captures = timeString.match(timeRegex);
  if (!captures) return NaN; // Invalid ISO-formatted time

  const hours = parseTimeUnit(captures[1]);
  const minutes = parseTimeUnit(captures[2]);
  const seconds = parseTimeUnit(captures[3]);

  if (!validateTime(hours, minutes, seconds)) {
    return NaN;
  }

  return (
    hours * millisecondsInHour + minutes * millisecondsInMinute + seconds * 1000
  );
}

function parseTimeUnit(value) {
  return (value && parseFloat(value.replace(",", "."))) || 0;
}

function parseTimezone(timezoneString) {
  if (timezoneString === "Z") return 0;

  const captures = timezoneString.match(timezoneRegex);
  if (!captures) return 0;

  const sign = captures[1] === "+" ? -1 : 1;
  const hours = parseInt(captures[2]);
  const minutes = (captures[3] && parseInt(captures[3])) || 0;

  if (!validateTimezone(hours, minutes)) {
    return NaN;
  }

  return sign * (hours * millisecondsInHour + minutes * millisecondsInMinute);
}

function dayOfISOWeekYear(isoWeekYear, week, day) {
  const date = new Date(0);
  date.setUTCFullYear(isoWeekYear, 0, 4);
  const fourthOfJanuaryDay = date.getUTCDay() || 7;
  const diff = (week - 1) * 7 + day + 1 - fourthOfJanuaryDay;
  date.setUTCDate(date.getUTCDate() + diff);
  return date;
}

// Validation functions

// February is null to handle the leap year (using ||)
const daysInMonths = [31, null, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYearIndex(year) {
  return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
}

function validateDate(year, month, date) {
  return (
    month >= 0 &&
    month <= 11 &&
    date >= 1 &&
    date <= (daysInMonths[month] || (isLeapYearIndex(year) ? 29 : 28))
  );
}

function validateDayOfYearDate(year, dayOfYear) {
  return dayOfYear >= 1 && dayOfYear <= (isLeapYearIndex(year) ? 366 : 365);
}

function validateWeekDate(_year, week, day) {
  return week >= 1 && week <= 53 && day >= 0 && day <= 6;
}

function validateTime(hours, minutes, seconds) {
  if (hours === 24) {
    return minutes === 0 && seconds === 0;
  }

  return (
    seconds >= 0 &&
    seconds < 60 &&
    minutes >= 0 &&
    minutes < 60 &&
    hours >= 0 &&
    hours < 25
  );
}

function validateTimezone(_hours, minutes) {
  return minutes >= 0 && minutes <= 59;
}

const ANALYTICS_CACHE_KEY = "analytics_cache";
const CACHE_TTL_MS = 60 * 1e3;
const STREAK_MILESTONES = [
  { days: 7, label: "🔥 Week Warrior" },
  { days: 30, label: "⚡ Monthly Grinder" },
  { days: 100, label: "💯 Century Club" },
  { days: 365, label: "🏆 Year Master" }
];
async function computeAnalytics() {
  const cached = await kvGet(ANALYTICS_CACHE_KEY);
  if (cached && cached.data && Date.now() - cached.computedAt < CACHE_TTL_MS) {
    return cached.data;
  }
  const [problems, submissions] = await Promise.all([
    getAllProblems(),
    getRecentSubmissions(1e4)
  ]);
  const acceptedSubmissions = submissions.filter((s) => s.status === "accepted");
  const latestByProblem = deduplicateByProblem(acceptedSubmissions);
  const data = {
    // Unique problems only
    totalSolved: problems.length,
    byPlatform: computeByPlatform(problems),
    byDifficulty: computeByDifficulty(problems),
    byTopic: computeByTopic(problems),
    // Language uses all accepted submissions (each may use different language)
    byLanguage: computeByLanguage(acceptedSubmissions),
    // Activity metrics use deduplicated list so retries don't inflate counts
    streak: computeStreak(latestByProblem),
    heatmap: computeHeatmap(latestByProblem),
    dailyStats: computeDailyStats(latestByProblem),
    computedAt: Date.now()
  };
  await kvSet(ANALYTICS_CACHE_KEY, { data, computedAt: Date.now() });
  return data;
}
async function invalidateAnalyticsCache() {
  await kvSet(ANALYTICS_CACHE_KEY, null);
}
function deduplicateByProblem(submissions) {
  const map = /* @__PURE__ */ new Map();
  for (const s of submissions) {
    const existing = map.get(s.problemId);
    if (!existing || s.submittedAt > existing.submittedAt) {
      map.set(s.problemId, s);
    }
  }
  return Array.from(map.values());
}
function computeByPlatform(problems) {
  const result = {};
  for (const p of problems) {
    result[p.platform] = (result[p.platform] || 0) + 1;
  }
  return result;
}
function computeByDifficulty(problems) {
  return {
    easy: problems.filter((p) => p.difficulty === "easy").length,
    medium: problems.filter((p) => p.difficulty === "medium").length,
    hard: problems.filter((p) => p.difficulty === "hard").length,
    unknown: problems.filter((p) => p.difficulty === "unknown").length
  };
}
function computeByTopic(problems) {
  const result = {};
  for (const p of problems) {
    for (const topic of p.topics) {
      result[topic] = (result[topic] || 0) + 1;
    }
  }
  return result;
}
function computeByLanguage(submissions) {
  const result = {};
  for (const s of submissions) {
    if (s.language && s.language !== "unknown") {
      result[s.language] = (result[s.language] || 0) + 1;
    }
  }
  return result;
}
function computeStreak(dedupedSubmissions) {
  if (dedupedSubmissions.length === 0) {
    return { current: 0, longest: 0, totalActiveDays: 0, milestonesAchieved: [] };
  }
  const activeDates = /* @__PURE__ */ new Set();
  for (const s of dedupedSubmissions) {
    activeDates.add(format(s.submittedAt, "yyyy-MM-dd"));
  }
  const sortedDates = Array.from(activeDates).sort();
  const today = format(Date.now(), "yyyy-MM-dd");
  const yesterday = format(subDays(Date.now(), 1), "yyyy-MM-dd");
  let currentStreak = 0;
  let checkDate = today;
  if (activeDates.has(today) || activeDates.has(yesterday)) {
    checkDate = activeDates.has(today) ? today : yesterday;
    let cursor = new Date(checkDate);
    while (activeDates.has(format(cursor, "yyyy-MM-dd"))) {
      currentStreak++;
      cursor = subDays(cursor, 1);
    }
  }
  let longestStreak = 0;
  let tempStreak = 1;
  for (let i = 1; i < sortedDates.length; i++) {
    const prev = parseISO(sortedDates[i - 1]);
    const curr = parseISO(sortedDates[i]);
    const diffDays = (curr.getTime() - prev.getTime()) / (1e3 * 60 * 60 * 24);
    if (diffDays === 1) {
      tempStreak++;
    } else {
      longestStreak = Math.max(longestStreak, tempStreak);
      tempStreak = 1;
    }
  }
  longestStreak = Math.max(longestStreak, tempStreak, currentStreak);
  const streakStartDate = currentStreak > 0 ? format(subDays(new Date(checkDate), currentStreak - 1), "yyyy-MM-dd") : void 0;
  const milestonesAchieved = STREAK_MILESTONES.filter((m) => longestStreak >= m.days).map((m) => ({ days: m.days, label: m.label, achievedAt: Date.now() }));
  return {
    current: currentStreak,
    longest: longestStreak,
    streakStartDate,
    lastActiveDate: sortedDates[sortedDates.length - 1],
    totalActiveDays: activeDates.size,
    milestonesAchieved
  };
}
function computeHeatmap(dedupedSubmissions) {
  const heatmap = {};
  const cutoff = subDays(Date.now(), 365).getTime();
  for (const s of dedupedSubmissions) {
    if (s.submittedAt < cutoff) continue;
    const dateKey = format(s.submittedAt, "yyyy-MM-dd");
    heatmap[dateKey] = (heatmap[dateKey] || 0) + 1;
  }
  return heatmap;
}
function computeDailyStats(dedupedSubmissions) {
  const statsMap = /* @__PURE__ */ new Map();
  const cutoff = subDays(Date.now(), 90).getTime();
  for (const s of dedupedSubmissions) {
    if (s.submittedAt < cutoff) continue;
    const dateKey = format(s.submittedAt, "yyyy-MM-dd");
    if (!statsMap.has(dateKey)) {
      statsMap.set(dateKey, { date: dateKey, count: 0, easy: 0, medium: 0, hard: 0 });
    }
    const stat = statsMap.get(dateKey);
    stat.count++;
    if (s.difficulty === "easy") stat.easy++;
    else if (s.difficulty === "medium") stat.medium++;
    else if (s.difficulty === "hard") stat.hard++;
  }
  return Array.from(statsMap.values()).sort((a, b) => a.date.localeCompare(b.date));
}
async function computeGoalProgress(settings) {
  const submissions = await getRecentSubmissions(1e4);
  const accepted = submissions.filter((s) => s.status === "accepted");
  const deduped = deduplicateByProblem(accepted);
  const now = Date.now();
  const todayStr = format(now, "yyyy-MM-dd");
  const weekStart = startOfWeek(now, { weekStartsOn: 1 }).getTime();
  const monthStart = startOfMonth(now).getTime();
  const yearStart = new Date((/* @__PURE__ */ new Date()).getFullYear(), 0, 1).getTime();
  const todayCount = deduped.filter((s) => format(s.submittedAt, "yyyy-MM-dd") === todayStr).length;
  const weekCount = deduped.filter((s) => s.submittedAt >= weekStart).length;
  const monthCount = deduped.filter((s) => s.submittedAt >= monthStart).length;
  const yearCount = deduped.filter((s) => s.submittedAt >= yearStart).length;
  const { goals } = settings;
  return {
    goals,
    todayCount,
    weekCount,
    monthCount,
    yearCount,
    dailyPercent: Math.min(100, Math.round(todayCount / goals.daily * 100)),
    weeklyPercent: Math.min(100, Math.round(weekCount / goals.weekly * 100)),
    monthlyPercent: Math.min(100, Math.round(monthCount / goals.monthly * 100))
  };
}
async function shouldShowDailyReminder(reminderTimeStr) {
  const submissions = await getRecentSubmissions(50);
  const today = format(Date.now(), "yyyy-MM-dd");
  const solvedToday = submissions.some(
    (s) => s.status === "accepted" && format(s.submittedAt, "yyyy-MM-dd") === today
  );
  if (solvedToday) return false;
  const [hours, minutes] = reminderTimeStr.split(":").map(Number);
  const reminderTime = /* @__PURE__ */ new Date();
  reminderTime.setHours(hours, minutes, 0, 0);
  return Date.now() >= reminderTime.getTime();
}

function log(level, tag, message, data) {
  const prefix = `[GreenDots:${tag}]`;
  if (data !== void 0) {
    console[level](prefix, message, data);
  } else {
    console[level](prefix, message);
  }
}
const logger = {
  debug: (tag, message, data) => {
  },
  info: (tag, message, data) => {
    log("info", tag, message, data);
  },
  warn: (tag, message, data) => {
    log("warn", tag, message, data);
  },
  error: (tag, message, data) => {
    log("error", tag, message, data);
  }
};

function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : r & 3 | 8;
    return v.toString(16);
  });
}

const NOTIFICATION_ID_PREFIX = "greendots_";
async function showNotification(id, title, message, buttons) {
  const options = {
    type: "basic",
    iconUrl: chrome.runtime.getURL("assets/icon128.png"),
    title,
    message,
    priority: 2,
    buttons
  };
  await new Promise((resolve) => {
    chrome.notifications.create(NOTIFICATION_ID_PREFIX + id, options, () => resolve());
  });
}
async function showDailyReminder() {
  const id = "daily_reminder";
  await showNotification(
    id,
    "🔥 Keep your streak alive!",
    "You haven't solved today's coding challenge yet. Time to get coding!",
    [
      { title: "Open LeetCode" },
      { title: "Snooze 30 min" }
    ]
  );
  await recordNotification("daily_reminder", "You haven't solved today's coding challenge.");
  logger.info("Notifications", "Showed daily reminder");
}
async function showStreakAtRisk(currentStreak) {
  await showNotification(
    "streak_risk",
    "⚠️ Streak at Risk!",
    `Your ${currentStreak}-day streak ends tonight. Solve one problem to keep it alive!`,
    [{ title: "Solve Now" }]
  );
  await recordNotification("streak_at_risk", `${currentStreak}-day streak at risk.`);
}
async function showStreakMilestone(days, label) {
  await showNotification(
    `milestone_${days}`,
    `🏆 ${label}`,
    `Incredible! You've maintained a ${days}-day coding streak. Keep it up!`
  );
  await recordNotification("streak_milestone", `${days}-day streak milestone achieved!`);
}
async function showRevisionDue(problemTitle, problemId) {
  await showNotification(
    `revision_${problemId}`,
    "📚 Time to Revise!",
    `It's time to revise "${problemTitle}". Spaced repetition keeps you sharp!`,
    [
      { title: "Revise Now" },
      { title: "Skip" }
    ]
  );
  await recordNotification("revision_due", `Revision due: ${problemTitle}`);
}
async function showUploadSuccess(problemTitle, platform) {
  await showNotification(
    `upload_${Date.now()}`,
    "✅ Solution Uploaded!",
    `"${problemTitle}" from ${platform} has been pushed to your GitHub repository.`
  );
  await recordNotification("upload_success", `Uploaded: ${problemTitle}`);
}
async function showUploadFailed(problemTitle, error) {
  await showNotification(
    `upload_fail_${Date.now()}`,
    "❌ Upload Failed",
    `Failed to upload "${problemTitle}". Will retry automatically. Error: ${error}`,
    [{ title: "Retry Now" }]
  );
  await recordNotification("upload_failed", `Upload failed: ${problemTitle}`);
}
async function showGoalReached(goalType, count) {
  await showNotification(
    `goal_${goalType}`,
    "🎯 Goal Reached!",
    `Amazing! You've hit your ${goalType} goal of ${count} problems. You're on fire!`
  );
  await recordNotification("goal_reached", `${goalType} goal reached: ${count} problems`);
}
async function showWelcome() {
  await showNotification(
    "welcome",
    "🟢 Welcome to GreenDots!",
    "Your coding journey tracker is ready. Solve a problem on LeetCode, GFG, or HackerRank to get started!"
  );
  await recordNotification("welcome", "Welcome to GreenDots!");
}
async function recordNotification(type, message) {
  const record = {
    id: generateId(),
    type,
    title: type.replace(/_/g, " "),
    message,
    createdAt: Date.now()
  };
  await saveNotification(record).catch(
    (err) => logger.warn("Notifications", "Failed to save notification record", err)
  );
}

const PROMPTS = {
  explain: (req) => `You are an expert software engineer and competitive programming coach.

Explain the following ${req.language} solution to "${req.problemTitle}" (Difficulty: ${req.difficulty || "unknown"}, Topics: ${req.topics?.join(", ") || "N/A"}).

Your explanation should:
1. Describe what the algorithm does at a high level
2. Walk through the key logic step by step
3. Highlight any clever tricks or patterns used
4. Be clear enough for an intermediate programmer to understand

Code:
\`\`\`${req.language}
${req.code}
\`\`\`

Provide a clear, structured explanation.`,
  optimize: (req) => `You are an expert competitive programmer.

Analyze this ${req.language} solution for "${req.problemTitle}" and suggest optimizations.

Current code:
\`\`\`${req.language}
${req.code}
\`\`\`

Provide:
1. Current time and space complexity
2. Identified bottlenecks
3. Optimized version of the code with explanations
4. Improved time and space complexity`,
  suggest_approach: (req) => `You are an expert algorithm designer.

For the problem "${req.problemTitle}" (Difficulty: ${req.difficulty || "unknown"}, Topics: ${req.topics?.join(", ") || "N/A"}):

Current solution approach:
\`\`\`${req.language}
${req.code}
\`\`\`

Suggest 2-3 alternative approaches that could solve this problem. For each approach:
1. Name the algorithm/technique
2. Brief explanation of how it works
3. Time and space complexity
4. Pros and cons vs the current approach`,
  find_mistakes: (req) => `You are an expert code reviewer.

Review this ${req.language} solution for "${req.problemTitle}":

\`\`\`${req.language}
${req.code}
\`\`\`

Identify:
1. Any bugs or logical errors
2. Edge cases not handled
3. Potential runtime or memory issues
4. Code quality improvements
5. Any interview pitfalls to watch out for`,
  flashcard: (req) => `You are creating spaced-repetition flashcards for competitive programming.

Problem: "${req.problemTitle}" (${req.difficulty}, Topics: ${req.topics?.join(", ")})

Solution:
\`\`\`${req.language}
${req.code}
\`\`\`

Generate exactly 3 flashcards in this JSON format (return only the JSON array, no markdown):
[
  {
    "front": "question text",
    "back": "answer text",
    "difficulty": "easy|medium|hard"
  }
]

Focus on key concepts, algorithm patterns, and common interview follow-ups.`,
  interview_notes: (req) => `You are an expert interview coach for FAANG/top-tier tech companies.

Create interview preparation notes for "${req.problemTitle}" (${req.difficulty}):

Solution:
\`\`\`${req.language}
${req.code}
\`\`\`

Include:
1. 30-second verbal explanation for an interview
2. Key algorithm pattern(s) to recognize
3. Similar problems to practice
4. Common interviewer follow-up questions
5. Pitfalls to mention proactively`,
  pseudocode: (req) => `Convert the following ${req.language} solution for "${req.problemTitle}" into clean, readable pseudocode that focuses on the algorithm logic rather than language syntax.

\`\`\`${req.language}
${req.code}
\`\`\`

Use clear, language-agnostic pseudocode. Number the main steps.`,
  time_complexity: (req) => `Analyze the time complexity of this ${req.language} solution for "${req.problemTitle}":

\`\`\`${req.language}
${req.code}
\`\`\`

Provide:
1. Time complexity: O(?) with brief justification
2. Break down each part of the algorithm
3. Best case, average case, and worst case (if they differ)`,
  space_complexity: (req) => `Analyze the space complexity of this ${req.language} solution for "${req.problemTitle}":

\`\`\`${req.language}
${req.code}
\`\`\`

Provide:
1. Space complexity: O(?) with brief justification
2. Auxiliary space breakdown
3. Whether input space is counted or not`,
  revision_summary: (req) => `Create a concise revision summary for "${req.problemTitle}" (${req.difficulty}, ${req.topics?.join(", ")}).

Solution:
\`\`\`${req.language}
${req.code}
\`\`\`

Summary should include:
1. Core insight / key observation to solve this problem
2. Algorithm in 3 bullet points
3. Complexity at a glance
4. "Remember this for interviews" tip
Keep it short enough to read in 2 minutes.`
};
async function callOpenAI(prompt, apiKey, model = "gpt-4o-mini") {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
      max_tokens: 2e3
    })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`OpenAI error ${response.status}: ${err.error?.message || response.statusText}`);
  }
  const data = await response.json();
  return {
    text: data.choices[0].message.content,
    model: data.model,
    tokens: data.usage?.total_tokens
  };
}
async function callAnthropic(prompt, apiKey, model = "claude-3-haiku-20240307") {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      max_tokens: 2e3,
      messages: [{ role: "user", content: prompt }]
    })
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Anthropic error ${response.status}: ${err.error?.message || response.statusText}`);
  }
  const data = await response.json();
  return {
    text: data.content[0].text,
    model: data.model,
    tokens: data.usage?.input_tokens + data.usage?.output_tokens
  };
}
async function callGemini(prompt, apiKey, model = "gemini-1.5-flash") {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 2e3 }
      })
    }
  );
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Gemini error ${response.status}: ${err.error?.message || response.statusText}`);
  }
  const data = await response.json();
  return {
    text: data.candidates[0].content.parts[0].text,
    model
  };
}
async function callOllama(prompt, model = "llama3", endpoint = "http://localhost:11434") {
  const response = await fetch(`${endpoint}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      prompt,
      stream: false
    })
  });
  if (!response.ok) {
    throw new Error(`Ollama error ${response.status}: ${response.statusText}`);
  }
  const data = await response.json();
  return { text: data.response, model };
}
async function processAIRequest(request, settings) {
  const { provider, apiKey, model, endpoint } = settings.ai;
  if (provider === "none") {
    throw new Error("No AI provider configured. Please set up an AI provider in Settings.");
  }
  const promptFn = PROMPTS[request.feature];
  if (!promptFn) {
    throw new Error(`Unknown AI feature: ${request.feature}`);
  }
  const prompt = promptFn(request);
  logger.info("AI", `Processing ${request.feature} request via ${provider}`);
  let result;
  switch (provider) {
    case "openai":
      if (!apiKey) throw new Error("OpenAI API key not configured.");
      result = await callOpenAI(prompt, apiKey, model);
      break;
    case "anthropic":
      if (!apiKey) throw new Error("Anthropic API key not configured.");
      result = await callAnthropic(prompt, apiKey, model);
      break;
    case "gemini":
      if (!apiKey) throw new Error("Gemini API key not configured.");
      result = await callGemini(prompt, apiKey, model);
      break;
    case "ollama":
      result = await callOllama(prompt, model || "llama3", endpoint);
      break;
    default:
      throw new Error(`Unsupported AI provider: ${provider}`);
  }
  return {
    feature: request.feature,
    result: result.text,
    model: result.model,
    tokensUsed: result.tokens,
    generatedAt: Date.now()
  };
}

const ALARM_DAILY_REMINDER = "daily_reminder";
const ALARM_PROCESS_QUEUE = "process_upload_queue";
const ALARM_STREAK_CHECK = "streak_check";
const ALARM_REVISION_CHECK = "revision_check";
chrome.runtime.onInstalled.addListener(async (details) => {
  logger.info("Background", `Extension ${details.reason}`, details);
  await setupAlarms();
  if (details.reason === "install") {
    await showWelcome().catch(logger.error.bind(null, "Background", "Welcome notification failed"));
    chrome.tabs.create({ url: chrome.runtime.getURL("src/options/index.html") });
  }
  await reinjectContentScripts();
});
async function reinjectContentScripts() {
  let contentScripts = [];
  try {
    const manifestUrl = chrome.runtime.getURL("manifest.json");
    const resp = await fetch(manifestUrl);
    const mf = await resp.json();
    contentScripts = mf.content_scripts ?? [];
  } catch (err) {
    logger.warn("Background", "Could not read manifest for re-injection", err);
    return;
  }
  for (const { matches, js } of contentScripts) {
    if (!js?.length) continue;
    const tabs = await chrome.tabs.query({ url: matches }).catch(() => []);
    for (const tab of tabs) {
      if (!tab.id || tab.status !== "complete") continue;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: js
        });
        logger.info("Background", `Re-injected content script into tab ${tab.id}`);
      } catch {
      }
    }
  }
}
async function setupAlarms() {
  await chrome.alarms.clearAll();
  const settings = await getSettings();
  if (settings.reminders.enabled) {
    chrome.alarms.create(ALARM_DAILY_REMINDER, {
      periodInMinutes: 30,
      delayInMinutes: 1
    });
  }
  chrome.alarms.create(ALARM_PROCESS_QUEUE, {
    periodInMinutes: 5,
    delayInMinutes: 1
  });
  chrome.alarms.create(ALARM_STREAK_CHECK, {
    periodInMinutes: 60,
    delayInMinutes: 5
  });
  chrome.alarms.create(ALARM_REVISION_CHECK, {
    periodInMinutes: 1440,
    delayInMinutes: 10
  });
  logger.info("Background", "Alarms configured");
}
chrome.alarms.onAlarm.addListener(async (alarm) => {
  logger.debug("Background", `Alarm fired: ${alarm.name}`);
  switch (alarm.name) {
    case ALARM_DAILY_REMINDER:
      await handleDailyReminderAlarm();
      break;
    case ALARM_PROCESS_QUEUE:
      await processUploadQueue();
      break;
    case ALARM_STREAK_CHECK:
      await handleStreakCheck();
      break;
    case ALARM_REVISION_CHECK:
      await handleRevisionCheck();
      break;
  }
});
async function handleDailyReminderAlarm() {
  try {
    const settings = await getSettings();
    if (!settings.reminders.enabled) return;
    const shouldShow = await shouldShowDailyReminder(settings.reminders.time);
    if (!shouldShow) return;
    const now = /* @__PURE__ */ new Date();
    const isWeekend = now.getDay() === 0 || now.getDay() === 6;
    if (isWeekend && !settings.reminders.weekendEnabled) return;
    await showDailyReminder();
  } catch (err) {
    logger.error("Background", "Daily reminder alarm failed", err);
  }
}
async function handleStreakCheck() {
  try {
    const analytics = await computeAnalytics();
    const { streak } = analytics;
    const now = /* @__PURE__ */ new Date();
    if (streak.current > 0 && now.getHours() >= 21) {
      const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
      if (streak.lastActiveDate !== today) {
        await showStreakAtRisk(streak.current);
      }
    }
    for (const milestone of streak.milestonesAchieved) {
      const key = `milestone_notified_${milestone.days}`;
      const already = await chrome.storage.session.get(key).catch(() => ({}));
      if (!already[key]) {
        await showStreakMilestone(milestone.days, milestone.label);
        await chrome.storage.session.set({ [key]: true });
      }
    }
  } catch (err) {
    logger.error("Background", "Streak check failed", err);
  }
}
async function handleRevisionCheck() {
  try {
    const settings = await getSettings();
    if (!settings.notifications.onRevisionDue) return;
    const dueProblems = await getDueRevisions();
    for (const problem of dueProblems.slice(0, 3)) {
      await showRevisionDue(problem.title, problem.id);
    }
  } catch (err) {
    logger.error("Background", "Revision check failed", err);
  }
}
let uploadQueueRunning = false;
async function processUploadQueue() {
  if (uploadQueueRunning) {
    logger.info("Background", "Upload queue already running, skipping");
    return;
  }
  uploadQueueRunning = true;
  try {
    await _processUploadQueue();
  } finally {
    uploadQueueRunning = false;
  }
}
async function _processUploadQueue() {
  const authed = await isAuthenticated();
  if (!authed) return;
  const pending = await getPendingUploads();
  if (pending.length === 0) return;
  const latestByProblem = /* @__PURE__ */ new Map();
  for (const sub of pending) {
    const existing = latestByProblem.get(sub.problemId);
    if (!existing || sub.submittedAt > existing.submittedAt) {
      latestByProblem.set(sub.problemId, sub);
    }
  }
  const db0 = await getDatabase();
  for (const sub of pending) {
    const latest = latestByProblem.get(sub.problemId);
    if (latest && sub.id !== latest.id) {
      const s = await db0.get("submissions", sub.id);
      if (s) await db0.put("submissions", { ...s, pendingUpload: false });
    }
  }
  const dedupedPending = Array.from(latestByProblem.values());
  logger.info("Background", `Processing ${dedupedPending.length} pending uploads (${pending.length} total, ${pending.length - dedupedPending.length} dupes skipped)`);
  const auth = await getAuth();
  const settings = await getSettings();
  if (!auth) {
    logger.warn("Background", "Cannot upload – not authenticated");
    return;
  }
  let repo = await getSelectedRepo();
  if (!repo && settings.github.repoFullName) {
    try {
      const [owner, repoName] = settings.github.repoFullName.split("/");
      const response = await fetch(`https://api.github.com/repos/${owner}/${repoName}`, {
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          Accept: "application/vnd.github.v3+json"
        }
      });
      if (response.ok) {
        const data = await response.json();
        repo = {
          owner: data.owner.login,
          name: data.name,
          fullName: data.full_name,
          defaultBranch: data.default_branch || "main",
          isPrivate: data.private,
          description: data.description,
          htmlUrl: data.html_url
        };
        await saveSelectedRepo(repo);
      }
    } catch (err) {
      logger.warn("Background", "Could not fetch repo details", err);
    }
  }
  if (!repo) {
    logger.warn("Background", "Cannot upload – no repository configured. Please select a repo in Settings.");
    chrome.notifications.create("greendots_no_repo", {
      type: "basic",
      iconUrl: chrome.runtime.getURL("assets/icon48.png"),
      title: "GreenDots: Select a Repository",
      message: "You have pending solutions but no GitHub repo is selected. Open Settings to choose one.",
      buttons: [{ title: "Open Settings" }],
      priority: 1
    });
    return;
  }
  for (const submission of dedupedPending) {
    if (submission.githubPushed) {
      logger.warn("Background", `Skipping ${submission.id} – already pushed, clearing stale pendingUpload flag`);
      const db = await getDatabase();
      const sub = await db.get("submissions", submission.id);
      if (sub) await db.put("submissions", { ...sub, pendingUpload: false });
      continue;
    }
    if (submission.uploadRetries >= 5) {
      logger.warn("Background", `Resetting retry count for ${submission.id} and retrying`);
      const dbR = await getDatabase();
      const subR = await dbR.get("submissions", submission.id);
      if (subR) {
        const reset = { ...subR, uploadRetries: 0 };
        await dbR.put("submissions", reset);
        Object.assign(submission, reset);
      }
    }
    try {
      const db2 = await getDatabase();
      const prevSubmissions = await db2.getAllFromIndex("submissions", "by-problem", submission.problemId);
      logger.info("Background", `Problem ${submission.problemId}: ${prevSubmissions.length} prev submissions`);
      for (const s of prevSubmissions) {
        logger.info("Background", `  id=${s.id.slice(0, 8)} pushed=${s.githubPushed} path=${s.githubFilePath ?? "none"} retries=${s.uploadRetries}`);
      }
      const previousPush = prevSubmissions.filter((s) => s.githubPushed && s.githubFilePath && s.id !== submission.id).sort((a, b) => b.submittedAt - a.submittedAt)[0];
      let previousFilePath = previousPush?.githubFilePath && !previousPush.githubFilePath.startsWith("http") ? previousPush.githubFilePath : void 0;
      if (previousFilePath) {
        const currentRoot = settings.github.rootFolder || "DSA-Solutions";
        const storedRoot = previousFilePath.split("/")[0];
        if (storedRoot !== currentRoot) {
          previousFilePath = previousFilePath.replace(storedRoot, currentRoot);
          logger.info("Background", `Normalized root: ${storedRoot} → ${currentRoot}`);
        }
      }
      if (!previousFilePath && previousPush && auth && repo) {
        try {
          const q = `${submission.problemSlug}+in:path+repo:${repo.owner}/${repo.name}`;
          const searchResp = await fetch(
            `https://api.github.com/search/code?q=${q}&per_page=10`,
            { headers: { Authorization: `Bearer ${auth.accessToken}`, Accept: "application/vnd.github.v3+json", "X-GitHub-Api-Version": "2022-11-28" } }
          );
          if (searchResp.ok) {
            const data = await searchResp.json();
            const rootFolder = settings.github.rootFolder || "DSA-Solutions";
            const match = data.items?.find(
              (item) => item.path.startsWith(rootFolder) && /\/solution\.(cpp|py|java|js|ts|c|cs|go|rs|kt|rb|php|scala|dart|txt)$/.test(item.path)
            );
            if (match) {
              previousFilePath = match.path;
              logger.info("Background", `Found existing path via GitHub search: ${previousFilePath}`);
              const s = await db2.get("submissions", previousPush.id);
              if (s) await db2.put("submissions", { ...s, githubFilePath: match.path });
            }
          }
        } catch (searchErr) {
          logger.warn("Background", "GitHub search failed", searchErr);
        }
      }
      logger.info("Background", `Uploading "${submission.problemTitle}" — isImprovement: ${!!previousFilePath}, prevPath: ${previousFilePath ?? "none (new entry)"}`);
      if (submission.uploadRetries > 0) {
        await db2.put("submissions", { ...submission, uploadRetries: 0 });
      }
      const result = await uploadSubmission(
        submission,
        auth,
        repo,
        settings,
        previousFilePath
      );
      await markSubmissionUploaded(submission.id, result.sha, result.repoPath, result.fileUrl);
      const notifSettings = settings.notifications;
      if (notifSettings.enabled && notifSettings.onAcceptance) {
        await showUploadSuccess(submission.problemTitle, submission.platform);
      }
      logger.info("Background", `Uploaded ${submission.problemTitle}`, result.sha);
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : "Unknown error";
      logger.error("Background", `Upload failed for ${submission.id}`, errMessage);
      if (errMessage.includes("404")) {
        const dbErr = await getDatabase();
        const allForProblem = await dbErr.getAllFromIndex("submissions", "by-problem", submission.problemId);
        for (const s of allForProblem) {
          await dbErr.put("submissions", {
            ...s,
            githubFilePath: void 0,
            githubPushed: false,
            pendingUpload: true,
            uploadRetries: 0
          });
        }
        const prob = await dbErr.get("problems", submission.problemId);
        if (prob) await dbErr.put("problems", { ...prob, githubSynced: false });
        logger.info("Background", `404: Reset all data for "${submission.problemTitle}" — will push fresh next sync`);
      } else {
        const db = await getDatabase();
        const sub = await db.get("submissions", submission.id);
        if (sub) {
          await db.put("submissions", { ...sub, uploadRetries: sub.uploadRetries + 1 });
        }
        await showUploadFailed(submission.problemTitle, errMessage);
      }
    }
  }
  try {
    if (!auth || !repo) return;
    const analytics = await computeAnalytics();
    const problems = await getAllProblems();
    const recent = problems.sort((a, b) => b.lastSolvedAt - a.lastSolvedAt).slice(0, 10).map((p) => ({
      title: p.title,
      platform: p.platform,
      difficulty: p.difficulty,
      url: p.url
    }));
    await updateRootReadme(auth, repo, {
      totalSolved: analytics.totalSolved,
      byPlatform: analytics.byPlatform,
      byLanguage: analytics.byLanguage,
      byDifficulty: analytics.byDifficulty,
      streak: analytics.streak.current,
      recentProblems: recent
    });
    await updateLastSyncTime();
  } catch (err) {
    logger.warn("Background", "Failed to update root README", err);
  }
}
async function enrichSubmissionFromAPI(localId, lcSubmissionId, slug) {
  const query = `
    query enrichSubmission($submissionId: Int!, $slug: String!) {
      submissionDetails(submissionId: $submissionId) {
        runtime
        runtimeDisplay
        runtimePercentile
        memoryDisplay
        memoryPercentile
        lang { verboseName }
      }
      question(titleSlug: $slug) {
        difficulty
        topicTags { name slug }
      }
    }`;
  const response = await fetch("https://leetcode.com/graphql/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { submissionId: parseInt(lcSubmissionId, 10), slug } }),
    credentials: "include"
  });
  if (!response.ok) throw new Error(`LeetCode API ${response.status}`);
  const json = await response.json();
  const details = json?.data?.submissionDetails;
  const question = json?.data?.question;
  const db = await getDatabase();
  const sub = await db.get("submissions", localId);
  if (!sub) return;
  const updates = {};
  if (details?.lang?.verboseName) {
    const langMap = {
      "C++": "cpp",
      "C++14": "cpp",
      "C++17": "cpp",
      "C++20": "cpp",
      "Java": "java",
      "Java 8": "java",
      "Java 11": "java",
      "Java 21": "java",
      "Python": "python",
      "Python3": "python3",
      "Python 3": "python3",
      "C": "c",
      "C#": "csharp",
      "JavaScript": "javascript",
      "TypeScript": "typescript",
      "Go": "go",
      "Rust": "rust",
      "Kotlin": "kotlin",
      "Swift": "swift",
      "Scala": "scala",
      "PHP": "php",
      "Ruby": "ruby",
      "Dart": "dart",
      "R": "r"
    };
    const lang = langMap[details.lang.verboseName];
    if (lang) updates.language = lang;
  }
  if (details?.runtimeDisplay && details.runtimeDisplay !== "0 ms") {
    updates.runtime = details.runtimeDisplay;
  }
  if (details?.runtimePercentile != null) updates.runtimePercentile = details.runtimePercentile;
  if (details?.memoryDisplay) updates.memory = details.memoryDisplay;
  if (details?.memoryPercentile != null) updates.memoryPercentile = details.memoryPercentile;
  if (question?.difficulty) {
    const diff = question.difficulty.toLowerCase();
    if (diff === "easy" || diff === "medium" || diff === "hard") {
      updates.difficulty = diff;
    }
  }
  if (question?.topicTags?.length) {
    updates.topics = question.topicTags.map((t) => t.slug);
    const problem = await db.get("problems", sub.problemId);
    if (problem) {
      const updatedTopics = question.topicTags.map((t) => t.slug);
      const updatedDiff = updates.difficulty ?? problem.difficulty;
      await db.put("problems", { ...problem, topics: updatedTopics, difficulty: updatedDiff });
    }
  }
  if (Object.keys(updates).length > 0) {
    await db.put("submissions", { ...sub, ...updates });
    logger.info("Background", `Enriched ${slug}: lang=${updates.language}, diff=${updates.difficulty}, topics=${updates.topics?.length ?? 0}`);
  }
}
async function handleSubmissionDetected(payload) {
  const { submission: raw } = payload;
  const problemId = `${raw.platform}:${raw.problemSlug}`;
  const db = await getDatabase();
  const recentForProblem = await db.getAllFromIndex("submissions", "by-problem", problemId);
  const alreadySaved = recentForProblem.some(
    (s) => s.platformSubmissionId === raw.platformSubmissionId && s.status === "accepted"
  );
  if (alreadySaved) {
    logger.info("Background", `Dedup: skipping already-saved submission ${raw.platformSubmissionId} for ${raw.problemTitle}`);
    return;
  }
  const isFakeId = !/^\d{6,}$/.test(raw.platformSubmissionId);
  if (isFakeId) {
    const thirtySecondsAgo = Date.now() - 30 * 1e3;
    const savedVeryRecently = recentForProblem.some(
      (s) => s.submittedAt >= thirtySecondsAgo && s.status === "accepted"
    );
    if (savedVeryRecently) {
      logger.info("Background", `Dedup: skipping fake-ID submission within 30s for ${raw.problemTitle}`);
      return;
    }
  }
  const submissionId = generateId();
  const submission = {
    ...raw,
    id: submissionId,
    problemId,
    githubPushed: false,
    pendingUpload: true,
    uploadRetries: 0
  };
  const existing = await getProblemById(problemId);
  const problem = {
    id: problemId,
    title: raw.problemTitle,
    platformProblemId: raw.platformProblemId,
    slug: raw.problemSlug,
    platform: raw.platform,
    url: raw.problemUrl,
    difficulty: raw.difficulty,
    topics: raw.topics,
    firstSolvedAt: existing?.firstSolvedAt ?? Date.now(),
    lastSolvedAt: Date.now(),
    submissionCount: (existing?.submissionCount ?? 0) + 1,
    notes: existing?.notes,
    bookmarked: existing?.bookmarked ?? false,
    bookmarkCollections: existing?.bookmarkCollections ?? [],
    customTags: existing?.customTags ?? [],
    githubSynced: existing?.githubSynced ?? false,
    revisionSchedule: existing?.revisionSchedule ?? {
      intervalIndex: 0,
      nextRevisionAt: Date.now() + REVISION_INTERVALS[0] * 864e5,
      revisionsCompleted: 0,
      easeFactor: 2.5
    }
  };
  await Promise.all([saveProblem(problem), saveSubmission(submission)]);
  await invalidateAnalyticsCache();
  logger.info("Background", `Saved submission: ${raw.problemTitle}`);
  const needsEnrichment = (submission.language === "unknown" || submission.difficulty === "unknown" || submission.topics.length === 0) && /^\d+$/.test(raw.platformSubmissionId);
  if (needsEnrichment) {
    await enrichSubmissionFromAPI(submission.id, raw.platformSubmissionId, raw.problemSlug).catch((err) => logger.warn("Background", "Enrichment failed", err));
  }
  const settings = await getSettings();
  if (settings.notifications.enabled) {
    try {
      const progress = await computeGoalProgress(settings);
      if (progress.dailyPercent >= 100 && progress.todayCount === settings.goals.daily) {
        await showGoalReached("daily", settings.goals.daily);
      }
    } catch (err) {
      logger.warn("Background", "Goal check failed", err);
    }
  }
  if (settings.github.autoPush) {
    await processUploadQueue();
  }
}
chrome.notifications.onButtonClicked.addListener(async (notifId, buttonIndex) => {
  if (notifId === "greendots_no_repo" && buttonIndex === 0) {
    chrome.tabs.create({ url: chrome.runtime.getURL("src/options/index.html") });
  }
  if (notifId.startsWith("greendots_daily_reminder")) {
    if (buttonIndex === 0) {
      chrome.tabs.create({ url: "https://leetcode.com/problemset/" });
    } else if (buttonIndex === 1) {
      const settings = await getSettings();
      const snooze = settings.reminders.snoozeDurationMinutes * 60 * 1e3;
      setTimeout(() => showDailyReminder(), snooze);
    }
  }
  if (notifId.startsWith("greendots_revision_")) {
    const problemId = notifId.replace("greendots_revision_", "");
    if (buttonIndex === 0) {
      await handleMarkRevisionDone(problemId);
    }
  }
});
chrome.notifications.onClicked.addListener((notifId) => {
  if (notifId.startsWith("greendots_upload_")) {
    chrome.tabs.create({ url: chrome.runtime.getURL("src/dashboard/index.html") });
  }
});
async function handleMarkRevisionDone(problemId) {
  const db = await getDatabase();
  const problem = await db.get("problems", problemId);
  if (!problem?.revisionSchedule) return;
  const { revisionSchedule } = problem;
  const nextIndex = Math.min(revisionSchedule.intervalIndex + 1, REVISION_INTERVALS.length - 1);
  const nextInterval = REVISION_INTERVALS[nextIndex] * 864e5;
  await db.put("problems", {
    ...problem,
    revisionSchedule: {
      ...revisionSchedule,
      intervalIndex: nextIndex,
      nextRevisionAt: Date.now() + nextInterval,
      revisionsCompleted: revisionSchedule.revisionsCompleted + 1,
      lastRevisedAt: Date.now()
    }
  });
  logger.info("Background", `Marked revision done for ${problemId}`);
}
chrome.runtime.onMessage.addListener(
  (message, _sender, sendResponse) => {
    handleMessage(message).then((response) => sendResponse(response)).catch((err) => {
      const error = err instanceof Error ? err.message : "Unknown error";
      logger.error("Background", `Message handler error for ${message.type}`, error);
      sendResponse({ success: false, error });
    });
    return true;
  }
);
async function handleMessage(message) {
  switch (message.type) {
    case "SUBMISSION_DETECTED": {
      if (!message.payload) break;
      await handleSubmissionDetected(message.payload);
      return { success: true };
    }
    case "GET_AUTH_STATUS": {
      const auth = await getAuthState();
      const repo = await getSelectedRepo();
      return { success: true, data: { auth, repo, isAuthenticated: !!auth } };
    }
    case "START_GITHUB_AUTH": {
      const auth = await startGitHubAuth();
      return { success: true, data: auth };
    }
    case "LOGOUT": {
      await logout();
      return { success: true };
    }
    case "GET_SETTINGS": {
      const settings = await getSettings();
      return { success: true, data: settings };
    }
    case "UPDATE_SETTINGS": {
      if (!message.payload) break;
      const updated = await updateSettings(message.payload);
      if ("reminders" in message.payload) {
        await setupAlarms();
      }
      if ("github" in message.payload && updated.github.autoPush) {
        await processUploadQueue().catch((err) => {
          logger.warn("Background", "Auto-push settings updated, queue processing failed", err);
        });
      }
      return { success: true, data: updated };
    }
    case "GET_ANALYTICS": {
      await invalidateAnalyticsCache();
      const analytics = await computeAnalytics();
      const settings = await getSettings();
      const goalProgress = await computeGoalProgress(settings);
      return { success: true, data: { analytics, goalProgress } };
    }
    case "GET_SUBMISSIONS": {
      const { limit = 50, offset = 0 } = message.payload || {};
      const all = await getRecentSubmissions(limit + offset);
      return { success: true, data: all.slice(offset, offset + limit) };
    }
    case "GET_PROBLEMS": {
      const { query, platform, difficulty } = message.payload || {};
      let problems = query ? await searchProblems(query) : await getAllProblems();
      if (platform) problems = problems.filter((p) => p.platform === platform);
      if (difficulty) problems = problems.filter((p) => p.difficulty === difficulty);
      return { success: true, data: problems };
    }
    case "AI_REQUEST": {
      if (!message.payload) break;
      const settings = await getSettings();
      const result = await processAIRequest(message.payload, settings);
      return { success: true, data: result };
    }
    case "OPEN_DASHBOARD": {
      chrome.tabs.create({ url: chrome.runtime.getURL("src/dashboard/index.html") });
      return { success: true };
    }
    case "GET_UPLOAD_QUEUE": {
      const pending = await getPendingUploads();
      return { success: true, data: pending };
    }
    case "RETRY_FAILED_UPLOADS": {
      await processUploadQueue();
      return { success: true };
    }
    case "TRIGGER_SYNC": {
      await processUploadQueue();
      return { success: true };
    }
    case "MARK_REVISION_DONE": {
      if (!message.payload) break;
      await handleMarkRevisionDone(message.payload.problemId);
      return { success: true };
    }
    case "GET_DUE_REVISIONS": {
      const due = await getDueRevisions();
      return { success: true, data: due };
    }
    case "EXPORT_DATA": {
      const data = await exportAllData();
      return { success: true, data };
    }
    case "CLEAR_HISTORY": {
      const keepAuth = message.payload?.keepAuth !== false;
      await clearAllHistory();
      if (!keepAuth) {
        await logout();
      }
      await invalidateAnalyticsCache();
      return { success: true };
    }
  }
  return { success: false, error: "Unknown message type" };
}

export { processUploadQueue };
//# sourceMappingURL=index.ts-Cxs6mZQ4.js.map

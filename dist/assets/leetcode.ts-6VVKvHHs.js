import { P as PlatformParser, s as startObserver } from './base-content-DTIpmTeA.js';

const LC_LANG_MAP = {
  "c++": "cpp",
  "cpp": "cpp",
  "c++17": "cpp",
  "c++20": "cpp",
  "c++14": "cpp",
  "c": "c",
  "java": "java",
  "java 8": "java",
  "java 11": "java",
  "java 21": "java",
  "python": "python",
  "python2": "python",
  "python3": "python3",
  "python 3": "python3",
  "javascript": "javascript",
  "js": "javascript",
  "node.js": "javascript",
  "typescript": "typescript",
  "ts": "typescript",
  "go": "go",
  "golang": "go",
  "rust": "rust",
  "kotlin": "kotlin",
  "swift": "swift",
  "c#": "csharp",
  "csharp": "csharp",
  "ruby": "ruby",
  "php": "php",
  "scala": "scala",
  "dart": "dart",
  "r": "r",
  "racket": "unknown",
  "erlang": "unknown",
  "elixir": "unknown",
  "mysql": "unknown",
  "mssql": "unknown",
  "oracle": "unknown",
  "bash": "unknown"
};
class LeetCodeParser extends PlatformParser {
  platformId = "leetcode";
  name = "LeetCode";
  hostnames = ["leetcode.com"];
  isSubmissionPage(url) {
    return /leetcode\.com\/problems\/[^/]+\/submissions\/\d+/.test(url) || /leetcode\.com\/problems\/[^/]+\/?$/.test(url);
  }
  isAcceptedSubmission(document) {
    const selectors = [
      '[data-e2e-locator="submission-result"]',
      '[class*="result-container"]',
      '[class*="SubmissionResult"]',
      '[class*="submission-result"]'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (!this.isVisibleElement(el)) continue;
      const text = el.textContent?.trim().toLowerCase() ?? "";
      if (text.includes("accepted")) return true;
    }
    const resultContainer = document.querySelector(
      '[data-e2e-locator="submission-result"], [class*="result-container"], [class*="submission-result"], [class*="SubmissionResult"]'
    );
    if (!this.isVisibleElement(resultContainer)) return false;
    return Array.from(resultContainer.querySelectorAll("span, div, p")).some((el) => {
      if (!this.isVisibleElement(el)) return false;
      const text = el.textContent?.trim().toLowerCase() ?? "";
      return text.includes("accepted") || text.includes("wrong answer") || text.includes("time limit exceeded");
    });
  }
  extractSubmission(document, url) {
    try {
      const slugMatch = url.match(/problems\/([^/]+)/);
      if (!slugMatch) return null;
      const slug = slugMatch[1];
      const submissionIdMatch = url.match(/submissions\/(\d+)/);
      const submissionId = submissionIdMatch?.[1] ?? `${slug}-${Date.now()}`;
      let title = this.formatSlugToTitle(slug);
      let rawTitle = "";
      const titleSelectors = [
        '[data-cy="question-title"]',
        'a[href*="/problems/"] .mr-2',
        'div[class*="title"] a',
        "title"
      ];
      for (const sel of titleSelectors) {
        const el = document.querySelector(sel);
        const text = el?.textContent?.trim();
        if (text && text.length > 2 && text.length < 120) {
          rawTitle = text.replace(/\s*[-|]\s*LeetCode.*$/i, "").trim();
          const cleaned = rawTitle.replace(/^\d+\.\s*/, "").replace(/^#\s*/, "").trim();
          if (cleaned) {
            title = cleaned;
            break;
          }
        }
      }
      const language = this.detectLanguage(document, url);
      const code = this.extractCode(document);
      const pageText = document.body.innerText || document.body.textContent || "";
      const runtimeMatch = pageText.match(/Runtime[:\s]+([\d]+\s*ms)/i);
      const memoryMatch = pageText.match(/Memory[:\s]+([\d.]+\s*(?:MB|KB))/i);
      const fasterMatch = pageText.match(/faster than\s*([\d.]+)\s*%/i);
      const lessMatch = pageText.match(/less than\s*([\d.]+)\s*%/i);
      const runtime = runtimeMatch?.[1]?.trim();
      const memory = memoryMatch?.[1]?.trim();
      const runtimePercentile = fasterMatch ? parseFloat(fasterMatch[1]) : void 0;
      const memoryPercentile = lessMatch ? parseFloat(lessMatch[1]) : void 0;
      let diffText = "";
      for (const sel of ['[class*="difficulty"]', "[diff]", ".text-olive", ".text-yellow", ".text-pink"]) {
        const el = document.querySelector(sel);
        if (el?.textContent) {
          diffText = el.textContent.trim();
          break;
        }
      }
      const difficulty = this.normalizeDifficulty(diffText);
      const topicEls = document.querySelectorAll('a[href*="/tag/"], [class*="topic-tag"], [class*="topicTag"]');
      const topics = Array.from(topicEls).map((el) => el.textContent?.trim() ?? "").filter((t) => t.length > 1 && t.length < 40).slice(0, 10);
      const platformProblemId = this.extractPlatformProblemId(rawTitle || void 0);
      return {
        platformSubmissionId: submissionId,
        problemTitle: title,
        platformProblemId,
        problemSlug: slug,
        problemUrl: `https://leetcode.com/problems/${slug}/`,
        platform: this.platformId,
        status: "accepted",
        language,
        code,
        submittedAt: Date.now(),
        runtime,
        memory,
        runtimePercentile,
        memoryPercentile,
        difficulty,
        topics
      };
    } catch (err) {
      console.error("[GreenDots:LeetCode] Extraction error:", err);
      return null;
    }
  }
  detectLanguage(document, url) {
    const e2e = document.querySelector('[data-e2e-locator="submission-language"]');
    if (e2e?.textContent?.trim()) {
      const lang = this.normalizeLanguage(e2e.textContent.trim());
      if (lang !== "unknown") return lang;
    }
    const listboxSelectors = [
      'button[id*="headlessui-listbox-button"] span',
      '[id*="headlessui-listbox-button"] span',
      // The language button in the editor toolbar
      'button[id*="language"] span',
      '[aria-label*="language" i] span'
    ];
    for (const sel of listboxSelectors) {
      const el = document.querySelector(sel);
      const text = el?.textContent?.trim();
      if (text && /^[A-Za-z0-9+#.\s]+$/.test(text) && text.length <= 20) {
        const lang = this.normalizeLanguage(text);
        if (lang !== "unknown") return lang;
      }
    }
    const allInteractive = document.querySelectorAll('button span, [role="option"], [role="listbox"] li');
    for (const el of allInteractive) {
      const text = el.textContent?.trim().toLowerCase() ?? "";
      if (LC_LANG_MAP[text] && LC_LANG_MAP[text] !== "unknown") {
        return LC_LANG_MAP[text];
      }
    }
    try {
      const nextDataEl = document.getElementById("__NEXT_DATA__");
      if (nextDataEl?.textContent) {
        const str = nextDataEl.textContent;
        const m = str.match(/"(?:lang|langSlug|language)"\s*:\s*"([^"]{1,20})"/);
        if (m) {
          const lang = this.normalizeLanguage(m[1]);
          if (lang !== "unknown") return lang;
        }
      }
    } catch {
    }
    try {
      const params = new URL(url).searchParams;
      const langParam = params.get("lang") ?? params.get("language");
      if (langParam) {
        const lang = this.normalizeLanguage(langParam);
        if (lang !== "unknown") return lang;
      }
    } catch {
    }
    const monacoEditor = document.querySelector("[data-mode-id]");
    if (monacoEditor) {
      const modeId = monacoEditor.getAttribute("data-mode-id") ?? "";
      const lang = this.normalizeLanguage(modeId);
      if (lang !== "unknown") return lang;
    }
    return "unknown";
  }
  extractCode(document) {
    const textarea = document.querySelector(
      '.monaco-editor textarea, textarea[class*="inputarea"]'
    );
    const val = textarea?.value?.trim();
    if (val && val.length > 5) return val;
    const viewLines = document.querySelectorAll(".view-line");
    if (viewLines.length > 0) {
      return Array.from(viewLines).map((l) => l.textContent ?? "").join("\n").trim();
    }
    const cmLines = document.querySelectorAll(".CodeMirror-line");
    if (cmLines.length > 0) {
      return Array.from(cmLines).map((l) => l.textContent ?? "").join("\n").trim();
    }
    const pre = document.querySelector("pre");
    if (pre?.textContent?.trim()) return pre.textContent.trim();
    return "// Code extraction unavailable. View solution on LeetCode.";
  }
  normalizeLanguage(raw) {
    return LC_LANG_MAP[raw.toLowerCase().trim()] ?? "unknown";
  }
  formatSlugToTitle(slug) {
    return slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  }
}
const leetCodeParser = new LeetCodeParser();

startObserver(leetCodeParser);
//# sourceMappingURL=leetcode.ts-6VVKvHHs.js.map

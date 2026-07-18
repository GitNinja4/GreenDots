import { P as PlatformParser, s as startObserver } from './base-content-DTIpmTeA.js';

const HR_LANG_MAP = {
  "c++": "cpp",
  "cpp": "cpp",
  "cpp14": "cpp",
  "cpp17": "cpp",
  "c++14": "cpp",
  "c++17": "cpp",
  "c": "c",
  "java": "java",
  "java8": "java",
  "java15": "java",
  "java 8": "java",
  "python": "python3",
  "python3": "python3",
  "pypy": "python3",
  "pypy3": "python3",
  "python 3": "python3",
  "javascript": "javascript",
  "js": "javascript",
  "node.js": "javascript",
  "nodejs": "javascript",
  "typescript": "typescript",
  "go": "go",
  "golang": "go",
  "rust": "rust",
  "kotlin": "kotlin",
  "swift": "swift",
  "csharp": "csharp",
  "c#": "csharp",
  "mono": "csharp",
  "ruby": "ruby",
  "php": "php",
  "scala": "scala",
  "dart": "dart",
  "r": "r",
  "perl": "unknown",
  "haskell": "unknown",
  "clojure": "unknown",
  "fortran": "unknown",
  "bash": "unknown",
  "sh": "unknown"
};
class HackerRankParser extends PlatformParser {
  platformId = "hackerrank";
  name = "HackerRank";
  hostnames = ["hackerrank.com"];
  isSubmissionPage(url) {
    return url.includes("hackerrank.com/challenges/");
  }
  isAcceptedSubmission(document) {
    const successSelectors = [
      ".congratulations-message",
      ".result-state-pass",
      '[class*="success"][class*="result"]'
    ];
    for (const sel of successSelectors) {
      const el = document.querySelector(sel);
      if (this.isVisibleElement(el)) return true;
    }
    const scoreEl = document.querySelector(".score-container");
    if (this.isVisibleElement(scoreEl)) {
      const text = scoreEl.textContent ?? "";
      const m = text.match(/(\d+)\s*\/\s*(\d+)/);
      if (m && m[1] === m[2] && parseInt(m[1]) > 0) return true;
    }
    return false;
  }
  extractSubmission(document, url) {
    try {
      const slugMatch = url.match(/challenges\/([^/?#/]+)/);
      if (!slugMatch) return null;
      const slug = slugMatch[1];
      const titleEl = document.querySelector(".challenge-heading h1, .challenge-name h1") || document.querySelector('[class*="challengeTitle"]') || document.querySelector('[class*="challenge-name"]') || document.querySelector("h1") || document.querySelector("title");
      const rawTitle = (titleEl?.textContent?.trim() ?? this.formatSlugToTitle(slug)).replace(/\s*[-|]\s*HackerRank.*$/i, "").trim();
      const title = rawTitle.replace(/^\d+\.\s*/, "").replace(/^#\s*/, "").trim();
      const language = this.detectLanguage(document, url);
      const code = this.extractCode(document);
      const diffEl = document.querySelector(".difficulty-block") || document.querySelector('[class*="difficulty"]') || document.querySelector('[class*="score"]');
      const difficulty = this.normalizeDifficulty(diffEl?.textContent ?? "");
      const topicEls = document.querySelectorAll('[class*="tag"], .badge-tag, [class*="domain"]');
      const topics = Array.from(topicEls).map((el) => el.textContent?.trim() ?? "").filter((t) => t.length > 1 && t.length < 40).slice(0, 10);
      return {
        platformSubmissionId: `${slug}-${Date.now()}`,
        problemTitle: title,
        platformProblemId: this.extractPlatformProblemId(rawTitle),
        problemSlug: slug,
        problemUrl: `https://www.hackerrank.com/challenges/${slug}/problem`,
        platform: this.platformId,
        status: "accepted",
        language,
        code,
        submittedAt: Date.now(),
        difficulty,
        topics
      };
    } catch (err) {
      console.error("[GreenDots:HackerRank] Extraction error:", err);
      return null;
    }
  }
  detectLanguage(document, _url) {
    const rsSelectors = [
      ".Select-value-label",
      ".select-language .Select-value-label",
      '[class*="language"] .Select-value-label',
      '[class*="language"] [class*="single-value"]',
      '[class*="languageSelector"] [class*="value"]',
      // HackerRank 2024 custom dropdown
      '[data-key="language"] [class*="value"]',
      '.editor-top-bar [class*="dropdown"] [class*="selected"]'
    ];
    for (const sel of rsSelectors) {
      const el = document.querySelector(sel);
      const text = el?.textContent?.trim();
      if (text) {
        const lang = this.normalizeLanguage(text);
        if (lang !== "unknown") return lang;
      }
    }
    const editorWrapper = document.querySelector(
      '[data-language], [data-lang], [class*="editor-container"], .editor'
    );
    if (editorWrapper) {
      const dataLang = editorWrapper.getAttribute("data-language") ?? editorWrapper.getAttribute("data-lang") ?? "";
      if (dataLang) {
        const lang = this.normalizeLanguage(dataLang);
        if (lang !== "unknown") return lang;
      }
    }
    const cmEditor = document.querySelector(".CodeMirror");
    if (cmEditor) {
      const classes = Array.from(cmEditor.classList);
      for (const cls of classes) {
        const m = cls.match(/^cm-(?:mode-|lang-)(.+)/);
        if (m) {
          const lang = this.normalizeLanguage(m[1]);
          if (lang !== "unknown") return lang;
        }
      }
    }
    try {
      const scripts = document.querySelectorAll("script:not([src])");
      for (const script of scripts) {
        const text = script.textContent ?? "";
        if (text.includes("language") || text.includes("langId")) {
          const m = text.match(/"(?:language|langId|lang)"\s*:\s*"([^"]{1,20})"/);
          if (m) {
            const lang = this.normalizeLanguage(m[1]);
            if (lang !== "unknown") return lang;
          }
        }
      }
    } catch {
    }
    const allOptions = document.querySelectorAll(
      'option, [role="option"], [class*="Select-option"]'
    );
    for (const el of allOptions) {
      const isSelected = el.getAttribute("aria-selected") === "true" || el.classList.contains("is-selected") || el.selected;
      if (isSelected) {
        const text = el.textContent?.trim() ?? "";
        const lang = this.normalizeLanguage(text);
        if (lang !== "unknown") return lang;
      }
    }
    return "unknown";
  }
  extractCode(document) {
    const cmLines = document.querySelectorAll(".CodeMirror-line");
    if (cmLines.length > 0) {
      return Array.from(cmLines).map((l) => l.textContent ?? "").join("\n").trim();
    }
    const textarea = document.querySelector(
      'textarea.editor, textarea[name="code"], .CodeMirror textarea'
    );
    if (textarea?.value?.trim()) return textarea.value.trim();
    const monacoTA = document.querySelector(
      '.monaco-editor textarea, textarea[class*="inputarea"]'
    );
    if (monacoTA?.value?.trim()) return monacoTA.value.trim();
    return "// Code extraction unavailable. View solution on HackerRank.";
  }
  normalizeLanguage(raw) {
    return HR_LANG_MAP[raw.toLowerCase().trim()] ?? "unknown";
  }
  formatSlugToTitle(slug) {
    return slug.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  }
}
const hackerRankParser = new HackerRankParser();

startObserver(hackerRankParser);
//# sourceMappingURL=hackerrank.ts-bcAJG9R4.js.map

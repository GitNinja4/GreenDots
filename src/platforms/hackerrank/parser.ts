/**
 * GreenDots – HackerRank Platform Parser
 *
 * Language detection strategy (in order):
 *  1. React Select dropdown value label
 *  2. data-language attribute on the editor/container
 *  3. CodeMirror mode class (cm-mode-*)
 *  4. HackerRank's window.__hr_user_lang or embedded JSON
 *  5. URL path (some challenge URLs include the language)
 */

import { PlatformParser, type ParsedSubmission } from '../base';
import type { Language } from '../../types/platform';

const HR_LANG_MAP: Record<string, Language> = {
  'c++': 'cpp', 'cpp': 'cpp', 'cpp14': 'cpp', 'cpp17': 'cpp', 'c++14': 'cpp', 'c++17': 'cpp',
  'c': 'c',
  'java': 'java', 'java8': 'java', 'java15': 'java', 'java 8': 'java',
  'python': 'python3', 'python3': 'python3', 'pypy': 'python3', 'pypy3': 'python3',
  'python 3': 'python3',
  'javascript': 'javascript', 'js': 'javascript', 'node.js': 'javascript', 'nodejs': 'javascript',
  'typescript': 'typescript',
  'go': 'go', 'golang': 'go',
  'rust': 'rust',
  'kotlin': 'kotlin',
  'swift': 'swift',
  'csharp': 'csharp', 'c#': 'csharp', 'mono': 'csharp',
  'ruby': 'ruby',
  'php': 'php',
  'scala': 'scala',
  'dart': 'dart',
  'r': 'r',
  'perl': 'unknown', 'haskell': 'unknown', 'clojure': 'unknown', 'fortran': 'unknown',
  'bash': 'unknown', 'sh': 'unknown',
};

export class HackerRankParser extends PlatformParser {
  readonly platformId = 'hackerrank' as const;
  readonly name = 'HackerRank';
  readonly hostnames = ['hackerrank.com'];

  isSubmissionPage(url: string): boolean {
    return url.includes('hackerrank.com/challenges/');
  }

  isAcceptedSubmission(document: Document): boolean {
    const successSelectors = [
      '.congratulations-message',
      '.result-state-pass',
      '[class*="success"][class*="result"]',
    ];
    for (const sel of successSelectors) {
      const el = document.querySelector(sel);
      if (this.isVisibleElement(el)) return true;
    }

    const scoreEl = document.querySelector('.score-container');
    if (this.isVisibleElement(scoreEl)) {
      const text = scoreEl.textContent ?? '';
      const m = text.match(/(\d+)\s*\/\s*(\d+)/);
      if (m && m[1] === m[2] && parseInt(m[1]) > 0) return true;
    }
    return false;
  }

  extractSubmission(document: Document, url: string): ParsedSubmission | null {
    try {
      const slugMatch = url.match(/challenges\/([^/?#/]+)/);
      if (!slugMatch) return null;
      const slug = slugMatch[1];

      // ── Title ─────────────────────────────────────────────────────
      const titleEl =
        document.querySelector('.challenge-heading h1, .challenge-name h1') ||
        document.querySelector('[class*="challengeTitle"]') ||
        document.querySelector('[class*="challenge-name"]') ||
        document.querySelector('h1') ||
        document.querySelector('title');
      const rawTitle = (titleEl?.textContent?.trim() ?? this.formatSlugToTitle(slug))
        .replace(/\s*[-|]\s*HackerRank.*$/i, '').trim();
      const title = rawTitle
        .replace(/^\d+\.\s*/, '')
        .replace(/^#\s*/, '')
        .trim();

      // ── Language ──────────────────────────────────────────────────
      const language = this.detectLanguage(document, url);

      // ── Code ──────────────────────────────────────────────────────
      const code = this.extractCode(document);

      // ── Difficulty ────────────────────────────────────────────────
      const diffEl =
        document.querySelector('.difficulty-block') ||
        document.querySelector('[class*="difficulty"]') ||
        document.querySelector('[class*="score"]');
      const difficulty = this.normalizeDifficulty(diffEl?.textContent ?? '');

      // ── Topics ────────────────────────────────────────────────────
      const topicEls = document.querySelectorAll('[class*="tag"], .badge-tag, [class*="domain"]');
      const topics = Array.from(topicEls)
        .map((el) => el.textContent?.trim() ?? '')
        .filter((t) => t.length > 1 && t.length < 40)
        .slice(0, 10);

      return {
        platformSubmissionId: `${slug}-${Date.now()}`,
        problemTitle: title,
        platformProblemId: this.extractPlatformProblemId(rawTitle),
        problemSlug: slug,
        problemUrl: `https://www.hackerrank.com/challenges/${slug}/problem`,
        platform: this.platformId,
        status: 'accepted',
        language,
        code,
        submittedAt: Date.now(),
        difficulty,
        topics,
      };
    } catch (err) {
      console.error('[GreenDots:HackerRank] Extraction error:', err);
      return null;
    }
  }

  private detectLanguage(document: Document, _url: string): Language {
    // 1. React-Select value label (HackerRank uses react-select for language picker)
    const rsSelectors = [
      '.Select-value-label',
      '.select-language .Select-value-label',
      '[class*="language"] .Select-value-label',
      '[class*="language"] [class*="single-value"]',
      '[class*="languageSelector"] [class*="value"]',
      // HackerRank 2024 custom dropdown
      '[data-key="language"] [class*="value"]',
      '.editor-top-bar [class*="dropdown"] [class*="selected"]',
    ];
    for (const sel of rsSelectors) {
      const el = document.querySelector(sel);
      const text = el?.textContent?.trim();
      if (text) {
        const lang = this.normalizeLanguage(text);
        if (lang !== 'unknown') return lang;
      }
    }

    // 2. data-language / data-lang attribute on editor wrapper
    const editorWrapper = document.querySelector(
      '[data-language], [data-lang], [class*="editor-container"], .editor',
    );
    if (editorWrapper) {
      const dataLang = editorWrapper.getAttribute('data-language') ??
                       editorWrapper.getAttribute('data-lang') ?? '';
      if (dataLang) {
        const lang = this.normalizeLanguage(dataLang);
        if (lang !== 'unknown') return lang;
      }
    }

    // 3. CodeMirror mode — HackerRank uses CM with mode names
    const cmEditor = document.querySelector('.CodeMirror');
    if (cmEditor) {
      const classes = Array.from(cmEditor.classList);
      for (const cls of classes) {
        // cm-s-monokai + cm-mode-cpp etc.
        const m = cls.match(/^cm-(?:mode-|lang-)(.+)/);
        if (m) {
          const lang = this.normalizeLanguage(m[1]);
          if (lang !== 'unknown') return lang;
        }
      }
    }

    // 4. Embedded window data — HackerRank sometimes puts language in a script tag
    try {
      const scripts = document.querySelectorAll('script:not([src])');
      for (const script of scripts) {
        const text = script.textContent ?? '';
        if (text.includes('language') || text.includes('langId')) {
          const m = text.match(/"(?:language|langId|lang)"\s*:\s*"([^"]{1,20})"/);
          if (m) {
            const lang = this.normalizeLanguage(m[1]);
            if (lang !== 'unknown') return lang;
          }
        }
      }
    } catch { /* ignore */ }

    // 5. Scan all dropdown options visible
    const allOptions = document.querySelectorAll(
      'option, [role="option"], [class*="Select-option"]',
    );
    // Find the "selected" one
    for (const el of allOptions) {
      const isSelected = el.getAttribute('aria-selected') === 'true' ||
                         el.classList.contains('is-selected') ||
                         (el as HTMLOptionElement).selected;
      if (isSelected) {
        const text = el.textContent?.trim() ?? '';
        const lang = this.normalizeLanguage(text);
        if (lang !== 'unknown') return lang;
      }
    }

    return 'unknown';
  }

  private extractCode(document: Document): string {
    // CodeMirror (HackerRank primary editor)
    const cmLines = document.querySelectorAll('.CodeMirror-line');
    if (cmLines.length > 0) {
      return Array.from(cmLines).map((l) => l.textContent ?? '').join('\n').trim();
    }
    // Textarea fallback
    const textarea = document.querySelector<HTMLTextAreaElement>(
      'textarea.editor, textarea[name="code"], .CodeMirror textarea',
    );
    if (textarea?.value?.trim()) return textarea.value.trim();
    // Monaco
    const monacoTA = document.querySelector<HTMLTextAreaElement>(
      '.monaco-editor textarea, textarea[class*="inputarea"]',
    );
    if (monacoTA?.value?.trim()) return monacoTA.value.trim();

    return '// Code extraction unavailable. View solution on HackerRank.';
  }

  protected normalizeLanguage(raw: string): Language {
    return HR_LANG_MAP[raw.toLowerCase().trim()] ?? 'unknown';
  }

  private formatSlugToTitle(slug: string): string {
    return slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
}

export const hackerRankParser = new HackerRankParser();

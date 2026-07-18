/**
 * GreenDots – GeeksForGeeks Platform Parser
 *
 * Language detection strategy (in order):
 *  1. Active tab text in the code view tabs
 *  2. data-lang attribute on the ACE editor container
 *  3. Selected option in the language dropdown
 *  4. Scan known GFG language selectors
 *  5. Infer from ACE editor mode class
 */

import { PlatformParser, type ParsedSubmission } from '../base';
import type { Language } from '../../types/platform';

const GFG_LANG_MAP: Record<string, Language> = {
  'c++': 'cpp', 'c++14': 'cpp', 'c++17': 'cpp', 'c++20': 'cpp', 'cpp': 'cpp',
  'cpp14': 'cpp', 'cpp17': 'cpp', 'cpp20': 'cpp',
  'c': 'c',
  'java': 'java', 'java 8': 'java', 'java 11': 'java', 'java 17': 'java',
  'python': 'python3', 'python3': 'python3', 'python 3': 'python3', 'python2': 'python3', 'python 2': 'python3', 'py': 'python3',
  'javascript': 'javascript', 'js': 'javascript', 'node.js': 'javascript', 'nodejs': 'javascript',
  'typescript': 'typescript', 'ts': 'typescript',
  'go': 'go', 'golang': 'go',
  'ruby': 'ruby',
  'php': 'php',
  'swift': 'swift',
  'kotlin': 'kotlin',
  'csharp': 'csharp', 'c#': 'csharp', 'c sharp': 'csharp',
  'scala': 'scala',
  'rust': 'rust',
};

export class GFGParser extends PlatformParser {
  readonly platformId = 'geeksforgeeks' as const;
  readonly name = 'GeeksForGeeks';
  readonly hostnames = ['geeksforgeeks.org'];

  isSubmissionPage(url: string): boolean {
    return (
      url.includes('geeksforgeeks.org/problems/') ||
      url.includes('practice.geeksforgeeks.org/problems/')
    );
  }

  isAcceptedSubmission(document: Document): boolean {
    const resultSelectors = [
      '.result-modal__result',
      '[class*="resultContent"]',
      '[class*="result__heading"]',
      '[class*="verdict"]',
      '#result-modal',
      '[class*="correct"]',
      '[class*="accepted"]',
      '[class*="success"]',
      '[id*="result"]',
    ];

    for (const sel of resultSelectors) {
      const el = document.querySelector(sel);
      if (!this.isVisibleElement(el)) continue;
      const text = el.textContent?.toLowerCase() ?? '';
      if (
        text.includes('correct') ||
        text.includes('accepted') ||
        text.includes('success') ||
        text.includes('passed')
      ) {
        return true;
      }
    }

    const bodyText = document.body?.textContent?.toLowerCase() ?? '';
    return bodyText.includes('accepted') || bodyText.includes('correct answer');
  }

  extractSubmission(document: Document, url: string): ParsedSubmission | null {
    try {
      const slugMatch = url.match(/problems\/([^/?#]+)/);
      if (!slugMatch) return null;
      const slug = slugMatch[1];

      // ── Title ─────────────────────────────────────────────────────
      const titleEl =
        document.querySelector('.problem-statement h1') ||
        document.querySelector('[class*="problem-title"]') ||
        document.querySelector('.problem-header h1') ||
        document.querySelector('h1') ||
        document.querySelector('title');
      const rawTitle = (titleEl?.textContent?.trim() ?? this.formatSlugToTitle(slug))
        .replace(/\s*[-|]\s*GeeksForGeeks.*$/i, '')
        .replace(/\s*\|\s*.*$/i, '')
        .trim();
      const title = rawTitle
        .replace(/^\d+\.\s*/, '')
        .replace(/^#\s*/, '')
        .replace(/\s+/g, ' ')
        .trim();

      // ── Language ──────────────────────────────────────────────────
      const language = this.detectLanguage(document);

      // ── Code ──────────────────────────────────────────────────────
      const code = this.extractCode(document);

      // ── Difficulty ────────────────────────────────────────────────
      const difficulty = this.extractDifficulty(document);

      // ── Topics ────────────────────────────────────────────────────
      const topicEls = document.querySelectorAll('.tag, [class*="tag"], .badge, [class*="topic"]');
      const topics = Array.from(topicEls)
        .map((el) => el.textContent?.trim() ?? '')
        .filter((t) => t.length > 1 && t.length < 40)
        .slice(0, 10);

      return {
        platformSubmissionId: `${slug}-${Date.now()}`,
        problemTitle: title,
        platformProblemId: this.extractPlatformProblemId(rawTitle),
        problemSlug: slug,
        problemUrl: url.split('?')[0],
        platform: this.platformId,
        status: 'accepted',
        language,
        code,
        submittedAt: Date.now(),
        difficulty,
        topics,
      };
    } catch (err) {
      console.error('[GreenDots:GFG] Extraction error:', err);
      return null;
    }
  }

  private extractDifficulty(document: Document): Difficulty {
    const difficultySelectors = [
      '.difficulty',
      '[class*="difficulty"]',
      '.pill',
      '.difficulty-level',
      '.problem-difficulty',
      '.difficulty-tag',
      '.level',
      '[data-test*="difficulty"]',
    ];

    for (const selector of difficultySelectors) {
      const el = document.querySelector(selector);
      const text = el?.textContent?.trim() ?? '';
      const difficulty = this.normalizeDifficulty(text);
      if (difficulty !== 'unknown') return difficulty;
    }

    const pageText = document.body.innerText || document.body.textContent || '';
    const match = pageText.match(/\bDifficulty[:\s]*([A-Za-z]+)\b/i) || pageText.match(/\b(Easy|Medium|Hard)\b/i);
    if (match) {
      return this.normalizeDifficulty(match[1]);
    }

    return 'unknown';
  }

  private detectLanguage(document: Document): Language {
    const probes = [
      '.code-view-tabs .active',
      '[class*="tab"][class*="active"]',
      '[class*="selectedLang"]',
      '[class*="lang"][class*="active"]',
      '.language-dropdown .selected',
      '[class*="languageDropdown"] [class*="value"]',
      '[class*="lang-dropdown"] [class*="value"]',
      '[class*="editor-language"]',
      '[data-lang]',
      '[data-language]',
      'select[name="language"] option:checked',
      'select[id*="lang"] option:checked',
      'select[id*="language"] option:checked',
      'select[class*="language"] option:checked',
    ];

    for (const selector of probes) {
      const el = document.querySelector(selector);
      if (!el || !this.isVisibleElement(el)) continue;
      const text = el.textContent?.trim() ?? (el as HTMLOptionElement)?.value ?? '';
      if (text) {
        const lang = this.normalizeLanguage(text);
        if (lang !== 'unknown') return lang;
      }
    }

    const aceContainer = document.querySelector('[class*="ace_editor"]');
    if (aceContainer) {
      const dataLang = aceContainer.getAttribute('data-lang') ??
                       aceContainer.getAttribute('lang') ?? '';
      if (dataLang) {
        const lang = this.normalizeLanguage(dataLang);
        if (lang !== 'unknown') return lang;
      }
      const classes = Array.from(aceContainer.classList);
      for (const cls of classes) {
        const m = cls.match(/^(?:ace_mode-|lang-)(.+)/);
        if (m) {
          const lang = this.normalizeLanguage(m[1]);
          if (lang !== 'unknown') return lang;
        }
      }
    }

    const code = this.extractCode(document);
    const inferredFromCode = this.inferLanguageFromCode(code);
    if (inferredFromCode !== 'unknown') return inferredFromCode;

    return 'unknown';
  }

  private inferLanguageFromCode(code: string): Language {
    const text = code.trim();
    if (!text) return 'unknown';

    const lower = text.toLowerCase();
    if (/^\s*#include\b|\bstd::|\bcout<<|\bcin>>|\busing namespace std\b/.test(text)) {
      return 'cpp';
    }
    if (/\bfunc main\(|\bpackage \w+\b/.test(text) && /\bprintln!\b|\bfn \w+\(/.test(text)) {
      return 'rust';
    }
    if (/\b(public class|System\.out\.println|String \[\] args|import java\.|@Override)\b/.test(text)) {
      return 'java';
    }
    if (/\bdef [a-zA-Z_][a-zA-Z0-9_]*\(|\bprint\(|\bimport (sys|math|re|json|collections)\b/.test(lower)) {
      return 'python3';
    }
    if (/\bconsole\.log\b|\bfunction [a-zA-Z_]|\b(?:let|const|var) [a-zA-Z_]/.test(lower)) {
      return 'javascript';
    }
    if (/\bimport \w+ from ['"].+['"]|\btype [A-Za-z0-9_]+ =/.test(lower)) {
      return 'typescript';
    }
    if (/\bpackage [a-zA-Z0-9_.]+;|\bfun main\(/.test(text) && /\bval |\bvar |:\s*Int\b|:\s*String\b/.test(text)) {
      return 'kotlin';
    }
    if (/\bpackage [a-zA-Z0-9_.]+;/.test(text) && /\bpublic static void main\b/.test(text)) {
      return 'java';
    }
    if (/\bfunc main\(|\bimport \w+\b/.test(text) && /\bfmt\.Println\b/.test(text)) {
      return 'go';
    }
    if (/\bprintf\(|\bscanf\(|\b#include <stdio.h>/.test(text)) {
      return 'c';
    }

    return 'unknown';
  }

  private extractCode(document: Document): string {
    // ACE editor lines
    const aceLines = document.querySelectorAll('.ace_line');
    if (aceLines.length > 0) {
      return Array.from(aceLines).map((l) => l.textContent ?? '').join('\n').trim();
    }
    // CodeMirror
    const cmLines = document.querySelectorAll('.CodeMirror-line');
    if (cmLines.length > 0) {
      return Array.from(cmLines).map((l) => l.textContent ?? '').join('\n').trim();
    }
    // Monaco textarea
    const textarea = document.querySelector<HTMLTextAreaElement>(
      '.monaco-editor textarea, textarea[name="code"], textarea[class*="inputarea"]',
    );
    if (textarea?.value?.trim()) return textarea.value.trim();
    // pre/code block
    const pre = document.querySelector('pre code, pre');
    if (pre?.textContent?.trim()) return pre.textContent.trim();

    return '// Code extraction unavailable. View solution on GeeksForGeeks.';
  }

  protected normalizeLanguage(raw: string): Language {
    const normalized = raw.toLowerCase().trim();
    if (!normalized) return 'unknown';

    // Remove compiler metadata and suffixes like "(GCC 9.2)", "[GNU]", "– g++", etc.
    const cleaned = normalized
      .replace(/\(.*?\)/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/–.*$/g, '')
      .replace(/—.*$/g, '')
      .replace(/[^a-z0-9+#]+/g, ' ')
      .trim();

    const direct = GFG_LANG_MAP[cleaned];
    if (direct) return direct;

    const tokenMatch = cleaned.match(/^(c\+\+|cpp|python\s*3|python\s*2|python|py|typescript|ts|javascript|js|java|go|golang|rust|kotlin|swift|php|ruby|scala|dart|csharp|c#|c)\b/);
    if (tokenMatch) {
      const token = tokenMatch[1].replace(/\s+/g, ' ');
      return GFG_LANG_MAP[token as keyof typeof GFG_LANG_MAP] ?? 'unknown';
    }

    return 'unknown';
  }

  private formatSlugToTitle(slug: string): string {
    return slug.replace(/-\d+$/, '').split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
}

export const gfgParser = new GFGParser();

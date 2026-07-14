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
  'c++': 'cpp', 'c++ 14': 'cpp', 'c++ 17': 'cpp', 'cpp': 'cpp',
  'c': 'c',
  'java': 'java', 'java 8': 'java',
  'python': 'python3', 'python3': 'python3', 'python 3': 'python3',
  'javascript': 'javascript', 'js': 'javascript',
  'go': 'go', 'golang': 'go',
  'ruby': 'ruby',
  'php': 'php',
  'swift': 'swift',
  'kotlin': 'kotlin',
  'csharp': 'csharp', 'c#': 'csharp',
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
    // GFG 2024: result modal or verdict area
    const resultSelectors = [
      '.result-modal__result',
      '[class*="resultContent"]',
      '[class*="result__heading"]',
      '[class*="verdict"]',
      '#result-modal',
      '[class*="correct"]',
    ];
    for (const sel of resultSelectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const text = el.textContent?.toLowerCase() ?? '';
      if (text.includes('correct') || text.includes('solved') || text.includes('accepted')) {
        return true;
      }
    }
    return false;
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
        document.querySelector('h1') ||
        document.querySelector('title');
      const title = (titleEl?.textContent?.trim() ?? this.formatSlugToTitle(slug))
        .replace(/\s*[-|]\s*GeeksForGeeks.*$/i, '').trim();

      // ── Language ──────────────────────────────────────────────────
      const language = this.detectLanguage(document);

      // ── Code ──────────────────────────────────────────────────────
      const code = this.extractCode(document);

      // ── Difficulty ────────────────────────────────────────────────
      const diffEl =
        document.querySelector('.difficulty') ||
        document.querySelector('[class*="difficulty"]') ||
        document.querySelector('.pill');
      const difficulty = this.normalizeDifficulty(diffEl?.textContent ?? '');

      // ── Topics ────────────────────────────────────────────────────
      const topicEls = document.querySelectorAll('.tag, [class*="tag"], .badge, [class*="topic"]');
      const topics = Array.from(topicEls)
        .map((el) => el.textContent?.trim() ?? '')
        .filter((t) => t.length > 1 && t.length < 40)
        .slice(0, 10);

      return {
        platformSubmissionId: `${slug}-${Date.now()}`,
        problemTitle: title,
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

  private detectLanguage(document: Document): Language {
    // 1. Active tab in the code-view tabs (shows current language)
    const activeTab =
      document.querySelector('.code-view-tabs .active') ||
      document.querySelector('[class*="tab"][class*="active"]') ||
      document.querySelector('[class*="selectedLang"]');
    if (activeTab?.textContent?.trim()) {
      const lang = this.normalizeLanguage(activeTab.textContent.trim());
      if (lang !== 'unknown') return lang;
    }

    // 2. Language dropdown selected value
    const dropdownSelectors = [
      'select[name="language"] option:checked',
      'select[id*="lang"] option:checked',
      '.language-dropdown .selected',
      '[class*="language"] [class*="selected"]',
      // GFG 2024 uses a custom dropdown
      '[class*="languageDropdown"] [class*="value"]',
      '[class*="lang-dropdown"] [class*="value"]',
    ];
    for (const sel of dropdownSelectors) {
      const el = document.querySelector(sel);
      const text = el?.textContent?.trim() ?? (el as HTMLOptionElement)?.value ?? '';
      if (text) {
        const lang = this.normalizeLanguage(text);
        if (lang !== 'unknown') return lang;
      }
    }

    // 3. ACE editor data-lang attribute
    const aceContainer = document.querySelector('[class*="ace_editor"]');
    if (aceContainer) {
      const dataLang = aceContainer.getAttribute('data-lang') ??
                       aceContainer.getAttribute('lang') ?? '';
      if (dataLang) {
        const lang = this.normalizeLanguage(dataLang);
        if (lang !== 'unknown') return lang;
      }
      // Infer from ACE mode class: ace_mode-cpp, ace_mode-java etc.
      const classes = Array.from(aceContainer.classList);
      for (const cls of classes) {
        const m = cls.match(/^(?:ace_mode-|lang-)(.+)/);
        if (m) {
          const lang = this.normalizeLanguage(m[1]);
          if (lang !== 'unknown') return lang;
        }
      }
    }

    // 4. Scan all option/button text for an exact language match
    const allOptions = document.querySelectorAll('option, [role="option"], [class*="lang-item"]');
    for (const el of allOptions) {
      const text = el.textContent?.trim().toLowerCase() ?? '';
      if (GFG_LANG_MAP[text]) return GFG_LANG_MAP[text];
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
    return GFG_LANG_MAP[raw.toLowerCase().trim()] ?? 'unknown';
  }

  private formatSlugToTitle(slug: string): string {
    return slug.replace(/-\d+$/, '').split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
}

export const gfgParser = new GFGParser();

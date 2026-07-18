/**
 * GreenDots – Platform Parser Base Class
 * All platform parsers extend this abstract class.
 * Provides a plugin architecture for adding new platforms.
 */

import type { PlatformId, Difficulty, Language } from '../types/platform';
import type { SubmissionStatus } from '../types/submission';

/** Result of an accepted submission extraction */
export interface ParsedSubmission {
  platformSubmissionId: string;
  problemTitle: string;
  platformProblemId?: string;
  problemSlug: string;
  problemUrl: string;
  platform: PlatformId;
  status: SubmissionStatus;
  language: Language;
  code: string;
  submittedAt: number;
  runtime?: string;
  memory?: string;
  runtimePercentile?: number;
  memoryPercentile?: number;
  difficulty: Difficulty;
  topics: string[];
}

/**
 * Abstract base class for platform parsers.
 * Each supported platform implements this interface.
 */
export abstract class PlatformParser {
  abstract readonly platformId: PlatformId;
  abstract readonly name: string;
  abstract readonly hostnames: string[];

  /** Whether this parser handles the current page */
  abstract isSubmissionPage(url: string): boolean;

  /** Whether the current page shows an accepted result */
  abstract isAcceptedSubmission(document: Document): boolean;

  /** Extract submission data from the current page */
  abstract extractSubmission(document: Document, url: string): ParsedSubmission | null;

  /** Map raw language string to canonical Language type */
  protected abstract normalizeLanguage(raw: string): Language;

  /** Map raw difficulty string to canonical Difficulty */
  protected normalizeDifficulty(raw: string): Difficulty {
    const lower = raw.toLowerCase();
    if (lower.includes('easy')) return 'easy';
    if (lower.includes('medium') || lower.includes('moderate')) return 'medium';
    if (lower.includes('hard') || lower.includes('difficult')) return 'hard';
    return 'unknown';
  }

  /** Generate a problem ID from platform and slug */
  protected makeProblemId(slug: string): string {
    return `${this.platformId}:${slug}`;
  }

  /** Generate a submission ID from platform and submission id */
  protected makeSubmissionId(submissionId: string): string {
    return `${this.platformId}:${submissionId}`;
  }

  protected isVisibleElement(el: Element | null): boolean {
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;

    const style = window.getComputedStyle(el as HTMLElement);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  }

  protected extractPlatformProblemId(text?: string): string | undefined {
    const value = text?.trim();
    if (!value) return undefined;

    const directMatch = value.match(/^(?:#\s*)?(\d+)(?:[.\-:\s]|\s+|$)/);
    if (directMatch) return directMatch[1];

    const problemMatch = value.match(/\b(?:problem|question)\s*#?\s*(\d+)\b/i);
    if (problemMatch) return problemMatch[1];

    const ordinalMatch = value.match(/^(\d+)(?:st|nd|rd|th)\b/i);
    if (ordinalMatch) return ordinalMatch[1];

    return undefined;
  }
}

/** Registry of all platform parsers */
class PlatformRegistry {
  private parsers = new Map<PlatformId, PlatformParser>();

  register(parser: PlatformParser): void {
    this.parsers.set(parser.platformId, parser);
  }

  get(platformId: PlatformId): PlatformParser | undefined {
    return this.parsers.get(platformId);
  }

  getAll(): PlatformParser[] {
    return Array.from(this.parsers.values());
  }

  /** Find parser for a given hostname */
  findForHostname(hostname: string): PlatformParser | undefined {
    return this.getAll().find((p) =>
      p.hostnames.some((h) => hostname.includes(h)),
    );
  }
}

export const platformRegistry = new PlatformRegistry();

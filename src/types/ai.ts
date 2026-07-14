/**
 * AI feature type definitions.
 */

/** AI feature request types */
export type AIFeature =
  | 'explain'
  | 'optimize'
  | 'suggest_approach'
  | 'find_mistakes'
  | 'flashcard'
  | 'interview_notes'
  | 'pseudocode'
  | 'time_complexity'
  | 'space_complexity'
  | 'revision_summary';

/** AI request payload */
export interface AIRequest {
  feature: AIFeature;
  code: string;
  language: string;
  problemTitle: string;
  problemUrl?: string;
  difficulty?: string;
  topics?: string[];
  additionalContext?: string;
}

/** AI response */
export interface AIResponse {
  feature: AIFeature;
  result: string;
  model: string;
  tokensUsed?: number;
  generatedAt: number;
}

/** AI flashcard */
export interface AIFlashcard {
  id: string;
  problemId: string;
  front: string;
  back: string;
  difficulty: 'easy' | 'medium' | 'hard';
  createdAt: number;
  reviewedAt?: number;
}

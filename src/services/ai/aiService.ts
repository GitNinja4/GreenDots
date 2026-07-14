/**
 * GreenDots – AI Service
 * Integrates with multiple LLM providers for code analysis and learning features.
 * Supports OpenAI, Anthropic, Google Gemini, and local Ollama.
 */

import type { AIRequest, AIResponse } from '../../types/ai';
import type { AppSettings } from '../../types/settings';
import { logger } from '../../utils/logger';

/** Prompt templates for each AI feature */
const PROMPTS: Record<string, (req: AIRequest) => string> = {
  explain: (req) => `You are an expert software engineer and competitive programming coach.

Explain the following ${req.language} solution to "${req.problemTitle}" (Difficulty: ${req.difficulty || 'unknown'}, Topics: ${req.topics?.join(', ') || 'N/A'}).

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

For the problem "${req.problemTitle}" (Difficulty: ${req.difficulty || 'unknown'}, Topics: ${req.topics?.join(', ') || 'N/A'}):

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

Problem: "${req.problemTitle}" (${req.difficulty}, Topics: ${req.topics?.join(', ')})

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

  revision_summary: (req) => `Create a concise revision summary for "${req.problemTitle}" (${req.difficulty}, ${req.topics?.join(', ')}).

Solution:
\`\`\`${req.language}
${req.code}
\`\`\`

Summary should include:
1. Core insight / key observation to solve this problem
2. Algorithm in 3 bullet points
3. Complexity at a glance
4. "Remember this for interviews" tip
Keep it short enough to read in 2 minutes.`,
};

/** Call the OpenAI API */
async function callOpenAI(
  prompt: string,
  apiKey: string,
  model = 'gpt-4o-mini',
): Promise<{ text: string; model: string; tokens?: number }> {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`OpenAI error ${response.status}: ${err.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return {
    text: data.choices[0].message.content,
    model: data.model,
    tokens: data.usage?.total_tokens,
  };
}

/** Call the Anthropic API */
async function callAnthropic(
  prompt: string,
  apiKey: string,
  model = 'claude-3-haiku-20240307',
): Promise<{ text: string; model: string; tokens?: number }> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Anthropic error ${response.status}: ${err.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return {
    text: data.content[0].text,
    model: data.model,
    tokens: data.usage?.input_tokens + data.usage?.output_tokens,
  };
}

/** Call the Google Gemini API */
async function callGemini(
  prompt: string,
  apiKey: string,
  model = 'gemini-1.5-flash',
): Promise<{ text: string; model: string }> {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 2000 },
      }),
    },
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Gemini error ${response.status}: ${err.error?.message || response.statusText}`);
  }

  const data = await response.json();
  return {
    text: data.candidates[0].content.parts[0].text,
    model,
  };
}

/** Call local Ollama instance */
async function callOllama(
  prompt: string,
  model = 'llama3',
  endpoint = 'http://localhost:11434',
): Promise<{ text: string; model: string }> {
  const response = await fetch(`${endpoint}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
    }),
  });

  if (!response.ok) {
    throw new Error(`Ollama error ${response.status}: ${response.statusText}`);
  }

  const data = await response.json();
  return { text: data.response, model };
}

/**
 * Process an AI request using the configured provider.
 */
export async function processAIRequest(
  request: AIRequest,
  settings: AppSettings,
): Promise<AIResponse> {
  const { provider, apiKey, model, endpoint } = settings.ai;

  if (provider === 'none') {
    throw new Error('No AI provider configured. Please set up an AI provider in Settings.');
  }

  const promptFn = PROMPTS[request.feature];
  if (!promptFn) {
    throw new Error(`Unknown AI feature: ${request.feature}`);
  }

  const prompt = promptFn(request);

  logger.info('AI', `Processing ${request.feature} request via ${provider}`);

  let result: { text: string; model: string; tokens?: number };

  switch (provider) {
    case 'openai':
      if (!apiKey) throw new Error('OpenAI API key not configured.');
      result = await callOpenAI(prompt, apiKey, model);
      break;

    case 'anthropic':
      if (!apiKey) throw new Error('Anthropic API key not configured.');
      result = await callAnthropic(prompt, apiKey, model);
      break;

    case 'gemini':
      if (!apiKey) throw new Error('Gemini API key not configured.');
      result = await callGemini(prompt, apiKey, model);
      break;

    case 'ollama':
      result = await callOllama(prompt, model || 'llama3', endpoint);
      break;

    default:
      throw new Error(`Unsupported AI provider: ${provider}`);
  }

  return {
    feature: request.feature,
    result: result.text,
    model: result.model,
    tokensUsed: result.tokens,
    generatedAt: Date.now(),
  };
}

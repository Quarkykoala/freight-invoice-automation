/**
 * GLM-5.1 provider adapter.
 * Calls the GLM-5.1 API to extract structured shipment JSON from OCR text.
 * Includes strict JSON parsing with fallback retry logic.
 */

import { getEnv } from '../../../config/env';
import { getSystemPrompt } from '../prompts';
import type { ShipmentData, TokenUsage } from '../../../types';

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1500;

/**
 * Sleep helper for retry backoff.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calls GLM-5.1 API to extract structured shipment data from OCR text.
 *
 * @param prompt - the full user prompt containing the document text and schema instructions
 * @returns raw JSON string output from the model
 */
export async function callGlm51(prompt: string): Promise<{ rawOutput: string; usage: TokenUsage | null }> {
  const env = getEnv();

  const requestBody = {
    model: env.GLM_EXTRACTION_MODEL,
    messages: [
      { role: 'system', content: getSystemPrompt() },
      { role: 'user', content: prompt },
    ],
    response_format: { type: 'json_object' },
    max_tokens: 8000,
    temperature: 0,
  };

  let lastError: string | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(`${env.GLM_BASE_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.GLM_API_KEY}`,
        },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        const errorBody = await response.text().catch(() => '');
        const retryable = response.status >= 500 || response.status === 429;
        lastError = `GLM-5.1 API returned ${response.status}: ${errorBody}`;

        if (retryable && attempt < MAX_RETRIES) {
          await sleep(RETRY_DELAY_MS * attempt);
          continue;
        }
        throw new Error(lastError);
      }

      const data = await response.json() as Record<string, unknown>;
      const choices = (data as any).choices;

      if (!choices || !choices.length) {
        throw new Error('GLM-5.1 response contained no choices');
      }

      const rawOutput = choices[0]?.message?.content ?? '';
      const usage = (data as any).usage;

      const tokenUsage: TokenUsage | null = usage
        ? {
            input_tokens: usage.prompt_tokens ?? 0,
            output_tokens: usage.completion_tokens ?? 0,
            total_tokens: usage.total_tokens ?? 0,
          }
        : null;

      return { rawOutput, usage: tokenUsage };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < MAX_RETRIES) {
        await sleep(RETRY_DELAY_MS * attempt);
        continue;
      }
      throw new Error(`GLM-5.1 extraction failed after ${attempt} attempt(s): ${lastError}`);
    }
  }

  throw new Error(`GLM-5.1 extraction failed after ${MAX_RETRIES} attempts: ${lastError ?? 'unknown'}`);
}

/**
 * Parses a raw JSON string from GLM-5.1 into structured ShipmentData.
 * Attempts multiple parsing strategies for robustness.
 *
 * @param rawOutput - the raw string response from GLM-5.1
 * @returns parsed ShipmentData object
 */
export function parseExtractionOutput(rawOutput: string): { parsed: ShipmentData | null; error: string | null } {
  // Strategy 1: Direct JSON parse
  try {
    const parsed = JSON.parse(rawOutput);
    return { parsed: parsed as ShipmentData, error: null };
  } catch {
    // Strategy 2: Extract JSON from markdown code fences
    const codeBlockMatch = rawOutput.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (codeBlockMatch) {
      try {
        const parsed = JSON.parse(codeBlockMatch[1].trim());
        return { parsed: parsed as ShipmentData, error: null };
      } catch {
        // Continue to next strategy
      }
    }

    // Strategy 3: Find outermost JSON object by brace matching
    const jsonMatch = extractOutermostJson(rawOutput);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch);
        return { parsed: parsed as ShipmentData, error: null };
      } catch {
        // All strategies failed
      }
    }
  }

  return {
    parsed: null,
    error: `Failed to parse JSON from model output. Output length: ${rawOutput.length}. First 200 chars: ${rawOutput.substring(0, 200)}`,
  };
}

/**
 * Extracts the outermost JSON object from a string by matching braces.
 */
function extractOutermostJson(text: string): string | null {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = start; i < text.length; i++) {
    const char = text[i];

    if (escape) {
      escape = false;
      continue;
    }

    if (char === '\\' && inString) {
      escape = true;
      continue;
    }

    if (char === '"' && !escape) {
      inString = !inString;
      continue;
    }

    if (!inString) {
      if (char === '{') depth++;
      if (char === '}') {
        depth--;
        if (depth === 0) {
          return text.substring(start, i + 1);
        }
      }
    }
  }

  return null;
}

/**
 * Convenience function: extract structured data from OCR text using GLM-5.1.
 */
export async function extractFields(
  documentText: string
): Promise<{ rawOutput: string; parsed: ShipmentData | null; error: string | null; usage: TokenUsage | null }> {
  const { rawOutput, usage } = await callGlm51(documentText);
  const { parsed, error } = parseExtractionOutput(rawOutput);
  return { rawOutput, parsed, error, usage };
}

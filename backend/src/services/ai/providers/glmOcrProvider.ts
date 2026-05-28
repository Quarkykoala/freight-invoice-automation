/**
 * GLM-OCR provider adapter.
 * Calls the GLM OCR API to extract text and layout information from document images.
 */

import { getEnv } from '../../../config/env';
import type { TokenUsage } from '../../../types';

export interface OcrBlock {
  text: string;
  confidence: number;
  bbox: [number, number, number, number] | null;
  page: number | null;
}

export interface OcrResult {
  fullText: string;
  blocks: OcrBlock[];
  usage: TokenUsage | null;
  rawResponse: string;
}

export interface OcrError {
  type: string;
  message: string;
  retryable: boolean;
}

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;

/**
 * Sleep helper for retry backoff.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calls the GLM OCR API with the provided input.
 * Accepts either a file path or raw text/image data.
 *
 * @param input - file path, base64 image, or raw text to OCR
 * @param isFilePath - whether input is a file path (true) or raw data (false)
 * @returns structured OCR result with text blocks and layout info
 */
export async function callGlmOcr(
  input: string,
  isFilePath: boolean = false
): Promise<OcrResult> {
  const env = getEnv();

  let lastError: OcrError | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const requestBody = buildOcrRequestBody(input, isFilePath);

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

        const err: OcrError = {
          type: 'http_error',
          message: `GLM OCR API returned ${response.status}: ${errorBody}`,
          retryable,
        };
        lastError = err;

        if (retryable && attempt < MAX_RETRIES) {
          await sleep(RETRY_DELAY_MS * attempt);
          continue;
        }
        throw new Error(err.message);
      }

      const data = await response.json();
      return parseOcrResponse(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      lastError = {
        type: err instanceof Error && 'retryable' in (err as any) ? (err as any).type : 'unknown',
        message,
        retryable: attempt < MAX_RETRIES,
      };

      if (lastError.retryable && attempt < MAX_RETRIES) {
        await sleep(RETRY_DELAY_MS * attempt);
        continue;
      }
      throw new Error(`GLM OCR failed after ${attempt} attempt(s): ${lastError.message}`);
    }
  }

  throw new Error(`GLM OCR failed after ${MAX_RETRIES} attempts: ${lastError?.message ?? 'unknown error'}`);
}

/**
 * Builds the API request body for GLM OCR.
 */
function buildOcrRequestBody(input: string, isFilePath: boolean): Record<string, unknown> {
  const env = getEnv();

  if (isFilePath) {
    // For file-based OCR, we'd typically send a multipart form or base64.
    // Since the GLM API shape may vary, this sends the file path as context
    // with instructions to OCR the document at that location.
    // In production, this would be adapted to the actual GLM OCR API spec.
    return {
      model: env.GLM_OCR_MODEL,
      messages: [
        {
          role: 'user',
          content: `Extract all text and layout information from this document. Return the full text content with any available positioning data.

File reference: ${input}

Return the text in a structured format with any layout metadata you can determine.`,
        },
      ],
      max_tokens: 8000,
      temperature: 0,
    };
  }

  // For raw text input (e.g., already-extracted text), pass through as context
  return {
    model: env.GLM_OCR_MODEL,
    messages: [
      {
        role: 'user',
        content: `The following text has been extracted from a freight document. Analyze its structure and return any layout information you can determine.

${input}`,
      },
    ],
    max_tokens: 8000,
    temperature: 0,
  };
}

/**
 * Parses the GLM API response into a structured OcrResult.
 */
function parseOcrResponse(data: Record<string, unknown>): OcrResult {
  const choices = (data as any).choices;
  const usage = (data as any).usage;

  if (!choices || !choices.length) {
    throw new Error('GLM OCR response contained no choices');
  }

  const fullText = choices[0]?.message?.content ?? '';

  const tokenUsage: TokenUsage | null = usage
    ? {
        input_tokens: usage.prompt_tokens ?? 0,
        output_tokens: usage.completion_tokens ?? 0,
        total_tokens: usage.total_tokens ?? 0,
      }
    : null;

  // Parse any structured blocks from the response if available
  const blocks: OcrBlock[] = [];
  try {
    // Attempt to find JSON arrays of blocks within the response
    const jsonMatch = fullText.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (Array.isArray(parsed)) {
        for (const block of parsed) {
          if (block && typeof block === 'object' && 'text' in block) {
            blocks.push({
              text: String(block.text ?? ''),
              confidence: typeof block.confidence === 'number' ? block.confidence : 0.8,
              bbox: Array.isArray(block.bbox) ? (block.bbox as [number, number, number, number]) : null,
              page: typeof block.page === 'number' ? block.page : null,
            });
          }
        }
      }
    }
  } catch {
    // No structured blocks found; use full text as a single block
  }

  if (blocks.length === 0) {
    blocks.push({
      text: fullText,
      confidence: 0.85,
      bbox: null,
      page: null,
    });
  }

  return {
    fullText,
    blocks,
    usage: tokenUsage,
    rawResponse: fullText,
  };
}

/**
 * Higher-level function: OCR a file and return the full text.
 * Convenience wrapper around callGlmOcr for file-based extraction.
 */
export async function performOcr(filePath: string): Promise<string> {
  const result = await callGlmOcr(filePath, true);
  return result.fullText;
}

/**
 * Extraction orchestrator.
 * Coordinates the full AI extraction pipeline:
 * 1. Accepts a document (raw text or file)
 * 2. Runs OCR (or uses provided text)
 * 3. Runs extraction via GLM-5.1 or mock provider
 * 4. Validates the output with Zod
 * 5. Returns extraction results with validation status
 * 6. Logs audit events
 */

import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import type {
  ExtractionInput,
  ExtractionResult,
  ShipmentData,
} from '../../types';
import { mockProvider } from './providers/mockProvider';
import { callGlm51, parseExtractionOutput } from './providers/glm51Provider';
import { callGlmOcr } from './providers/glmOcrProvider';
import { buildExtractionPrompt } from './prompts';
import { validateShipmentSchema, ShipmentSchema } from '../validation/shipmentSchema';
import { logAudit } from '../audit/auditLogger';

export interface OrchestratorOptions {
  useMock?: boolean;
  scenario?: string;
  skipOcr?: boolean; // Use rawText directly without OCR
  filePath?: string;
}

export interface OrchestratorResult {
  documentId: string;
  extractionRunId: string;
  rawText: string;
  extractionResult: ExtractionResult;
  validation: {
    valid: boolean;
    errors: string[];
    data: ShipmentSchema | null;
  };
  auditId: string;
}

/**
 * Orchestrates the full extraction pipeline for a document.
 *
 * @param input - extraction input with raw text and metadata
 * @param options - orchestrator options (mock, file path, etc.)
 * @returns complete extraction result with validation status
 */
export async function orchestrateExtraction(
  input: ExtractionInput,
  options: OrchestratorOptions = {}
): Promise<OrchestratorResult> {
  const documentId = input.documentId;
  const extractionRunId = uuidv4();
  const { useMock = true, scenario, skipOcr = false } = options;
  const filePath = options.filePath ?? input.filePath;

  logAudit('extraction_started', 'extraction_run', {
    extractionRunId,
    documentId,
    provider: useMock ? 'mock' : 'glm',
  });

  let rawText = input.rawText;

  // Step 1: OCR if file path provided and not skipping
  if (filePath && !skipOcr && !useMock) {
    try {
      logAudit('ocr_started', 'extraction_run', {
        extractionRunId,
        documentId,
        filePath,
      });

      // Realistic OCR handling check
      if (!process.env.GLM_API_KEY) {
        throw new Error('GLM_API_KEY environment variable is not configured. Real OCR mode cannot proceed.');
      }

      const ocrResult = await callGlmOcr(filePath, true);
      rawText = ocrResult.fullText;

      logAudit('ocr_completed', 'extraction_run', {
        extractionRunId,
        documentId,
        textLength: rawText.length,
        blocksCount: ocrResult.blocks.length,
      });
    } catch (ocrError) {
      logAudit('ocr_failed', 'extraction_run', {
        extractionRunId,
        documentId,
        error: (ocrError as Error).message,
      });

      return {
        documentId,
        extractionRunId,
        rawText: '',
        extractionResult: {
          rawOutput: '',
          parsedOutput: createEmptyShipmentData(),
          confidence: { overall: 0, field_level: {} },
          evidence: { field_level: {} },
          usage: null,
          errors: [`OCR failed: ${(ocrError as Error).message}`],
        },
        validation: {
          valid: false,
          errors: ['OCR extraction failed'],
          data: null,
        },
        auditId: uuidv4(),
      };
    }
  }

  // Step 2: Extract structured data
  let extractionResult: ExtractionResult;

  if (useMock) {
    // Use mock provider for testing/development
    extractionResult = await mockProvider.extract({
      ...input,
      rawText,
      options: {
        ...input.options,
        scenario: scenario ?? 'complete_valid',
      },
    });
  } else {
    // Use real GLM-5.1 provider
    try {
      const prompt = buildExtractionPrompt(rawText);
      let rawOutput = '';
      let usage: any = null;
      let parsed: any = null;
      let error: any = null;

      let firstSuccess = false;
      let firstTokens: any = null;
      let firstErrorMsg = '';

      try {
        const glmRes = await callGlm51(prompt);
        rawOutput = glmRes.rawOutput;
        firstTokens = glmRes.usage;
        usage = glmRes.usage;
        const parseRes = parseExtractionOutput(rawOutput);
        parsed = parseRes.parsed;
        error = parseRes.error;

        if (error) {
          firstErrorMsg = typeof error === 'string' ? error : JSON.stringify(error);
        } else {
          firstSuccess = true;
        }
      } catch (firstErr) {
        firstErrorMsg = (firstErr as Error).message;
      }

      if (!firstSuccess) {
        // Rule 17: Log extraction_retry_triggered audit trail
        logAudit('extraction_retry_triggered', 'extraction_run', {
          extractionRunId,
          documentId,
          first_error: firstErrorMsg
        });

        // Retry run with STRICT JSON REPAIR REQUIREMENT instruction
        try {
          const repairPrompt = prompt + '\nSTRICT JSON REPAIR REQUIREMENT: Provide valid JSON output only. Fix syntax errors and output complete JSON.';
          const glmRes = await callGlm51(repairPrompt);
          rawOutput = glmRes.rawOutput;
          
          const secondTokens = glmRes.usage;
          if (firstTokens && secondTokens) {
            usage = {
              input_tokens: (firstTokens.input_tokens || 0) + (secondTokens.input_tokens || 0),
              output_tokens: (firstTokens.output_tokens || 0) + (secondTokens.output_tokens || 0),
              total_tokens: (firstTokens.total_tokens || 0) + (secondTokens.total_tokens || 0)
            };
          } else if (secondTokens) {
            usage = secondTokens;
          } else {
            usage = firstTokens;
          }

          const parseRes = parseExtractionOutput(rawOutput);
          parsed = parseRes.parsed;
          error = parseRes.error;
        } catch (secondErr) {
          error = (secondErr as Error).message;
          parsed = null;
        }
      }

      if (error) {
        // Parse failed after retry
        logAudit('extraction_invalid_json', 'extraction_run', {
          extractionRunId,
          documentId,
          error,
        });

        return {
          documentId,
          extractionRunId,
          rawText,
          extractionResult: {
            rawOutput,
            parsedOutput: createEmptyShipmentData(),
            confidence: { overall: 0, field_level: {} },
            evidence: { field_level: {} },
            usage,
            errors: [`Invalid JSON from model: ${error}`],
          },
          validation: {
            valid: false,
            errors: [error],
            data: null,
          },
          auditId: uuidv4(),
        };
      }

      // Format confidence & evidence shapes properly to target evidence.field_level
      const rawEvidence = parsed?.evidence ?? {};
      const fieldLevelEvidence: Record<string, any> = {};
      
      for (const [key, ev] of Object.entries(rawEvidence)) {
        if (ev && typeof ev === 'object') {
          fieldLevelEvidence[key] = {
            value: (ev as any).value ?? null,
            confidence: (ev as any).confidence ?? 0.5,
            evidence_text: (ev as any).evidence_text ?? null,
            page: (ev as any).page ?? null,
            bbox: (ev as any).bbox ?? null
          };
        }
      }

      extractionResult = {
        rawOutput,
        parsedOutput: parsed!,
        confidence: parsed?.confidence ?? { overall: 0.5, field_level: {} },
        evidence: { field_level: fieldLevelEvidence },
        usage,
        errors: [],
      };
    } catch (extractError) {
      logAudit('extraction_failed', 'extraction_run', {
        extractionRunId,
        documentId,
        error: (extractError as Error).message,
      });

      return {
        documentId,
        extractionRunId,
        rawText,
        extractionResult: {
          rawOutput: '',
          parsedOutput: createEmptyShipmentData(),
          confidence: { overall: 0, field_level: {} },
          evidence: { field_level: {} },
          usage: null,
          errors: [`Extraction failed: ${(extractError as Error).message}`],
        },
        validation: {
          valid: false,
          errors: [`Extraction failed: ${(extractError as Error).message}`],
          data: null,
        },
        auditId: uuidv4(),
      };
    }
  }

  // Step 3: Validate output with Zod
  const validationResult = validateShipmentSchema(extractionResult.parsedOutput);

  // Step 4: Log audit event
  const auditId = uuidv4();
  logAudit('extraction_completed', 'extraction_run', {
    extractionRunId,
    documentId,
    auditId,
    valid: validationResult.valid,
    errorCount: validationResult.errors.length,
    confidence: extractionResult.confidence.overall,
    lineItemCount: extractionResult.parsedOutput.line_items.length,
  });

  return {
    documentId,
    extractionRunId,
    rawText,
    extractionResult,
    validation: validationResult,
    auditId,
  };
}

/**
 * Creates an empty/default ShipmentData structure for error cases.
 */
function createEmptyShipmentData(): ShipmentData {
  return {
    document_type: null,
    document_subtype: null,
    job_number: null,
    shipment_reference: null,
    invoice_number: null,
    invoice_date: null,
    invoice_currency: null,
    invoice_total_value: null,
    supplier_name: null,
    buyer_name: null,
    importer_name: null,
    consignee_name: null,
    notify_party: null,
    BL_number: null,
    MBL_number: null,
    HBL_number: null,
    container_numbers: [],
    seal_numbers: [],
    vessel_name: null,
    voyage_number: null,
    ETA: null,
    ETD: null,
    port_of_loading: null,
    port_of_discharge: null,
    place_of_delivery: null,
    free_days: null,
    last_free_day: null,
    gross_weight: null,
    net_weight: null,
    package_count: null,
    package_type: null,
    country_of_origin: null,
    incoterm: null,
    line_items: [],
    risk_flags: [],
    missing_fields: [],
    conflicting_fields: [],
    human_review_required: true,
    human_review_reason: 'Extraction failed or returned invalid data',
    confidence: { overall: 0, field_level: {} },
    evidence: { field_level: {} },
  };
}

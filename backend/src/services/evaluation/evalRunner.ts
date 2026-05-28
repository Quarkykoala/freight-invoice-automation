/**
 * Evaluation runner for benchmarking extraction accuracy.
 * Compares model output against expected (ground truth) data.
 */
import type { ShipmentData, EvalMetrics, FieldComparison, EvaluationExample, EvaluationRun } from '../../types';
import { calculateFieldAccuracy, calculateCriticalFieldRecall } from './metrics';
import { dbStorage } from '../../db/storageAdapter';

export interface EvaluationResult {
  exampleId: string;
  exampleName: string;
  modelOutput: ShipmentData | null;
  metrics: EvalMetrics;
  fieldComparison: FieldComparison[];
  createdAt: string;
}

/**
 * Registers a test example for evaluation.
 */
export async function registerExample(example: Omit<EvaluationExample, 'id' | 'created_at'> & { id?: string }): Promise<EvaluationExample> {
  return dbStorage.createExample(example);
}

/**
 * Runs an evaluation against a single example and stores the run.
 */
export async function runEvaluation(
  example: EvaluationExample,
  modelOutput: ShipmentData
): Promise<EvaluationResult> {
  const fieldComparison = compareFields(example.expected_output, modelOutput);
  const metrics = computeEvalMetrics(example.expected_output, modelOutput, fieldComparison);

  // Persist run inside DB Storage
  await dbStorage.createEvaluationRun({
    example_id: example.id,
    model_output: modelOutput,
    metrics
  });

  return {
    exampleId: example.id,
    exampleName: example.name,
    modelOutput,
    metrics,
    fieldComparison,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Compares expected vs actual fields and returns per-field match results.
 */
export function compareFields(
  expected: ShipmentData,
  actual: ShipmentData
): FieldComparison[] {
  const comparisons: FieldComparison[] = [];
  const allFields = new Set([...Object.keys(expected), ...Object.keys(actual)]) as Set<keyof ShipmentData>;

  for (const field of allFields) {
    // Skip internal fields and arrays that are validated separately
    if (['line_items', 'risk_flags', 'missing_fields', 'conflicting_fields', 'confidence', 'evidence'].includes(field)) {
      continue;
    }
    const exp = expected[field];
    const act = actual[field];

    comparisons.push({
      field,
      expected: exp,
      actual: act,
      match: deepEqual(exp, act),
    });
  }

  return comparisons;
}

/**
 * Deep equality check for field values.
 */
function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }

  if (typeof a === 'object' && typeof b === 'object') {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    if (keysA.length !== keysB.length) return false;
    return keysA.every((key) => deepEqual((a as any)[key], (b as any)[key]));
  }

  return false;
}

/**
 * Computes evaluation metrics from field comparison results.
 */
function computeEvalMetrics(
  expected: ShipmentData,
  actual: ShipmentData,
  comparisons: FieldComparison[]
): EvalMetrics {
  const fieldAccuracy = calculateFieldAccuracy(comparisons);
  const criticalFieldRecall = calculateCriticalFieldRecall(expected, actual);
  const jsonValid = true; // Assumed valid if we got here
  const humanCorrectionRate = 1 - fieldAccuracy; // Fields that didn't match need correction

  const overallScore = (fieldAccuracy * 0.3 + criticalFieldRecall * 0.4 + (jsonValid ? 0.1 : 0) + (1 - humanCorrectionRate) * 0.2);

  return {
    field_accuracy: fieldAccuracy,
    json_valid: jsonValid,
    critical_field_recall: criticalFieldRecall,
    human_correction_rate: humanCorrectionRate,
    overall_score: overallScore,
  };
}

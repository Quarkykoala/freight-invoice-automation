// Numeric consistency validation
import type { ShipmentData, NumericIssue } from '../../types';

export interface NumericConsistencyResult {
  valid: boolean;
  issues: NumericIssue[];
}

// Default tolerance for numeric comparisons (5%)
const DEFAULT_TOLERANCE_PCT = 0.05;

/**
 * Computes the expected line amount from quantity and unit price.
 */
export function computeLineAmount(quantity: number | null | undefined, unit_price: number | null | undefined): number {
  if (quantity == null || unit_price == null) return 0;
  return quantity * unit_price;
}

/**
 * Sums all valid line item amounts, skipping null amounts.
 */
export function sumLineAmounts(data: ShipmentData): number {
  if (!data.line_items) return 0;

  let total = 0;
  for (const item of data.line_items) {
    if (item.amount != null) {
      total += item.amount;
    }
  }
  return total;
}

/**
 * Validates numeric consistency across a shipment record.
 */
export function validateNumericConsistency(
  data: ShipmentData,
  tolerancePct: number = DEFAULT_TOLERANCE_PCT
): NumericConsistencyResult {
  const issues: NumericIssue[] = [];

  if (!data.line_items || data.line_items.length === 0) {
    return { valid: true, issues };
  }

  let sumOfAmounts = 0;
  let lineIndex = 0;

  for (const item of data.line_items) {
    const quantity = item.quantity;
    const unitPrice = item.unit_price;
    const amount = item.amount;

    // Skip items missing any of the three values
    if (quantity == null || unitPrice == null || amount == null) {
      lineIndex++;
      continue;
    }

    const expectedAmount = quantity * unitPrice;

    if (expectedAmount !== 0) {
      const pctDiff = Math.abs(expectedAmount - amount) / Math.abs(expectedAmount);
      if (pctDiff > tolerancePct) {
        issues.push({
          type: 'line_amount_mismatch',
          lineIndex,
          expected: expectedAmount,
          actual: amount,
          tolerance_pct: tolerancePct,
          message: `Line ${lineIndex + 1}: quantity (${quantity}) x unit_price (${unitPrice}) = ${expectedAmount}, but amount is ${amount}`,
        });
      }
    } else if (amount !== 0) {
      issues.push({
        type: 'line_amount_mismatch',
        lineIndex,
        expected: 0,
        actual: amount,
        tolerance_pct: tolerancePct,
        message: `Line ${lineIndex + 1}: expected amount 0 but got ${amount}`,
      });
    }

    sumOfAmounts += amount;
    lineIndex++;
  }

  // Invoice total consistency
  if (data.invoice_total_value != null && sumOfAmounts > 0) {
    const pctDiff = Math.abs(data.invoice_total_value - sumOfAmounts) / sumOfAmounts;
    if (pctDiff > tolerancePct) {
      issues.push({
        type: 'total_mismatch',
        expected: sumOfAmounts,
        actual: data.invoice_total_value,
        tolerance_pct: tolerancePct,
        message: `Invoice total (${data.invoice_total_value}) does not match sum of line amounts (${sumOfAmounts}). Difference: ${(pctDiff * 100).toFixed(1)}%`,
      });
    }
  }

  // Weight consistency
  if (data.gross_weight != null && data.net_weight != null) {
    if (data.gross_weight <= data.net_weight) {
      issues.push({
        type: 'weight_inconsistency',
        expected: data.gross_weight,
        actual: data.net_weight,
        tolerance_pct: 0,
        message: `Gross weight (${data.gross_weight} kg) is not greater than net weight (${data.net_weight} kg)`,
      });
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  };
}

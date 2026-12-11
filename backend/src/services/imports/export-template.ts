/**
 * Export template XLSX generator for import workflows.
 *
 * Takes resolved import rows and a canonical template header order,
 * produces a deterministic XLSX buffer with columns in the exact
 * template order.  Missing fields produce empty cells.
 *
 * Pure function — no I/O, no side effects.
 */
import * as XLSX from 'xlsx';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * A single resolved import row.  Values are keyed by field name; the field
 * name must match (case-sensitive) one of the `templateHeaders` to land in
 * the correct column.
 */
export interface ResolvedImportRow {
  [fieldName: string]: unknown;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Validate that the output headers are an exact match — same length, same
 * strings, same order — as the canonical template headers.
 *
 * Returns `true` when the arrays are identical, `false` otherwise.
 */
export function validateHeadersMatch(
  outputHeaders: string[],
  templateHeaders: string[],
): boolean {
  if (outputHeaders.length !== templateHeaders.length) return false;
  for (let i = 0; i < outputHeaders.length; i++) {
    if (outputHeaders[i] !== templateHeaders[i]) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Generator
// ---------------------------------------------------------------------------

/**
 * Build an XLSX buffer with the resolved rows in the exact column order
 * given by `templateHeaders`.
 *
 * - Header row uses `templateHeaders` verbatim.
 * - Each data row maps values by field-name lookup; absent fields render as
 *   empty cells.
 * - Supports any number of rows (streaming not required — XLSX handles
 *   large arrays efficiently in memory).
 *
 * @param resolvedRows — Array of resolved import rows (can be empty).
 * @param templateHeaders — Canonical header strings in display order (e.g.
 *   158 columns for the SW template).  Only fields present here appear in
 *   the output.
 * @returns Node `Buffer` of the generated `.xlsx` file.
 */
export function generateImportTemplateXlsx(
  resolvedRows: ResolvedImportRow[],
  templateHeaders: string[],
): Buffer {
  const headerCount = templateHeaders.length;

  // Build worksheet data as an array of arrays (aoa).
  // Row 0 = headers; subsequent rows = data.
  const data: unknown[][] = new Array(resolvedRows.length + 1);
  data[0] = templateHeaders;

  for (let ri = 0; ri < resolvedRows.length; ri++) {
    const row = resolvedRows[ri];
    const outRow: unknown[] = new Array(headerCount);
    for (let ci = 0; ci < headerCount; ci++) {
      const key = templateHeaders[ci];
      const val = row[key];
      // null / undefined → empty cell; falsy but valid values (0, false, "")
      // are preserved.
      outRow[ci] = val ?? '';
    }
    data[ri + 1] = outRow;
  }

  const ws: XLSX.WorkSheet = XLSX.utils.aoa_to_sheet(data);

  // Auto-fit column widths (cap at 50 chars to keep the file lean)
  ws['!cols'] = templateHeaders.map((h) => ({
    wch: Math.min(Math.max(h.length, 8), 50),
  }));

  const wb: XLSX.WorkBook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Import Template');

  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

/**
 * Default output columns used when no template headers are supplied.
 *
 * These cover the core fields needed for import-matching results.
 */
const DEFAULT_EXPORT_HEADERS: string[] = [
  'item_description',
  'hs_code',
  'quantity',
  'unit',
  'unit_price',
  'amount',
  'currency',
  'origin_country',
  'matched_from',
];

/**
 * Convenience wrapper around `generateImportTemplateXlsx`.
 *
 * Accept an optional `templateHeaders` array — when omitted, a sensible
 * default set of export columns is used.
 *
 * @see generateImportTemplateXlsx
 */
export function generateImportXlsx(
  resolvedRows: ResolvedImportRow[],
  templateHeaders?: string[],
): Buffer {
  return generateImportTemplateXlsx(resolvedRows, templateHeaders ?? DEFAULT_EXPORT_HEADERS);
}

/**
 * Master-file XLSX loader.
 *
 * Reads a master Excel workbook, normalises every column header (trimmed,
 * case-preserving), and returns each data row as a plain object keyed by
 * the normalised header.  Only the first sheet is processed.
 *
 * The 'Transit Country' column is tolerated — if the workbook lacks it,
 * row objects simply won't carry that key.
 *
 * Designed for large workbooks (13k+ rows) — no unnecessary copies or
 * intermediate transforms.
 */
import * as XLSX from 'xlsx';

// ─── Types ───────────────────────────────────────────────────────────────

/** A single row from the master workbook, keyed by normalised header name. */
export type MasterRow = Record<string, unknown>;


// ─── Public API ──────────────────────────────────────────────────────────

/**
 * Extract the normalised header names from the first sheet of the workbook.
 * Returns an empty array when the sheet is empty or absent.
 */
export function getHeaderNames(buffer: Buffer): string[] {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws || !ws['!ref']) return [];

  const rows: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: '',
  });

  if (rows.length === 0) return [];
  const rawHeaders = rows[0] as unknown[];
  return rawHeaders.map((h) => String(h ?? '').trim());
}

/**
 * Parse a master workbook buffer into an array of normalised row objects.
 *
 * - The first row is treated as headers.  Every header is trimmed; blank
 *   headers are silently skipped.
 * - Each subsequent row becomes a `MasterRow` keyed by its column's
 *   normalised header name.  Cells beyond the header length or empty in the
 *   source are stored as `null`.
 * - Returns an empty array when there are fewer than 2 rows (no data).
 */
export function parseMasterWorkbook(buffer: Buffer): MasterRow[] {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws || !ws['!ref']) return [];

  // Array-of-arrays: first element is the header row.
  const rows: unknown[][] = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    defval: null,
    blankrows: false,
  });

  if (rows.length < 2) return [];

  const rawHeaders = rows[0] as unknown[];
  const headers = rawHeaders.map((h) => String(h ?? '').trim());

  const totalCols = headers.length;
  const out: MasterRow[] = [];

  for (let i = 1; i < rows.length; i++) {
    const rawRow = rows[i] as unknown[];
    const row: MasterRow = {};

    for (let j = 0; j < totalCols; j++) {
      const key = headers[j];
      if (!key) continue;               // skip blank / whitespace-only headers
      row[key] = j < rawRow.length ? rawRow[j] : null;
    }

    out.push(row);
  }

  return out;
}

/**
 * Convenience wrapper around `parseMasterWorkbook`.
 *
 * Reads an xlsx buffer and returns all data rows as flat key-value records.
 * Ignored when the sheet contains only a header row or is absent.
 */
export function loadMasterXlsx(buffer: Buffer): Record<string, unknown>[] {
  return parseMasterWorkbook(buffer);
}

/**
 * CSV safety wrapper for injection prevention.
 */
const DANGEROUS_PREFIXES = ['=', '+', '-', '@', '\t=', '\t+', '\t-', '\t@', '\t', '\r', '\n'];

/**
 * Sanitizes a CSV field value to prevent formula injection and handle CSV escaping.
 * Dangerous values get a single-quote prefix AND properly CSV quoted-escaped for delimiters.
 */
export function sanitizeCsvField(value: string | number | null | undefined): string {
  if (value == null) return '';
  let strValue = String(value);
  if (strValue.length === 0) return '';

  // Check for injection prefixes - neutralize with single quote prefix
  const startsWithDangerous = DANGEROUS_PREFIXES.some(prefix => strValue.startsWith(prefix));
  if (startsWithDangerous) {
    strValue = "'" + strValue;
  }

  // CSV escaping for all values, including those with prepended neutralizer
  const escaped = strValue.replace(/"/g, '""');
  if (escaped.includes(',') || escaped.includes('"') || escaped.includes('\n') || escaped.includes('\r')) {
    return '"' + escaped + '"';
  }
  return escaped;
}

/**
 * Sanitize all values in a row object.
 */
export function sanitizeCsvRow(row: Record<string, unknown>): string[] {
  return Object.values(row).map((val) => sanitizeCsvField(val as string));
}

/**
 * Check if a value is potentially dangerous (starts with injection prefix).
 */
export function isPotentiallyDangerous(value: string): boolean {
  return DANGEROUS_PREFIXES.some((prefix) => value.startsWith(prefix));
}

/**
 * Alias for sanitizeCsvField.
 */
export function sanitizeCsvValue(value: string | null | undefined): string {
  return sanitizeCsvField(value);
}

/**
 * Escape a CSV field value (without injection sanitization).
 */
export function escapeCsvField(value: string | null | undefined): string {
  if (value == null) return '';
  const str = String(value);
  if (str.length === 0) return '';
  const escaped = str.replace(/"/g, '""');
  if (escaped.includes(',') || escaped.includes('"') || escaped.includes('\n') || escaped.includes('\r')) {
    return '"' + escaped + '"';
  }
  return escaped;
}

/**
 * Validates whether CSV export is allowed based on checklist results.
 */
export function validateCsvExport(
  _data: unknown,
  checklist: { blocking_errors: Array<{ code: string }> }
): { safe: boolean; reason: string } {
  if (checklist.blocking_errors && checklist.blocking_errors.length > 0) {
    const codes = checklist.blocking_errors.map((e) => e.code).join('; ');
    return {
      safe: false,
      reason: `CSV export blocked: ${checklist.blocking_errors.length} blocking error(s): ${codes}`,
    };
  }
  return { safe: true, reason: 'CSV export allowed' };
}

/**
 * Builds a CSV string from headers and rows.
 */
export function buildCsv(headers: string[], rows: string[][]): string {
  const lines: string[] = [];
  lines.push(headers.map((h) => sanitizeCsvField(h)).join(','));
  for (const row of rows) {
    lines.push(row.map((v) => sanitizeCsvField(v)).join(','));
  }
  return lines.join('\n') + '\n';
}

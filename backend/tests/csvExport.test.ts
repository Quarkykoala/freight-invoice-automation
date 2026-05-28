/**
 * Unit tests for CSV export and safety.
 */

import { describe, it, expect } from 'vitest';
import { sanitizeCsvField, isPotentiallyDangerous } from '../src/services/export/csvSafety';
import { generateCanopusCsv } from '../src/services/export/canopusCsvGenerator';
import { runChecklist } from '../src/services/validation/checklistEngine';
import { createTestShipment, createMissingCriticalShipment } from './testFixtures';

describe('CSV safety', () => {
  it('should pass through normal values unchanged', () => {
    expect(sanitizeCsvField('hello world')).toBe('hello world');
    expect(sanitizeCsvField('12345')).toBe('12345');
    expect(sanitizeCsvField('Widget A, Type B')).toBe('"Widget A, Type B"');
  });

  it('should prevent CSV injection with = prefix', () => {
    expect(sanitizeCsvField('=SUM(A1:A10)')).toBe("'=SUM(A1:A10)");
  });

  it('should prevent CSV injection with + prefix', () => {
    expect(sanitizeCsvField('+CMD("cmd")')).toBe("\"'+CMD(\"\"cmd\"\")\"");
  });

  it('should prevent CSV injection with - prefix', () => {
    expect(sanitizeCsvField('-1+1')).toBe("'-1+1");
  });

  it('should prevent CSV injection with @ prefix', () => {
    expect(sanitizeCsvField('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('should prevent CSV injection with tab prefix', () => {
    expect(sanitizeCsvField('\tmalicious')).toBe("'\tmalicious");
  });

  it('should handle null and undefined', () => {
    expect(sanitizeCsvField(null)).toBe('');
    expect(sanitizeCsvField(undefined)).toBe('');
  });

  it('should escape double quotes', () => {
    expect(sanitizeCsvField('He said "hello"')).toBe('"He said ""hello"""');
  });

  it('should wrap values with newlines in quotes', () => {
    expect(sanitizeCsvField('line1\nline2')).toBe('"line1\nline2"');
  });

  it('should identify dangerous values', () => {
    expect(isPotentiallyDangerous('=FORMULA()')).toBe(true);
    expect(isPotentiallyDangerous('+CMD')).toBe(true);
    expect(isPotentiallyDangerous('normal text')).toBe(false);
  });
});

describe('Canopus CSV generation', () => {
  it('should generate CSV when checklist allows export', () => {
    const data = createTestShipment();
    const checklist = runChecklist(data);

    const result = generateCanopusCsv(data, checklist);

    expect(result.allowed).toBe(true);
    expect(result.csvContent).not.toBeNull();
    expect(result.csvContent).toContain('Invoice Number');
    expect(result.csvContent).toContain('INV-001');
    expect(result.rowCount).toBeGreaterThan(0);
  });

  it('should block CSV generation when blocking errors exist', () => {
    const data = createMissingCriticalShipment();
    const checklist = runChecklist(data);

    const result = generateCanopusCsv(data, checklist);

    expect(result.allowed).toBe(false);
    expect(result.csvContent).toBeNull();
    expect(result.rowCount).toBe(0);
    expect(result.reason).toContain('blocked');
  });

  it('should include line items in CSV output', () => {
    const data = createTestShipment({
      line_items: [
        {
          item_description: 'Widget A',
          HS_code: '8482.10',
          quantity: 500,
          unit: 'pcs',
          unit_price: 10,
          amount: 5000,
          currency: 'USD',
          origin_country: 'CN',
        },
        {
          item_description: 'Widget B',
          HS_code: '8481.80',
          quantity: 500,
          unit: 'pcs',
          unit_price: 10,
          amount: 5000,
          currency: 'USD',
          origin_country: 'CN',
        },
      ],
    });
    const checklist = runChecklist(data);

    const result = generateCanopusCsv(data, checklist);

    expect(result.csvContent).toContain('Item Description');
    expect(result.csvContent).toContain('Widget A');
    expect(result.csvContent).toContain('Widget B');
  });

  it('should sanitize dangerous values in CSV output', () => {
    const data = createTestShipment({
      invoice_number: '=MALICIOUS()',
    } as any);
    const checklist = runChecklist(data);

    const result = generateCanopusCsv(data, checklist);

    expect(result.allowed).toBe(true);
    expect(result.csvContent).toContain("'=MALICIOUS()");
  });

  it('should include header row with Canopus column names', () => {
    const data = createTestShipment();
    const checklist = runChecklist(data);

    const result = generateCanopusCsv(data, checklist);

    const firstLine = result.csvContent!.split('\n')[0];
    expect(firstLine).toContain('Invoice Number');
    expect(firstLine).toContain('BL Number');
    expect(firstLine).toContain('Container Numbers');
  });

  it('should maintain consistent column counts across all rows when fields contain delimiter injections', () => {
    // 1. Create a shipment with delimiter injections in various fields
    const data = createTestShipment({
      invoice_number: '=cmd,evil',
      supplier_name: '=cmd"evil',
      importer_name: 'normal text',
      line_items: [
        {
          item_description: '=cmd,evil,line',
          HS_code: '8409.91',
          quantity: 2,
          unit: 'units',
          unit_price: 2500,
          amount: 5000,
          currency: '=cmd"evil"line',
          origin_country: 'USD'
        }
      ]
    } as any);

    const checklist = runChecklist(data);
    const result = generateCanopusCsv(data, checklist);

    expect(result.allowed).toBe(true);
    expect(result.csvContent).not.toBeNull();

    // Helper parser to split a CSV line respecting quotes
    function parseCsvLine(line: string): string[] {
      const parsed: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"';
            i++; // skip next quote
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ',' && !inQuotes) {
          parsed.push(current);
          current = '';
        } else {
          current += char;
        }
      }
      parsed.push(current);
      return parsed;
    }

    const lines = result.csvContent!.split('\n').filter(line => line.trim().length > 0);
    
    // There should be headers and values
    // Let's parse each line and check column counts
    // The top part is standard mapping (16 columns)
    const headerCols = parseCsvLine(lines[0]);
    expect(headerCols.length).toBe(16);

    const dataRow1 = parseCsvLine(lines[1]);
    expect(dataRow1.length).toBe(16);

    // Let's check that the values were properly sanitized and kept as a single column value
    expect(dataRow1[0]).toBe("'=cmd,evil");
    expect(dataRow1[4]).toBe("'=cmd\"evil"); // Supplier is index 4 in DEFAULT_MAPPING

    // If there are line items, lines[2] is blank spacer mapping, lines[3] is line item headers, lines[4] is line item row
    if (lines.length > 2) {
      const spacerRow = parseCsvLine(lines[2]);
      expect(spacerRow.length).toBe(16); // 16 blank columns

      const lineItemHeader = parseCsvLine(lines[3]);
      expect(lineItemHeader.length).toBe(7); // LINE_ITEM_MAPPING has 7 columns

      const lineItemRow = parseCsvLine(lines[4]);
      expect(lineItemRow.length).toBe(7);
      expect(lineItemRow[1]).toBe("'=cmd,evil,line"); // Item Description is index 1
      expect(lineItemRow[6]).toBe("'=cmd\"evil\"line"); // Origin Country is index 6
    }
  });
});

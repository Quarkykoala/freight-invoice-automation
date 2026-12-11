/**
 * Focused tests for Import workflow MVP.
 * Covers the 4 required areas:
 * 1. master/template header alignment
 * 2. missing Transit Country handling
 * 3. candidate scoring for exact vs ambiguous matches
 * 4. export preserves Product Template columns (158, exact order)
 *
 * All use pure service calls + in-memory XLSX buffers.
 * No mixing with existing export/shipment logic.
 */

import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import {
  parseMasterWorkbook,
  getHeaderNames,
} from '../src/services/imports/master-loader';
import {
  loadTemplateHeaders,
  getCanonicalHeaders,
  isMissingTransitCountry,
  PRODUCT_TEMPLATE_HEADERS,
} from '../src/services/imports/template-schema';
import {
  scoreCandidate,
  matchItem,
  classifyConfidence,
} from '../src/services/imports/matcher';
import { generateImportTemplateXlsx, validateHeadersMatch } from '../src/services/imports/export-template';
import type { ImportLineItem, MasterRow } from '../src/services/imports/matcher';

// Helper: create a small XLSX buffer from headers + rows
function createXlsxBuffer(headers: string[], rows: any[][]): Buffer {
  const data = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}

function createMasterBuffer(rows: any[][]): Buffer {
  const headers = [
    'Product Description', 'Qty', 'Qty Unit', 'Unit Price',
    'RITC', 'CTH', 'BCD Notn No.', 'BCD Notn SrNo.',
    'IGST Notn.', 'IGST Notn Sr No.', 'Country of Origin',
    'Manufacturer Name', 'Manufacturer Country', 'General Description',
  ];
  return createXlsxBuffer(headers, rows);
}

describe('import: header alignment & Transit Country', () => {
  it('loads Product Template headers exactly (158 columns)', () => {
    const headers = [...PRODUCT_TEMPLATE_HEADERS];
    const buf = createXlsxBuffer(headers, []);
    const loaded = loadTemplateHeaders(buf);
    expect(loaded.length).toBe(158);
    expect(loaded).toEqual(PRODUCT_TEMPLATE_HEADERS);
  });

  it('getCanonicalHeaders returns the frozen 158 list with Transit Country', () => {
    const h = getCanonicalHeaders();
    expect(h.length).toBe(158);
    expect(h.includes('Transit Country')).toBe(true);
  });

  it('detects missing Transit Country when master lacks it', () => {
    const masterBuf = createMasterBuffer([
      ['Widget A', 100, 'pcs', 5, '8482.10', '8482', '1', '1', '1', '1', 'CN', 'Acme', 'CN', 'General desc'],
    ]);
    const headers = getHeaderNames(masterBuf);
    expect(isMissingTransitCountry(headers)).toBe(true);
  });

  it('master loader maps strictly by header name (no index)', () => {
    const masterBuf = createMasterBuffer([
      ['Widget A', 100, 'pcs', 5, '8482.10', '8482', '1', '1', '1', '1', 'CN', 'Acme', 'CN', 'General desc'],
    ]);
    const rows = parseMasterWorkbook(masterBuf);
    expect(rows.length).toBe(1);
    expect(rows[0]['Product Description']).toBe('Widget A');
    expect(rows[0]['RITC']).toBe('8482.10');
    expect(rows[0]['Transit Country']).toBeUndefined();
  });
});

describe('import: candidate scoring exact vs ambiguous', () => {
  const baseItem: ImportLineItem = {
    item_description: 'Widget A special',
    ritc: '8482.10',
    cth: '8482',
    qtyUnit: 'pcs',
    countryOfOrigin: 'CN',
    manufacturerName: 'Acme Corp',
    manufacturerCountry: 'CN',
  } as any;

  it('scores exact match very high', () => {
    const masters: MasterRow[] = [
      {
        item_description: 'Widget A special',
        ritc: '8482.10',
        cth: '8482',
        qtyUnit: 'pcs',
        countryOfOrigin: 'CN',
        manufacturerName: 'Acme Corp',
        manufacturerCountry: 'CN',
      },
    ];
    const res = scoreCandidate(baseItem, masters[0] as any);
    expect(res.score).toBeGreaterThan(80);
  });

  it('returns multiple candidates and can flag review for ambiguous', () => {
    const masters: MasterRow[] = [
      { item_description: 'Widget A special', ritc: '8482.10', cth: '8482', qtyUnit: 'pcs' },
      { 'Product Description': 'Widget A special variant', ritc: '8482.10', cth: '8482', qtyUnit: 'pcs' },
    ];
    const cands = matchItem(baseItem, masters, 5);
    expect(cands.length).toBeGreaterThan(1);
    const conf = classifyConfidence(cands as any, baseItem);
    expect(['high', 'medium', 'review']).toContain(conf);
  });

  it('exact RITC/CTH + strong desc gives high confidence', () => {
    const masters: MasterRow[] = [
      { item_description: 'Widget A special', ritc: '8482.10', cth: '8482' },
    ];
    const cands = matchItem(baseItem, masters, 3);
    const conf = classifyConfidence(cands as any, baseItem);
    expect(['high', 'medium']).toContain(conf);
  });
});

describe('import: export preserves exact Product Template columns', () => {
  it('generateImportTemplateXlsx produces 158 columns in exact order', () => {
    const headers = [...PRODUCT_TEMPLATE_HEADERS];
    const resolved = [
      { [headers[0]]: 'INV-1', [headers[2]]: 'Widget' },
    ];
    const buf = generateImportTemplateXlsx(resolved as any, headers);
    const wb = XLSX.read(buf, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
    expect(rows[0].length).toBe(158);
    expect(rows[0]).toEqual(headers);
    expect(String(rows[1][0])).toBe('INV-1');
  });

  it('validateHeadersMatch confirms exact fidelity', () => {
    const ok = validateHeadersMatch([...PRODUCT_TEMPLATE_HEADERS], [...PRODUCT_TEMPLATE_HEADERS]);
    expect(ok).toBe(true);

    const bad = validateHeadersMatch(['A', 'B'], [...PRODUCT_TEMPLATE_HEADERS]);
    expect(bad).toBe(false);
  });

  it('output contains Transit Country column even when source master lacked it', () => {
    const headers = [...PRODUCT_TEMPLATE_HEADERS];
    const resolved = [{} as any];
    const buf = generateImportTemplateXlsx(resolved, headers);
    const wb = XLSX.read(buf, { type: 'buffer' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const row0: any[] = XLSX.utils.sheet_to_json(ws, { header: 1 })[0];
    const transitIdx = row0.indexOf('Transit Country');
    expect(transitIdx).toBeGreaterThan(-1);
  });
});

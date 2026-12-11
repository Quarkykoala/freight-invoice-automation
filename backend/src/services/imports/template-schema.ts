/**
 * Template schema utilities for import file processing.
 * Handles Excel header extraction, normalization, and canonical field mapping.
 * Pure — no filesystem I/O (operates on Buffer arguments).
 */
import * as XLSX from 'xlsx';

// ─── Canonical Product Template Headers ──────────────────────────────────
// The authoritative 158-column header list from the Product Template spec.
// Used as the canonical ordering when no buffer is supplied.

export const PRODUCT_TEMPLATE_HEADERS: readonly string[] = Object.freeze([
  // Shipment Reference & Job Info (1–6)
  'Job Number',
  'Shipment Reference',
  'Document Type',
  'Document Subtype',
  'Job Created Date',
  'Job Status',

  // Invoice Details (7–14)
  'Invoice Number',
  'Invoice Date',
  'Invoice Currency',
  'Invoice Total Value',
  'Invoice Total Amount',
  'Invoice Type',
  'Invoice Status',
  'Invoice Due Date',

  // Supplier / Seller (15–18)
  'Supplier Name',
  'Supplier Code',
  'Supplier Address',
  'Supplier Country',

  // Buyer / Importer (19–23)
  'Buyer Name',
  'Buyer Code',
  'Buyer Address',
  'Buyer Country',
  'Importer Name',

  // Consignee / Notify (24–28)
  'Consignee Name',
  'Consignee Address',
  'Consignee Country',
  'Notify Party',
  'Notify Party Address',

  // Bill of Lading (29–36)
  'BL Number',
  'MBL Number',
  'HBL Number',
  'BL Issue Date',
  'BL Type',
  'BL Status',
  'BL Place of Issue',
  'BL Received For Shipment Date',

  // Container & Seal (37–44)
  'Container Number',
  'Container Size',
  'Container Type',
  'Container Seal Number',
  'Container Tare Weight',
  'Container Max Gross',
  'Container Pickup Date',
  'Container Return Date',

  // Vessel / Voyage (45–51)
  'Vessel Name',
  'Voyage Number',
  'Vessel Nationality',
  'Vessel IMO Number',
  'Carrier Name',
  'Carrier Code',
  'Shipping Line',

  // Ports & Routing (52–60)
  'Port of Loading',
  'Port of Discharge',
  'Place of Delivery',
  'Place of Receipt',
  'Place of Delivery Final',
  'Transit Country',
  'Routing',
  'Mode of Transport',
  'Inland Routing',

  // Schedule (61–68)
  'ETD',
  'ETD Actual',
  'ETA',
  'ETA Actual',
  'Free Days',
  'Last Free Day',
  'Arrival Date at Port',
  'Departure Date from Port',

  // Weight & Volume (69–78)
  'Gross Weight',
  'Gross Weight Unit',
  'Net Weight',
  'Net Weight Unit',
  'Volume',
  'Volume Unit',
  'Chargeable Weight',
  'CBM',
  'Total Gross Weight',
  'Total Net Weight',

  // Package (79–86)
  'Package Count',
  'Package Type',
  'Package Mark',
  'Package Number',
  'Total Packages',
  'Pallet Count',
  'Pallet Type',
  'Packaging Description',

  // Product / Commodity (87–101)
  'Product Description',
  'Commodity Code',
  'Commodity Description',
  'HS Code',
  'HS Code Description',
  'Country of Origin',
  'Country of Origin Code',
  'Country of Destination',
  'Tariff Code',
  'Tariff Description',
  'Duty Rate',
  'Duty Amount',
  'Duty Currency',
  'Tax Code',
  'Tax Rate',

  // Line Item Details (102–121)
  'Item Number',
  'Item Description',
  'Item Quantity',
  'Item Quantity Unit',
  'Item Unit Price',
  'Item Unit Price Currency',
  'Item Amount',
  'Item Amount Currency',
  'Item Gross Weight',
  'Item Net Weight',
  'Item Volume',
  'Item Package Count',
  'Item Package Type',
  'Item Origin Country',
  'Item HS Code',
  'Item Commodity Code',
  'Item Tariff Code',
  'Item Duty Rate',
  'Item Duty Amount',
  'Item Tax Rate',

  // Customs & Compliance (122–130)
  'Customs Broker',
  'Customs Reference',
  'Customs Entry Number',
  'Customs Entry Date',
  'Customs Status',
  'License Number',
  'License Type',
  'Permit Number',
  'Permit Expiry Date',

  // Incoterms & Charges (131–140)
  'Incoterm',
  'Incoterm Place',
  'Freight Charges',
  'Freight Currency',
  'Insurance Amount',
  'Insurance Currency',
  'Other Charges',
  'Other Charges Currency',
  'Total Charges',
  'Total Charges Currency',

  // Dates & Tracking (141–150)
  'Pickup Date',
  'Pickup Time',
  'Delivery Date',
  'Delivery Time',
  'Expected Delivery Date',
  'Actual Delivery Date',
  'Gate In Date',
  'Gate Out Date',
  'Loaded On Board Date',
  'On Hold Reason',

  // Meta / Audit (151–158)
  'Created By',
  'Created Date',
  'Last Modified By',
  'Last Modified Date',
  'Approved By',
  'Approved Date',
  'Version',
  'Notes',
]);

export const CANONICAL_COLUMN_COUNT = PRODUCT_TEMPLATE_HEADERS.length; // 158

// ─── MVP Fields for Import Readiness ─────────────────────────────────────
// Minimum viable fields the import checklist evaluates.

export const IMPORT_MVP_FIELDS: readonly string[] = Object.freeze([
  'Job Number',
  'Shipment Reference',
  'Invoice Number',
  'Invoice Date',
  'Invoice Currency',
  'Invoice Total Value',
  'Supplier Name',
  'Importer Name',
  'Consignee Name',
  'Notify Party',
  'BL Number',
  'MBL Number',
  'HBL Number',
  'Container Number',
  'Container Seal Number',
  'Vessel Name',
  'Voyage Number',
  'Port of Loading',
  'Port of Discharge',
  'Place of Delivery',
  'ETD',
  'ETA',
  'Free Days',
  'Last Free Day',
  'Gross Weight',
  'Net Weight',
  'Package Count',
  'Package Type',
  'HS Code',
  'Country of Origin',
  'Country of Origin Code',
  'Incoterm',
  'Transit Country',
]);

// ─── Header Normalisation ─────────────────────────────────────────────────

/**
 * Normalise a header string for case-insensitive lookup.
 * Trims whitespace, collapses internal whitespace, lowercases.
 */
export function normalizeHeader(h: string): string {
  return h.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Build a map from normalised header name to original (as-written) header name.
 */
export function buildHeaderMap(headers: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const h of headers) {
    const key = normalizeHeader(h);
    // First occurrence wins so we get a deterministic mapping
    if (!map.has(key)) {
      map.set(key, h);
    }
  }
  return map;
}

/**
 * Check whether any header matches 'transit country' (case-insensitive).
 */
export function isMissingTransitCountry(headers: string[]): boolean {
  const norm = normalizeHeader('Transit Country');
  return headers.every(h => normalizeHeader(h) !== norm);
}

// ─── Template Loading ────────────────────────────────────────────────────

/**
 * Read the first row of Sheet1 from an XLSX buffer and return the
 * headers in the order they appear in the spreadsheet.
 *
 * Returns an empty array if the sheet is empty or cannot be read.
 */
export function loadTemplateHeaders(buffer: Buffer): string[] {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];

  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];

  // Read as array-of-arrays, headerless
  const rows: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  if (rows.length === 0) return [];

  const firstRow = rows[0];
  if (!Array.isArray(firstRow)) return [];

  return firstRow.map(cell => {
    if (cell == null) return '';
    return String(cell);
  });
}

// ─── Canonical Headers ───────────────────────────────────────────────────

let _cachedCanonical: string[] | null = null;

/**
 * Return the canonical product template headers.
 * These are always the hardcoded PRODUCT_TEMPLATE_HEADERS.
 *
 * (Future: could also extract from a provided template buffer,
 *  but the 158-column set is the stable reference.)
 */
export function getCanonicalHeaders(): string[] {
  if (!_cachedCanonical) {
    _cachedCanonical = [...PRODUCT_TEMPLATE_HEADERS];
  }
  return _cachedCanonical;
}

// ─── Field Extraction ────────────────────────────────────────────────────

/**
 * Extract a field value from a row object by matching the canonical
 * header name against the row's keys (case-insensitive).
 *
 * Returns the raw value or null if the header is not found in the row.
 */
export function getField(
  row: Record<string, unknown>,
  headerName: string,
): unknown {
  const needle = normalizeHeader(headerName);
  for (const key of Object.keys(row)) {
    if (normalizeHeader(key) === needle) {
      const val = row[key];
      return val === undefined ? null : val;
    }
  }
  return null;
}

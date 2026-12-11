/**
 * Type definitions for the import checklist / master-matching pipeline.
 *
 * These types are isolated from existing shipment types — they describe the
 * flow of reading a user's import source file (currently inside an xlsx
 * workbook), matching each row against a master / reference database, and
 * producing a resolved row suitable for downstream export (e.g. Canopus CSV).
 *
 * All header-based lookups are case-insensitive, whitespace-trimmed
 * normalized names.
 */

// ─── Raw Source Row ───────────────────────────────────────────────────────

/**
 * A single row from the user's import source file (xlsx tab).
 *
 * Mandatory fields MUST be present (or errored during parse).
 * Optional fields MAY be absent (null / undefined).
 */
export interface ImportLineItem {
  /** Invoice / document reference number. */
  invoiceNo: string;
  /** Line-item sequence number within the invoice. */
  itemNo: number;
  /** Free-text product / goods description. */
  productDescription: string;
  /** Declared quantity. */
  qty: number;
  /** Unit of measure for the quantity (e.g. "PCS", "KGS", "LTR"). */
  qtyUnit: string;
  /** Unit price in the invoice currency. */
  unitPrice: number;

  // ── Optional source fields ──────────────────────────────────────────────
  /** Manufacturer or supplier part number. */
  partNo?: string | null;
  /** Item type classification (e.g. "raw", "finished", "consumable"). */
  itemType?: string | null;
  /** Revenue / ITC (Indian Trade Classification) code. */
  ritc?: string | null;
  /** Customs Tariff Heading (4 / 6 / 8 digit). */
  cth?: string | null;
  /** Harmonized System code at the tariff-line level. */
  hsCode?: string | null;
  /** Line amount (qty × unitPrice, may be provided directly). */
  amount?: number | null;
  /** Invoice currency code (ISO 4217). */
  currency?: string | null;
  /** Exchange rate against the base / declaration currency. */
  exchangeRate?: number | null;
  /** Country of origin (ISO 3166-1 alpha-2 / -3 or full name). */
  countryOfOrigin?: string | null;
  /** Gross weight for the line item. */
  grossWeight?: number | null;
  /** Net weight for the line item. */
  netWeight?: number | null;
  /** Supplier / vendor name. */
  supplier?: string | null;
  /** Manufacturer name. */
  manufacturer?: string | null;
  /** Any additional header-value pairs that were found in the source row. */
  extraFields?: Record<string, string | number | null>;
}

// ─── Master / Reference Row ───────────────────────────────────────────────

/**
 * A single row from the master / reference database (or lookup table).
 *
 * Keys are the **normalized** header names (lowercased, trimmed).
 * Because master sources vary in schema, every field value is nullable.
 */
export interface MasterRow {
  /** Normalized header → cell value map. */
  [headerName: string]: string | number | null;
}

// ─── Scoring Helpers ──────────────────────────────────────────────────────

/**
 * Describes how a single field participates in the matching score.
 */
export interface ScoringField {
  /** Normalized header name in the master / source. */
  name: string;
  /** Weight (0–1) reflecting this field's importance to the match. */
  weight: number;
  /**
   * Similarity function identifier.
   * - `"exact"`: case-insensitive string equality.
   * - `"fuzzy"`: edit-distance or token-overlap comparison.
   * - `"numeric"`: tolerance-based numeric proximity.
   * - `"substring"`: one value contains the other.
   */
  matcher: 'exact' | 'fuzzy' | 'numeric' | 'substring';
  /**
   * Tolerance for numeric comparisons (fraction of the smaller value).
   * Only meaningful when `matcher === "numeric"`.
   */
  tolerance?: number;
}

/**
 * Full scoring configuration for a matching pass.
 */
export interface ScoringConfig {
  /** Ordered list of fields to compare, each with its weight and matcher. */
  fields: ScoringField[];
  /** Optional penalty for missing fields on either side. */
  missingFieldPenalty?: number;
  /** Score threshold (0–1) below which candidates are discarded. */
  minimumScore?: number;
}

// ─── Matching Result Types ────────────────────────────────────────────────

/**
 * A single candidate matched against a source row.
 */
export interface MatchCandidate {
  /** The matched master / reference row. */
  masterRow: MasterRow;
  /** Aggregate match score (0 = no match, 1 = perfect match). */
  score: number;
  /**
   * Confidence label derived from the score and match conditions.
   * - `high`   — unambiguous, high-score match (score ≥ 0.85).
   * - `medium` — plausible but not definitive (0.70 ≤ score < 0.85).
   * - `review` — low score or conflicting indicators (score < 0.70).
   */
  confidence: 'high' | 'medium' | 'review';
  /** Human-readable explanations for why this score / confidence was assigned. */
  reasons: string[];
}

/**
 * Result of matching one source row against the master database.
 */
export interface ImportMatchResult {
  /** The original source row that was matched. */
  item: ImportLineItem;
  /** All candidates that passed the minimum-score threshold, sorted descending. */
  candidates: MatchCandidate[];
  /** The top candidate (if any) — alias for `candidates[0]`. */
  best?: MatchCandidate;
}

// ─── Resolved Output Row ──────────────────────────────────────────────────

/**
 * A finalized row ready for downstream export.
 *
 * Keys correspond to entries in `PRODUCT_TEMPLATE_HEADERS`.
 * Fields that could not be resolved are left as `null`.
 */
export interface ResolvedImportRow {
  /** Normalized header name → final cell value. */
  [fieldName: string]: string | number | null;
}

// ─── Product Template Constants ───────────────────────────────────────────

/**
 * Canonical 158-column header list from the Product Template workbook.
 *
 * Every resolved row (`ResolvedImportRow`) uses these as the authoritative
 * column ordering.  The array is frozen at compile time so consumers can
 * rely on its length and content.
 */
export const PRODUCT_TEMPLATE_HEADERS = [
  // ── Core Identity (8) ─────────────────────────────────────────────────
  "Invoice No",
  "Item No",
  "Product Description",
  "Part No",
  "Item Type",
  "RITC",
  "CTH",
  "HS Code",

  // ── Quantity & Pricing (8) ────────────────────────────────────────────
  "Qty",
  "Qty Unit",
  "Unit Price",
  "Amount",
  "Currency",
  "Exchange Rate",
  "Total Value",
  "Assessable Value",

  // ── Origin & Trade (8) ────────────────────────────────────────────────
  "Country of Origin",
  "Preference",
  "Incoterm",
  "Port of Loading",
  "Port of Discharge",
  "Place of Delivery",
  "Country of Consignment",
  "Country of Destination",

  // ── Parties (16) ──────────────────────────────────────────────────────
  "Supplier",
  "Supplier Address",
  "Supplier Country",
  "Manufacturer",
  "Manufacturer Address",
  "Buyer",
  "Buyer Address",
  "Importer",
  "Importer Address",
  "Consignee",
  "Consignee Address",
  "Notify Party",
  "Notify Party Address",
  "Third Country Name",
  "Third Country Invoice No",
  "Third Country Invoice Date",

  // ── Shipping (20) ─────────────────────────────────────────────────────
  "Vessel Name",
  "Voyage No",
  "BL Number",
  "MBL Number",
  "HBL Number",
  "Container No",
  "Container Size",
  "Container Type",
  "Seal No",
  "Gross Weight",
  "Gross Weight Unit",
  "Net Weight",
  "Net Weight Unit",
  "Package Count",
  "Package Type",
  "Package Unit",
  "Measurement",
  "Measurement Unit",
  "Transit Country",
  "Transit Country 2",

  // ── Dates (12) ────────────────────────────────────────────────────────
  "Invoice Date",
  "BL Date",
  "ETA",
  "ETD",
  "ATD",
  "ATA",
  "Free Days",
  "Last Free Day",
  "Arrival Date",
  "Invoice Received Date",
  "Payment Due Date",
  "Payment Date",

  // ── Duty & Tax (22) ───────────────────────────────────────────────────
  "Duty Rate",
  "Duty Amount",
  "Tax Rate",
  "Tax Amount",
  "Additional Duty",
  "CVD",
  "SWS",
  "IGST",
  "Total Duty & Tax",
  "AIDC",
  "ADC",
  "Tariff Rate",
  "Tariff Rate Type",
  "Addl Duty Rate",
  "Addl Duty Amount",
  "Anti-Dumping Duty",
  "Safeguard Duty",
  "Social Welfare Surcharge",
  "Agriculture Infrastructure Cess",
  "IGST Rate",
  "IGST Amount",
  "Total Tax",

  // ── Regulatory (16) ───────────────────────────────────────────────────
  "License No",
  "License Date",
  "Permit No",
  "Permit Date",
  "Certificate No",
  "Certificate Date",
  "Import Permit No",
  "Import Permit Date",
  "Customs Reference",
  "Customs Reference Date",
  "Regulatory Code",
  "Regulatory Description",
  "Notification No",
  "Notification Date",
  "Exemption Type",
  "Exemption Ref",

  // ── Transport & Logistics (20) ─────────────────────────────────────────
  "Mode of Transport",
  "Transport ID",
  "Transport Nationality",
  "Carrier Code",
  "Carrier Name",
  "Freight Charges",
  "Insurance Charges",
  "Other Charges",
  "Deduction Charges",
  "Total Charges",
  "Payment Terms",
  "LC Number",
  "LC Date",
  "LC Bank",
  "FOB Value",
  "CIF Value",
  "Landing Charges",
  "Transport Charges",
  "Project Name",
  "Project Code",

  // ── Warehouse (7) ─────────────────────────────────────────────────────
  "Warehouse Code",
  "Warehouse Name",
  "Bond No",
  "Bond Date",
  "Bond Type",
  "Bond Amount",
  "Ex-Bond Date",

  // ── Compliance (8) ────────────────────────────────────────────────────
  "Risk Flag",
  "Review Required",
  "Compliance Status",
  "Hold Status",
  "Hold Reason",
  "Inspection Required",
  "Inspection Date",
  "Inspection Result",

  // ── PO & Bank (9) ─────────────────────────────────────────────────────
  "PO Number",
  "PO Date",
  "Department",
  "Cost Center",
  "Bank Name",
  "Bank Branch",
  "SWIFT Code",
  "GST No",
  "PAN No",

  // ── Audit & System (4) ────────────────────────────────────────────────
  "Created By",
  "Created Date",
  "Modified By",
  "Modified Date",
] as const;

/**
 * Type describing the precise union of the 158 canonical header names.
 */
export type ProductTemplateHeader = (typeof PRODUCT_TEMPLATE_HEADERS)[number];

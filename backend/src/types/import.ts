/**
 * Types for the import-matching subsystem.
 * Intentionally separate from the export/LineItem types to avoid coupling.
 */

/** An item to match — supplied as JSON or from a small xlsx of current items. */
export interface ImportLineItem {
  item_description?: string | null;
  hs_code?: string | null;
  quantity?: number | null;
  unit?: string | null;
  unit_price?: number | null;
  amount?: number | null;
  currency?: string | null;
  origin_country?: string | null;
}

/** One candidate match from the master xlsx. */
export interface ImportMatchCandidate {
  /** Which data source the candidate comes from. */
  source: 'master';
  /** 0-based row index in the master xlsx. */
  row: number;
  /** Deterministic similarity score 0-1 (1 = perfect). */
  score: number;
  /** All resolved fields from the master row. */
  fields: Record<string, unknown>;
}

/** Result for one input item. */
export interface ImportMatchResult {
  /** Index into the original currentItems array. */
  index: number;
  /** The original input item. */
  input: ImportLineItem;
  /** Top-N candidates from the master, sorted by score descending. */
  candidates: ImportMatchCandidate[];
  /** The best candidate, if any score > 0. */
  best: ImportMatchCandidate | null;
}

/** A fully resolved row ready for xlsx export. */
export interface ResolvedImportRow {
  item_description: string;
  hs_code: string;
  quantity: number;
  unit: string;
  unit_price: number;
  amount: number;
  currency: string;
  origin_country: string;
  /** The master row label the item was resolved from, if any. */
  matched_from?: string;
  /** Allow extra fields on the resolved row. */
  [key: string]: unknown;
}

// ─── Master / Reference File Loading ────────────────────────────────────
export { loadMasterXlsx, getHeaderNames, parseMasterWorkbook } from './master-loader';

// ─── Matching Engine ────────────────────────────────────────────────────
export {
  matchItemsBatch,
  buildFreqMap,
  scoreCandidate,
  matchItem,
  classifyConfidence,
} from './matcher';
export type {
  ImportLineItem,
  MasterRow,
  MatchCandidate,
  ConfidenceLevel,
  BatchMatchResult,
} from './matcher';

// ─── XLSX Export ────────────────────────────────────────────────────────
export {
  generateImportXlsx,
  generateImportTemplateXlsx,
  validateHeadersMatch,
} from './export-template';
export type { ResolvedImportRow } from './export-template';

// ─── Template Schema & Header Utilities ─────────────────────────────────
export {
  PRODUCT_TEMPLATE_HEADERS,
  CANONICAL_COLUMN_COUNT,
  IMPORT_MVP_FIELDS,
  normalizeHeader,
  buildHeaderMap,
  isMissingTransitCountry,
  loadTemplateHeaders,
  getCanonicalHeaders,
  getField,
} from './template-schema';

// ─── Canonical Types (non-conflicting) ──────────────────────────────────
export type { ImportMatchResult, ScoringField, ScoringConfig, ProductTemplateHeader } from '../../types/imports';

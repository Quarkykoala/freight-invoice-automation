/**
 * Import-item matcher.
 *
 * Pure functions that score a current import line item against historical master
 * rows using deterministic, multi-field similarity. No external deps beyond what
 * Node provides.
 *
 * Scoring is 0–100 with per-category caps; higher is better.
 */

// ─── Types ────────────────────────────────────────────────────────────────

export interface ImportLineItem {
  ritc?: string | null;
  cth?: string | null;
  item_description?: string | null;
  qtyUnit?: string | null;
  quantity?: number | null;
  unit?: string | null;
  partNo?: string | null;
  model?: string | null;
  countryOfOrigin?: string | null;
  manufacturerName?: string | null;
  manufacturerCountry?: string | null;
  HS_code?: string | null;
  tariff?: string | null;
}

export interface MasterRow extends ImportLineItem {}

export interface MatchCandidate {
  master: MasterRow;
  score: number;
  reasons: string[];
}

export type ConfidenceLevel = 'high' | 'medium' | 'review';

// ─── Constants ──────────────────────────────────────────────────────────

/** Weight categories — sum 100. */
const WEIGHT = {
  DESCRIPTION: 35,
  RITC: 25,
  CTH: 10,
  QTY_UNIT: 5,
  PART_MODEL: 10,
  MANUFACTURER: 10,
  FREQ_BONUS: 5,
} as const;

const HIGH_THRESHOLD = 75;
const CONFIDENCE_GAP = 15;

const STOP_WORDS: Record<string, true> = {
  the: true, a: true, an: true, and: true, or: true, of: true,
  to: true, in: true, for: true, on: true, with: true, at: true,
  by: true, is: true, it: true, as: true, per: true, each: true,
  no: true, not: true, but: true,
};

// ─── Tokenization ────────────────────────────────────────────────────────

function normalizeDesc(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Jaccard similarity between two token sets. */
function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const t of a) {
    if (b.has(t)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

// ─── Sub-scorers ────────────────────────────────────────────────────────
function scoreDescription(
  current: string | null | undefined,
  master: string | null | undefined,
): number {
  const cTokens = normalizeDesc(current).split(/\s+/).filter(t => t.length >= 2 && !STOP_WORDS[t]);
  const mTokens = normalizeDesc(master).split(/\s+/).filter(t => t.length >= 2 && !STOP_WORDS[t]);

  if (cTokens.length === 0 || mTokens.length === 0) return 0;

  const cSet = new Set(cTokens);
  const mSet = new Set(mTokens);

  // Base: Jaccard on full sets
  const jaccard = jaccardSimilarity(cSet, mSet);

  // Bigram overlap for short texts and partial matches
  const cBigrams = new Set<string>();
  const mBigrams = new Set<string>();
  const normC = normalizeDesc(current);
  const normM = normalizeDesc(master);

  for (let i = 0; i < normC.length - 1; i++) {
    cBigrams.add(normC.slice(i, i + 2));
  }
  for (let i = 0; i < normM.length - 1; i++) {
    mBigrams.add(normM.slice(i, i + 2));
  }

  const bigramJaccard =
    cBigrams.size > 0 && mBigrams.size > 0
      ? jaccardSimilarity(cBigrams, mBigrams)
      : 0;

  // Weighted blend: Jaccard 70%, bigrams 30%
  const combined = jaccard * 0.7 + bigramJaccard * 0.3;

  // Boost if one description contains the other as substring (after normalization)
  if (normC.length > 0 && normM.length > 0) {
    if (normC.includes(normM) || normM.includes(normC)) {
      return Math.min(1, combined + 0.2);
    }
  }

  return Math.min(1, combined);
}

/**
 * RITC match score (0.0–1.0).
 *
 * Exact match → 1.0, prefix match (current starts with master or vice versa) → 0.6,
 * no match → 0.0.
 */
function scoreRITC(
  current: string | null | undefined,
  master: string | null | undefined,
): number {
  const c = current?.trim() ?? '';
  const m = master?.trim() ?? '';
  if (!c || !m) return 0;
  if (c === m) return 1.0;
  if (c.startsWith(m) || m.startsWith(c)) return 0.6;
  return 0;
}

/**
 * CTH match score (0.0–1.0).
 *
 * Four-digit / chapter-level match. Exact → 1.0, otherwise 0.0.
 */
function scoreCTH(
  current: string | null | undefined,
  master: string | null | undefined,
): number {
  const c = extractCTH(current);
  const m = extractCTH(master);
  return c && m && c === m ? 1.0 : 0;
}

/** Extract a 4-digit CTH from a CTH or HS_code string. */
function extractCTH(val: string | null | undefined): string | null {
  const s = val?.trim() ?? '';
  // Already a bare 4-digit code or 2-digit chapter
  if (/^\d{4}$/.test(s)) return s;
  if (/^\d{2}$/.test(s)) return s;
  // Extract first 4 or 2 digits from a longer HS code
  const digits = s.replace(/\D/g, '');
  if (digits.length >= 4) return digits.slice(0, 4);
  if (digits.length >= 2) return digits.slice(0, 2);
  return null;
}

/**
 * Quantity/unit match (0.0–1.0).
 *
 * Both quantity and unit match → 1.0. Only unit matches → 0.5. Neither → 0.0.
 * Falls back to qtyUnit string when present as an alternative.
 */
function scoreQtyUnit(
  current: ImportLineItem,
  master: MasterRow,
): number {
  // Try structured fields first
  const cUnit = current.unit?.trim().toLowerCase() ?? '';
  const mUnit = master.unit?.trim().toLowerCase() ?? '';
  const cQty = current.quantity;
  const mQty = master.quantity;

  if (cUnit && mUnit && cUnit === mUnit) {
    if (cQty != null && mQty != null && Math.abs(cQty - mQty) < 0.01) {
      return 1.0;
    }
    return 0.5;
  }

  // Fallback: compare qtyUnit string directly
  const cQU = current.qtyUnit?.trim().toLowerCase() ?? '';
  const mQU = master.qtyUnit?.trim().toLowerCase() ?? '';
  if (cQU && mQU && cQU === mQU) return 0.8;
  if (cQU && mQU && (cQU.includes(mQU) || mQU.includes(cQU))) return 0.4;

  return 0;
}

/**
 * Part number / model match (0.0–1.0).
 *
 * Exact match on either → 1.0. Substring match on either → 0.6.
 */
function scorePartModel(
  cPart: string | null | undefined,
  cModel: string | null | undefined,
  mPart: string | null | undefined,
  mModel: string | null | undefined,
): number {
  const cp = cPart?.trim().toLowerCase() ?? '';
  const mp = mPart?.trim().toLowerCase() ?? '';
  const cm = cModel?.trim().toLowerCase() ?? '';
  const mm = mModel?.trim().toLowerCase() ?? '';

  // Exact match on either field
  if ((cp && mp && cp === mp) || (cm && mm && cm === mm)) return 1.0;

  // Substring match
  if (
    (cp && mp && (cp.includes(mp) || mp.includes(cp))) ||
    (cm && mm && (cm.includes(mm) || mm.includes(cm)))
  ) {
    return 0.6;
  }

  return 0;
}

/**
 * Manufacturer / origin match (0.0–1.0).
 *
 * Matching countryOfOrigin, manufacturerName, or manufacturerCountry each
 * contribute. Returns weighted fraction.
 */
function scoreManufacturer(
  current: ImportLineItem,
  master: MasterRow,
): number {
  let matches = 0;
  let checks = 0;

  const check = (a: string | null | undefined, b: string | null | undefined): void => {
    const ca = a?.trim().toLowerCase() ?? '';
    const cb = b?.trim().toLowerCase() ?? '';
    checks++;
    if (ca && cb && ca === cb) matches++;
  };

  check(current.countryOfOrigin, master.countryOfOrigin);
  check(current.manufacturerName, master.manufacturerName);
  check(current.manufacturerCountry, master.manufacturerCountry);

  return checks === 0 ? 0 : matches / checks;
}

// ─── Freq map helpers ───────────────────────────────────────────────────

/**
 * Build a key (ritc + cth + short-desc) for frequency tracking.
 */
function buildFreqKey(item: ImportLineItem): string {
  const ritc = (item.ritc ?? '').trim();
  const cth = extractCTH(item.cth ?? item.HS_code ?? '') ?? '';
  const desc = normalizeDesc(item.item_description).slice(0, 40);
  return `${ritc}||${cth}||${desc}`;
}

/**
 * Pre-compute how often each (ritc+cth+short-desc) combination appears in the
 * master set. Pass this to `scoreCandidate` for the rarity bonus.
 */
export function buildFreqMap(masters: MasterRow[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const m of masters) {
    const key = buildFreqKey(m);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return map;
}

// ─── Main scoring ────────────────────────────────────────────────────────

/**
 * Score how well `current` matches a single `master` row.
 *
 * Returns a 0–100 score plus human-readable reason strings.
 *
 * @param current  The import line item being matched.
 * @param master   A candidate master-database row.
 * @param freqMap  Optional pre-computed frequency map for rarity bonus.
 */
export function scoreCandidate(
  current: ImportLineItem,
  master: MasterRow,
  freqMap?: Map<string, number>,
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let total = 0;

  // 1. Description match (0–35 pts)
  const descScore = scoreDescription(current.item_description, master.item_description);
  if (descScore >= 0.8) {
    reasons.push('strong description match');
  } else if (descScore >= 0.4) {
    reasons.push('moderate description match');
  } else if (descScore > 0) {
    reasons.push('weak description match');
  }
  total += Math.round(descScore * WEIGHT.DESCRIPTION);

  // 2. RITC match (0–25 pts)
  const ritcScore = scoreRITC(current.ritc, master.ritc);
  if (ritcScore >= 1.0) {
    reasons.push('exact RITC match');
  } else if (ritcScore >= 0.6) {
    reasons.push('prefix RITC match');
  }
  total += Math.round(ritcScore * WEIGHT.RITC);

  // 3. CTH match (0–10 pts)
  const cthScore = scoreCTH(current.cth, master.cth);
  if (cthScore >= 1.0) {
    reasons.push('same CTH');
  }
  total += Math.round(cthScore * WEIGHT.CTH);

  // 4. qtyUnit match (0–5 pts)
  const qtyScore = scoreQtyUnit(current, master);
  if (qtyScore >= 1.0) {
    reasons.push('same quantity and unit');
  } else if (qtyScore >= 0.5) {
    reasons.push('same unit');
  }
  total += Math.round(qtyScore * WEIGHT.QTY_UNIT);

  // 5. partNo / model match (0–10 pts)
  const pmScore = scorePartModel(current.partNo, current.model, master.partNo, master.model);
  if (pmScore >= 1.0) {
    reasons.push('same part/model');
  } else if (pmScore >= 0.6) {
    reasons.push('similar part/model');
  }
  total += Math.round(pmScore * WEIGHT.PART_MODEL);

  // 6. Manufacturer / country fields (0–10 pts)
  const mfgScore = scoreManufacturer(current, master);
  if (mfgScore >= 0.67) {
    reasons.push('same manufacturer details');
  } else if (mfgScore >= 0.33) {
    reasons.push('partially matching manufacturer');
  }
  total += Math.round(mfgScore * WEIGHT.MANUFACTURER);

  // 7. Freq bonus (0–5 pts) — rarer combinations get a higher bonus
  if (freqMap) {
    const key = buildFreqKey(current);
    const count = freqMap.get(key) ?? 0;
    if (count === 1) {
      const bonus = Math.round(1.0 * WEIGHT.FREQ_BONUS);
      total += bonus;
      reasons.push('rare combination');
    } else if (count === 2) {
      const bonus = Math.round(0.6 * WEIGHT.FREQ_BONUS);
      total += bonus;
      reasons.push('uncommon combination');
    } else if (count >= 5) {
      reasons.push(`frequent combination (${count} historical rows)`);
    }
  }

  const score = Math.min(100, Math.max(0, total));
  return { score, reasons };
}

// ─── Batch matching ──────────────────────────────────────────────────────

/**
 * Score `current` against all `masters` and return the top-K candidates
 * sorted descending by score.
 */
export function matchItem(
  current: ImportLineItem,
  masters: MasterRow[],
  topK = 5,
  freqMap?: Map<string, number>,
): MatchCandidate[] {
  const scored = masters.map(master => ({
    master,
    ...scoreCandidate(current, master, freqMap),
  }));

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, topK);
}

// ─── Confidence classification ──────────────────────────────────────────

/**
 * Classify match confidence for a single item given its top candidates.
 *
 * Rules (applied in order):
 *   review — weak description (< 40) OR conflicting RITC in top-2
 *            OR multiple candidates above threshold (ambiguous)
 *   high   — top score > 75 AND gap to second > 15 AND strong tariff/desc match
 *   medium — everything else
 */
export function classifyConfidence(
  candidates: MatchCandidate[],
  current: ImportLineItem,
): ConfidenceLevel {
  if (candidates.length === 0) return 'review';

  const [first, second] = candidates;

  // --- review triggers ---

  // Weak description
  const descScore = scoreDescription(current.item_description, first.master.item_description);
  if (descScore < 0.40) {
    return 'review';
  }

  // Conflicting RITC in top-2
  if (second && second.score >= 40) {
    const cRitc = current.ritc?.trim().toLowerCase() ?? '';
    const fRitc = first.master.ritc?.trim().toLowerCase() ?? '';
    const sRitc = second.master.ritc?.trim().toLowerCase() ?? '';
    if (cRitc && sRitc && fRitc !== sRitc) {
      // If both top candidates have different RITC but current RITC matches
      // neither cleanly, flag review
      if (cRitc !== fRitc && cRitc !== sRitc) {
        return 'review';
      }
    }
  }

  // Ambiguous: multiple high-scoring candidates (score close to top)
  const highThreshold = Math.max(HIGH_THRESHOLD, first.score * 0.85);
  const highCount = candidates.filter(c => c.score >= highThreshold).length;
  if (highCount >= 2) {
    return 'review';
  }

  // --- high trigger ---
  const gapToSecond = second ? first.score - second.score : Infinity;

  const hasStrongTariff = scoreRITC(current.ritc, first.master.ritc) >= 0.6
    || scoreCTH(current.cth ?? current.HS_code, first.master.cth ?? first.master.HS_code) >= 1.0;

  const hasStrongDesc = descScore >= 0.80;

  if (first.score > HIGH_THRESHOLD && gapToSecond > CONFIDENCE_GAP && (hasStrongTariff || hasStrongDesc)) {
    return 'high';
  }

  // --- medium (default) ---
  return 'medium';
}

// ─── Batch API ──────────────────────────────────────────────────────────

export interface BatchMatchResult {
  item: ImportLineItem;
  candidates: MatchCandidate[];
  confidence: ConfidenceLevel;
  reasons: string[];
}

/**
 * Match all `items` against `masters` in one call.
 *
 * Pre-computes the frequency map once for the rarity bonus.
 */
export function matchItemsBatch(
  items: ImportLineItem[],
  masters: MasterRow[],
  topK = 5,
): BatchMatchResult[] {
  const freqMap = buildFreqMap(masters);

  return items.map(item => {
    const candidates = matchItem(item, masters, topK, freqMap);
    const confidence = classifyConfidence(candidates, item);
    // Aggregate unique reasons from the top candidate
    const reasons = candidates.length > 0 ? candidates[0].reasons : [];
    return { item, candidates, confidence, reasons };
  });
}

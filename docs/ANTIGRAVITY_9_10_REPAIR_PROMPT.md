# Antigravity 9/10 Repair Prompt

Copy/paste this whole prompt into Antigravity.

---

## Prompt

You are operating inside:

```text
C:\Users\lenovo\projects\import_checklist
```

Your job is to repair the Freight & Customs Invoice Automation app from the current audited state of approximately 6/10 to at least 9/10. The previous Antigravity pass made major progress, but the latest re-audit proved that the app is still not acceptance-ready. Do not declare success until the real browser workflow and all verification gates pass.

Read these files first:

```text
PROJECT_LOG.md
docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md
README.md
C:\Users\lenovo\Documents\Codex\2026-05-27\you-are-my-principal-full-stack\PI_DEV_FREIGHT_INVOICE_AUTOMATION_INSTRUCTIONS.md
```

If the external requirements file path is unavailable, continue from `PROJECT_LOG.md`, `docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md`, and this prompt.

You must update `PROJECT_LOG.md` at the start and end of every major phase. You must not make a git commit unless the user explicitly approves. You may edit application files, tests, docs, local examples, and package manifests.

## Current Verified State

These gates currently pass:

```powershell
npm run build
npm run test
npm run smoke:e2e
```

But the app is still broken in real local use:

1. `npm run dev` starts the frontend on `5173`, backend on `3000`, and nothing on `3001`.
2. The frontend defaults to `http://localhost:3001/api`.
3. Upload/extraction loses `shipmentRecordId`; Review fetches `/api/shipment-records/{documentId}` and gets `404`.
4. Checklist fallback accepts a document ID, but stores that document ID as `shipment_record_id`, corrupting checklist/export linkage.
5. Binary uploads do not persist file content/path, so real OCR cannot work for PDF/image/Excel uploads.
6. Invalid JSON retry is not triggered when `parseExtractionOutput()` returns an error.
7. Settings still stores `GLM_API_KEY` in browser `localStorage`.
8. CSV injection mitigation prefixes dangerous values but fails to CSV-escape dangerous values containing commas, quotes, CR, or LF.
9. Tests pass because they bypass the real React browser flow.

## Non-Negotiable Goal

Make the project acceptance-ready for local mock mode and structurally ready for production Supabase/real-AI mode.

Target score: at least 9/10.

Success requires all of the following:

1. `npm run dev` starts a usable local app with the frontend and backend talking to each other without manual environment overrides.
2. Browser flow passes end to end:
   - open dashboard
   - paste invoice text or upload text file
   - run extraction
   - land on Review
   - load document, extraction run, and shipment record successfully
   - proceed to corrections or checklist
   - save correction
   - run checklist
   - preview CSV
   - generate/download export when no blocking errors exist
3. The React flow uses actual `shipmentRecordId` for shipment, correction, checklist, and export APIs.
4. Backend checklist route stores the resolved actual shipment record ID, never a document ID.
5. Binary uploads have a real persisted file handoff path for OCR.
6. Invalid JSON from the extraction model retries once and then produces a human-review failure if repair still fails.
7. No GLM or Supabase secret is stored in browser `localStorage`.
8. CSV output is both injection-safe and structurally valid.
9. Automated tests include a browser-level or full React-router workflow test that would fail on the current ID mismatch.
10. Documentation and environment examples match the runtime.

## Operating Model

Use multiple agents, but keep one orchestrator responsible for integration.

Recommended agent split:

1. Runtime/API contract agent:
   - Fix port/env/runtime mismatch.
   - Fix extraction response typing and shipment-record ID propagation.
   - Fix checklist route ID handling.
2. Frontend workflow agent:
   - Fix Upload, Review, Corrections, Checklist routing and state.
   - Remove browser secret persistence.
   - Add UI-level workflow coverage.
3. Backend robustness agent:
   - Fix binary file persistence/OCR handoff.
   - Fix invalid JSON retry.
   - Fix CSV sanitizer.
4. Test/verification agent:
   - Add regression tests for all proven failures.
   - Add browser or React integration test.
   - Run final verification commands and record results.
5. Documentation/review agent:
   - Update README, `.env.example`, `PROJECT_LOG.md`, and root `AGENTS.md`.
   - Perform final self-review against this prompt.

Parallelize independent work, but serialize final integration and verification.

## Required Fixes

### Phase 0: Safety, Baseline, and Log Entry

1. Add a new `PROJECT_LOG.md` entry:

```markdown
## <timestamp> - 9/10 repair started

- Objective: Repair audited blockers from 6/10 to at least 9/10.
- Scope: runtime env, frontend route IDs, checklist/export linkage, binary/OCR handoff, invalid JSON retry, secret handling, CSV safety, browser workflow tests, docs.
- Constraint: no git commit without explicit user approval.
```

2. Run baseline commands and record results:

```powershell
npm run build
npm run test
npm run smoke:e2e
npm run dev
```

For `npm run dev`, confirm the ports. The current bad behavior is backend `3000`, frontend `5173`, frontend client default `3001`.

3. Confirm no existing user changes are reverted. Do not use `git reset --hard` or destructive checkout commands.

### Phase 1: Fix Local Runtime Port and Environment Alignment

Problem files:

```text
package.json
backend/package.json
backend/src/config/env.ts
backend/src/server.ts
backend/.env.example
.env.example
README.md
frontend/src/lib/api.ts
```

Required behavior:

1. Root `npm run dev` must start backend on `3001` and frontend on `5173`.
2. Frontend default API URL must match backend dev port.
3. Backend should default to `3001`, not `3000`.
4. `backend/.env.example`, root `.env.example`, and README must all agree.
5. Local ignored `backend/.env`, if present, must not silently force dev into `test` mode on port `3000`.

Acceptable implementation:

1. Set backend default port to `3001` in `backend/src/config/env.ts`.
2. Update `backend/.env.example` to `NODE_ENV=development` and `PORT=3001`.
3. Ensure root `.env.example` remains `PORT=3001`.
4. Add `cross-env` if needed and make backend dev script explicit and Windows-safe:

```json
"dev": "cross-env NODE_ENV=development PORT=3001 tsx watch src/server.ts"
```

5. If `backend/.env` exists locally and contains dummy test values, either update it to development/3001 without adding secrets or ensure the dev script environment overrides it. Do not store real secrets.
6. Add or update a test/script that catches this mismatch. At minimum, document a dev-runtime verification command in README and `PROJECT_LOG.md`.

Expected verification:

```powershell
npm run dev
```

Must show:

```text
backend listening on 3001
frontend listening on 5173
```

And this must return JSON:

```powershell
curl.exe http://localhost:3001/health
```

### Phase 2: Fix Shipment Record ID Propagation Through the React Flow

Problem files:

```text
frontend/src/lib/api.ts
frontend/src/lib/types.ts
frontend/src/routes/Upload.tsx
frontend/src/routes/Review.tsx
frontend/src/routes/Corrections.tsx
frontend/src/routes/Checklist.tsx
frontend/src/App.tsx
backend/src/routes/checklist.ts
backend/src/routes/shipments.ts
backend/tests/routes.test.ts
backend/tests/smoke_e2e.ts
frontend/src/tests/frontend.test.tsx
```

Current bug:

`POST /api/extraction/run` returns:

```ts
{
  extractionRun: ExtractionRun;
  shipmentRecord: ShipmentRecord;
}
```

But `frontend/src/lib/api.ts` discards `shipmentRecord` and returns only `extractionRun`. Upload navigates to `/review/{documentId}/{extractionRunId}`. Review then calls `getShipmentRecord(documentId)`, but `GET /api/shipment-records/:id` expects a shipment record ID. This returns `404`.

Required behavior:

1. `runExtraction()` must return both `extractionRun` and `shipmentRecord`.
2. Upload must navigate using the actual `shipmentRecord.id`.
3. Review must accept and use `shipmentRecordId`.
4. Review must fetch:
   - `getShipmentRecord(shipmentRecordId)`
   - `getExtractionRun(extractionRunId)`
   - `getDocument(shipmentRecord.document_id)` or `getDocument(extractionRun.document_id)` after validating they match
5. Proceed-to-checklist must call `runChecklist(shipmentRecord.id)`.
6. Checklist route must receive and use actual `shipmentRecordId`.
7. Corrections and Checklist should continue to use `shipmentRecordId`.

Concrete frontend shape:

```ts
export interface ExtractionRunResponse {
  extractionRun: ExtractionRun;
  shipmentRecord: ShipmentRecord;
}

export async function runExtraction(
  documentId: string,
  documentType?: string,
): Promise<ApiResponse<ExtractionRunResponse>> {
  const { data } = await apiClient.post<ApiResponse<ExtractionRunResponse>>('/extraction/run', {
    documentId,
    options: {
      useMock: true,
      scenario: 'complete_valid',
      documentTypeHint: documentType,
    },
  });
  return data;
}
```

Concrete Upload navigation:

```ts
const extractRes = await runExtraction(docId, documentType);
if (!extractRes.success || !extractRes.data) {
  throw new Error(extractRes.error || 'Extraction failed');
}
const { extractionRun, shipmentRecord } = extractRes.data;
navigate(`/review/${shipmentRecord.id}/${extractionRun.id}`);
```

Concrete route:

```tsx
<Route path="/review/:shipmentRecordId/:extractionRunId" element={<Review />} />
```

Concrete Review checklist behavior:

```ts
const res = await runChecklist(shipmentRecord.id);
if (res.success && res.data) {
  navigate(`/checklist/${shipmentRecord.id}/${res.data.id}`);
}
```

Backend checklist fix:

In `backend/src/routes/checklist.ts`, either remove the document-ID fallback completely or, if keeping legacy compatibility, resolve the actual shipment first and store `shipment.id`:

```ts
let shipment = await dbStorage.getShipmentRecord(shipmentRecordId);
if (!shipment) {
  shipment = await dbStorage.getShipmentRecordByDocumentId(shipmentRecordId);
}
if (!shipment) {
  return res.status(404).json({ success: false, error: 'Shipment record not found' });
}
const resolvedShipmentRecordId = shipment.id;

const checklistRun = await dbStorage.createChecklistRun({
  shipment_record_id: resolvedShipmentRecordId,
  checklist_output: checklistOutput,
  ready_for_export: checklistOutput.ready_for_export,
  blocking_error_count: checklistOutput.blocking_errors.length,
  warning_count: checklistOutput.warnings.length,
});

await logAudit('validated', 'shipment_record', resolvedShipmentRecordId, {
  checklistRunId: checklistRun.id,
  ready: checklistOutput.ready_for_export,
  errors: checklistOutput.blocking_errors.length,
});
```

Required tests:

1. Backend regression test:
   - create document
   - run extraction
   - capture `documentId` and `shipmentRecordId`
   - assert `GET /shipment-records/{shipmentRecordId}` is `200`
   - assert `GET /shipment-records/{documentId}` is `404` unless you intentionally add a documented lookup endpoint
   - call checklist with document ID only if legacy fallback is intentionally kept
   - assert saved `checklistRun.shipment_record_id === actualShipmentRecordId`
   - assert export preview succeeds only when using the actual shipment ID

2. Frontend regression test:
   - mock `runExtraction` response with distinct `documentId` and `shipmentRecordId`
   - assert Upload navigates to `/review/{shipmentRecordId}/{extractionRunId}`
   - assert Review calls `getShipmentRecord(shipmentRecordId)`, not document ID

### Phase 3: Add Browser-Level Acceptance Test

Current tests miss the real failure. Fix that.

Preferred implementation:

1. Add Playwright:

```powershell
npm install -D @playwright/test
npx playwright install chromium
```

If Playwright browser install is not available in the environment, add a React Router integration test using Vitest and React Testing Library that exercises the same route flow. Browser-level Playwright is preferred.

2. Add root scripts:

```json
"test:browser": "playwright test",
"verify": "npm run build && npm run test && npm run smoke:e2e && npm run test:browser"
```

3. Add `playwright.config.ts` with web servers:

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: 'npm run dev -w backend',
      url: 'http://127.0.0.1:3001/health',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'npm run dev -w frontend -- --host 127.0.0.1',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
  ],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
```

Adjust commands only if the actual package scripts differ.

4. Add `tests/e2e/full-flow.spec.ts`.

Test must:

```ts
import { test, expect } from '@playwright/test';

test('paste text invoice can reach review, checklist, preview, and export', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: /dashboard/i })).toBeVisible();

  await page.getByRole('link', { name: /upload/i }).click();

  // Use selectors that match the actual Upload UI. Prefer labels/roles over CSS.
  await page.getByLabel(/paste/i).fill([
    'Invoice Number: INV-PW-9001',
    'Supplier: Shanghai Precision Manufacturing Co., Ltd.',
    'Importer: Midwest Imports LLC',
    'Consignee: Midwest Distribution Center LLC',
    'Bill of Lading: HBL-PW-9001',
    'Container: TLLU1234567',
    'Vessel: COSCO PACIFIC',
    'ETA: 2026-06-25',
    'Currency: USD',
    'Total: 48750.00',
    'Item: Precision Ball Bearings HS 8482.10 qty 5000 price 2.50 amount 12500.00',
  ].join('\n'));

  await page.getByRole('button', { name: /extract|process|upload/i }).click();

  await expect(page).toHaveURL(/\/review\/[^/]+\/[^/]+/);
  await expect(page.getByText(/INV-|Invoice/i)).toBeVisible();
  await expect(page.getByText(/Evidence|Confidence|Review/i)).toBeVisible();

  // Proceed through whichever path the UI exposes.
  const correctionsButton = page.getByRole('button', { name: /correct|edit|review fields/i });
  const checklistButton = page.getByRole('button', { name: /checklist|proceed/i });

  if (await correctionsButton.count()) {
    await correctionsButton.first().click();
    await expect(page).toHaveURL(/\/corrections\/[^/]+/);
    await page.getByRole('button', { name: /save|continue/i }).click();
  } else {
    await checklistButton.first().click();
  }

  await expect(page).toHaveURL(/\/checklist\/[^/]+/);
  await expect(page.getByText(/Canopus|Export|Checklist/i)).toBeVisible();

  const runChecklistButton = page.getByRole('button', { name: /run checklist/i });
  if (await runChecklistButton.count()) {
    await runChecklistButton.first().click();
  }

  await expect(page.getByText(/CSV|Preview|Export/i)).toBeVisible();
});
```

The exact selectors must be adjusted to the current UI, but the test must exercise the real app and fail on the old document-ID/shipment-ID bug.

### Phase 4: Implement Real Binary Upload Persistence and OCR Handoff

Problem files:

```text
backend/src/types/index.ts
backend/src/routes/documents.ts
backend/src/routes/extraction.ts
backend/src/services/ai/extractionOrchestrator.ts
backend/src/services/ai/providers/glmOcrProvider.ts
backend/src/db/storageAdapter.ts
backend/src/db/memoryStorage.ts
backend/src/db/supabaseStorage.ts
database/schema.sql
README.md
.gitignore
```

Current bug:

PDF/image/Excel uploads are accepted, but binary content is not persisted. `raw_text` is null and `filePath` is always `undefined`, so real OCR has nothing to read later.

Required behavior:

1. Text, CSV, and email uploads may store `raw_text`.
2. PDF, image, and Excel uploads must store a file handoff reference.
3. Extraction must pass the persisted file path/blob reference to OCR.
4. In memory/local mode, store files under an ignored local folder such as:

```text
backend/data/uploads
```

5. Add `.gitignore` entries:

```text
backend/data/
backend/uploads/
```

6. Extend document metadata:

```ts
file_path?: string | null;
mime_type?: string | null;
file_size?: number | null;
```

7. Update MemoryStorage and SupabaseStorage to preserve those fields.
8. Update SQL schema/migration docs for Supabase columns.

Suggested file store:

Create:

```text
backend/src/services/files/documentFileStore.ts
```

Suggested implementation shape:

```ts
import fs from 'node:fs/promises';
import path from 'node:path';

const uploadRoot = path.resolve(process.cwd(), 'data', 'uploads');

export async function saveUploadedDocumentFile(input: {
  documentId: string;
  originalName: string;
  buffer: Buffer;
}): Promise<string> {
  await fs.mkdir(uploadRoot, { recursive: true });
  const safeName = input.originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = path.join(uploadRoot, `${input.documentId}-${safeName}`);
  await fs.writeFile(filePath, input.buffer);
  return filePath;
}
```

In `documents.ts`, generate a document ID before storage for binary files:

```ts
import { v4 as uuidv4 } from 'uuid';

const id = uuidv4();
const filePath = isBinarySourceType(sourceType)
  ? await saveUploadedDocumentFile({ documentId: id, originalName: filename, buffer: req.file.buffer })
  : null;

const doc = await dbStorage.createDocument({
  id,
  filename,
  source_type: sourceType,
  document_type: documentType,
  raw_text: rawText,
  ocr_output: null,
  file_path: filePath,
  mime_type: req.file?.mimetype ?? null,
  file_size: req.file?.size ?? null,
  status: 'pending',
});
```

In `extraction.ts`, pass file path:

```ts
const result = await orchestrateExtraction(
  {
    documentId,
    rawText: doc.raw_text || '',
    filePath: doc.file_path || undefined,
    options,
  },
  {
    useMock,
    scenario,
    skipOcr: useMock || Boolean(doc.raw_text) || !doc.file_path,
  }
);
```

If real OCR cannot support Excel directly, convert that into a clear human-review failure or document a supported path. Do not pretend Excel OCR works if it does not.

Required tests:

1. Upload a fake PDF/image multipart request.
2. Assert document stores:
   - `source_type`
   - `file_path`
   - `mime_type`
   - `file_size`
   - `raw_text === null`
3. In real-provider mode with mocked OCR provider, assert `orchestrateExtraction` receives the file path.

### Phase 5: Fix Invalid JSON Retry

Problem files:

```text
backend/src/services/ai/extractionOrchestrator.ts
backend/src/services/ai/providers/glm51Provider.ts
backend/tests/*
```

Current bug:

`parseExtractionOutput(rawOutput)` returns `{ parsed: null, error }`. The retry logic only runs if `callGlm51()` or parsing throws. Therefore invalid JSON parse errors do not trigger the required retry.

Required behavior:

1. First model call returns invalid JSON.
2. Parser detects error.
3. Orchestrator logs `extraction_retry_triggered`.
4. Orchestrator calls GLM-5.1 one more time with strict JSON repair instruction.
5. If second response parses, extraction succeeds.
6. If second response fails, create failed/human-review extraction output and audit `extraction_invalid_json`.

Implementation options:

Option A: Throw on parse error inside the first attempt.

Option B: Do not throw, but explicitly branch:

```ts
const first = await callGlm51(prompt);
let rawOutput = first.rawOutput;
let usage = first.usage;
let parseRes = parseExtractionOutput(rawOutput);

if (parseRes.error) {
  await logAudit('extraction_retry_triggered', 'extraction_run', extractionRunId, {
    documentId,
    first_error: parseRes.error,
  });

  const retry = await callGlm51(`${prompt}\n\nSTRICT JSON REPAIR REQUIREMENT: Return valid JSON only. No markdown. No prose.`);
  rawOutput = retry.rawOutput;
  usage = combineUsage(usage, retry.usage);
  parseRes = parseExtractionOutput(rawOutput);
}

if (parseRes.error || !parseRes.parsed) {
  await logAudit('extraction_invalid_json', 'extraction_run', extractionRunId, {
    documentId,
    error: parseRes.error,
  });
  return buildFailedExtractionResult(...);
}
```

Do not double-count retries from HTTP 429/5xx retry logic. HTTP retry and invalid-JSON repair retry are separate concerns.

Required test:

Create a Vitest test that mocks `callGlm51` responses:

1. First call returns `not json`.
2. Second call returns valid shipment JSON.
3. Assert `callGlm51` called exactly twice.
4. Assert final extraction is valid.
5. Assert audit logs include retry.

Also test both calls invalid:

1. First call returns `not json`.
2. Second call returns `still not json`.
3. Assert human review result and invalid JSON audit.

### Phase 6: Remove Browser Secret Persistence

Problem files:

```text
frontend/src/routes/Settings.tsx
backend/src/app.ts
backend/src/routes/settings.ts
frontend/src/lib/api.ts
README.md
```

Current bug:

`Settings.tsx` stores `glm_api_key` in browser `localStorage`, contradicting the project rule and README claim that secrets are server-side only.

Required behavior:

1. The browser must never store `GLM_API_KEY`, Supabase service key, or any future secret.
2. Remove the editable GLM API key field from frontend settings or replace it with a server-status display.
3. On mount, proactively remove any old local key:

```ts
localStorage.removeItem('glm_api_key');
```

4. Nonsecret UI preferences may stay in localStorage only if clearly nonsecret.
5. Add backend route:

```text
GET /api/settings/status
```

Response:

```ts
{
  success: true,
  data: {
    glmConfigured: boolean;
    supabaseConfigured: boolean;
    storageDriver: 'memory' | 'supabase' | 'auto';
    ocrModel: string;
    extractionModel: string;
  }
}
```

Never return secret values.

6. Frontend Settings must call the status endpoint and display configured/not configured.
7. README must say secrets are configured through environment variables, not browser settings.

Required tests:

1. Frontend test: Settings never calls `localStorage.setItem('glm_api_key', ...)`.
2. Backend test: `/api/settings/status` returns booleans and model names but no secret values.

### Phase 7: Fix CSV Injection and CSV Structure Safety

Problem files:

```text
backend/src/services/export/csvSafety.ts
backend/src/services/export/canopusCsvGenerator.ts
backend/tests/csvExport.test.ts
```

Current bug:

Dangerous values are prefixed with `'` and returned before CSV escaping. A value like `=cmd,evil` becomes `'=cmd,evil`, which splits into two CSV columns.

Required behavior:

1. Detect values that begin with any dangerous formula prefix after preserving exact leading characters:
   - `=`
   - `+`
   - `-`
   - `@`
   - tab
   - carriage return
2. Prefix dangerous values with a single quote.
3. Then always run CSV escaping on the final string.
4. Values with commas, quotes, CR, LF must be quoted and quote-escaped.

Implementation shape:

```ts
export function sanitizeCsvField(value: string | number | null | undefined): string {
  if (value == null) return '';
  let strValue = String(value);
  if (strValue.length === 0) return '';

  if (isPotentiallyDangerous(strValue)) {
    strValue = `'${strValue}`;
  }

  const escaped = strValue.replace(/"/g, '""');
  if (/[",\r\n]/.test(escaped)) {
    return `"${escaped}"`;
  }
  return escaped;
}
```

Required tests:

```ts
expect(sanitizeCsvField('=cmd,evil')).toBe('"\'=cmd,evil"');
expect(sanitizeCsvField('=cmd"evil')).toBe("'=cmd\"\"evil"); // or quoted equivalent if implementation quotes all quote-containing fields
expect(sanitizeCsvField('@SUM(1,2)')).toBe('"\'@SUM(1,2)"');
expect(sanitizeCsvField('\t=1+1')).toStartWith("'");
```

Also parse generated CSV rows or assert consistent column counts for malicious line-item values.

### Phase 8: Fix Evaluations and Dashboard Polish

Problem files:

```text
frontend/src/lib/api.ts
frontend/src/routes/Evaluations.tsx
backend/src/routes/evaluations.ts
backend/src/services/evaluation/evalRunner.ts
frontend/src/routes/Dashboard.tsx
backend/src/routes/documents.ts
```

Evaluation issue:

Frontend calls `runEvaluation(exampleId)` with `modelOutput: {}`. That produces a meaningless comparison.

Required behavior:

1. Backend evaluation endpoint should either:
   - accept explicit `modelOutput` and compare it, or
   - if no `modelOutput` is supplied, run extraction against `example.input_text` in mock mode by default and compare the parsed output.
2. Frontend should not send `{}` as fake model output.
3. UI should label whether evaluation used explicit model output, mock extraction, or real extraction.

Dashboard issue:

The plan required a basic usage/cost estimate. Add a simple section if data is available:

1. total extraction runs
2. total tokens where `token_usage` exists
3. estimated cost where `estimated_cost` exists
4. if unavailable, display zero/unknown cleanly

Do not block 9/10 on advanced analytics, but do not leave a false claim in docs.

### Phase 9: Add Root AGENTS.md and Documentation Alignment

Current issue:

`AGENTS.md` is not present in project root even though thread instructions refer to it.

Create:

```text
AGENTS.md
```

Content should preserve the user's local rules in concise form:

```markdown
# AGENTS.md - Import Checklist Automation

- Start substantial work with a short plan and success criteria.
- Update PROJECT_LOG.md at the start and end of each major phase.
- Do not commit without explicit user approval.
- Prefer autonomous execution after approval.
- Keep Windows/PowerShell compatibility.
- Preserve user changes; do not use destructive git commands.
- Run build, tests, smoke, and browser workflow verification before claiming completion.
```

Also update:

```text
README.md
.env.example
backend/.env.example
docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md if needed
```

Documentation must match actual commands and ports.

## Required Final Verification

At the end, run all of these from:

```powershell
cd C:\Users\lenovo\projects\import_checklist
```

Commands:

```powershell
npm install
npm run build
npm run test
npm run smoke:e2e
npm run test:browser
npm run verify
```

Then manually verify local runtime:

```powershell
npm run dev
curl.exe http://localhost:3001/health
```

Open:

```text
http://localhost:5173
```

Complete the browser flow:

1. Dashboard loads.
2. Upload/paste invoice text.
3. Extraction completes.
4. Review page URL contains shipment record ID and extraction run ID.
5. Review page displays raw text/extracted values/evidence/confidence.
6. Corrections save.
7. Checklist run uses shipment record ID.
8. Export preview succeeds when ready.
9. Export generation/download succeeds only when no blocking errors exist.
10. Audit logs include create, extraction, correction, validation, export.

If Playwright cannot run because browser binaries are missing, document that as an environment issue, but still provide the test file and run the best available React integration fallback. Do not claim full 9/10 unless at least one real UI workflow test executes locally.

## Acceptance Tests That Must Exist

The final codebase must include tests for these exact regressions:

1. Dev runtime config points frontend and backend to the same API port.
2. Upload navigation uses `shipmentRecordId`, not `documentId`.
3. Review fetches shipment by `shipmentRecordId`, not `documentId`.
4. Checklist route stores actual `shipment.id`.
5. Export preview fails with document ID and succeeds with shipment record ID.
6. Binary upload stores file path and metadata.
7. Invalid JSON causes one repair retry.
8. Double invalid JSON causes human-review failure and audit log.
9. Settings does not persist GLM key to localStorage.
10. `/api/settings/status` never returns secret values.
11. Dangerous CSV values are injection-safe and structurally escaped.
12. Browser or React-router full workflow reaches Review and Checklist.

## Final Response Format

When done, report:

1. Exact files changed.
2. Which audit findings were fixed.
3. Which commands passed and their summarized results.
4. Any command that could not run and why.
5. Remaining risk, if any.
6. Whether the score is now 9/10 or higher, with justification.

Do not say "acceptance-ready" unless the browser workflow has been verified.


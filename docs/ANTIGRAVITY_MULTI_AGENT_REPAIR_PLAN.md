# Antigravity Multi-Agent Repair Plan

Date: 2026-05-28  
Project: `C:\Users\lenovo\projects\import_checklist`  
Target reader: Antigravity IDE orchestrator models, with implementation delegated to coding agents  
Objective: Repair the current scaffold into an acceptance-ready freight/customs invoice automation app that satisfies `PI_DEV_FREIGHT_INVOICE_AUTOMATION_INSTRUCTIONS.md`.

## 1. Executive Summary

The project is currently a partial scaffold, not an acceptance-ready product.

Current rating: 3/10

Target rating after this plan: 8/10 or better for v1 acceptance readiness.

Primary blockers:

1. Root acceptance commands fail because there is no root `package.json`.
2. Frontend API calls do not match backend routes, payloads, or response envelopes.
3. Local mock mode cannot run end-to-end without Supabase credentials.
4. Extraction/checklist/correction/export/evaluation records are not consistently persisted.
5. Binary upload and OCR flow are placeholder-level.
6. Evidence shape is inconsistent between backend and frontend.
7. Required route-level and end-to-end tests are missing.

The work should not be a rewrite. Keep the existing backend/frontend structure, preserve working validation/export modules where possible, and repair the contracts, persistence, and end-to-end flow.

## 2. Non-Negotiable Success Criteria

The plan is complete only when all of these are true from the project root:

```powershell
npm install
npm run build
npm run test
npm run dev
```

Additional required verification:

```powershell
cd backend
npm run build
npm run test

cd ..\frontend
npm run build
npm run test
```

End-to-end mock acceptance path must pass:

1. User can open the frontend.
2. User can upload or paste a sample invoice text without Supabase credentials.
3. Backend stores document metadata.
4. Mock extraction creates an extraction run and shipment record.
5. Review screen displays raw text, extracted fields, confidence, evidence, missing fields, warnings, risk flags, and human review reason.
6. Correction screen can edit structured fields, edit line items, mark fields unavailable, save notes, and persist a correction.
7. Checklist screen runs from the persisted shipment record and stores a checklist run.
8. Canopus CSV preview/generation is blocked when checklist has blocking errors.
9. Canopus CSV preview/generation succeeds only when no blocking errors exist.
10. Audit log records document creation, extraction, validation/checklist, correction, export attempt, export block/success, evaluation actions, and errors.
11. Evaluation screen can create examples and run metrics.
12. README accurately describes setup, local mock mode, env vars, commands, limitations, and production requirements.

Do not mark the project done if any of these are only partially true.

## 3. Orchestrator Rules

Use this section as the operating contract for all agents.

1. Treat the current worktree as authoritative. Inspect before editing.
2. Keep changes small enough to review, but coordinate them through a single canonical API contract.
3. Update `PROJECT_LOG.md` at the start and end of every phase.
4. Do not commit unless the human explicitly approves.
5. Do not introduce authentication in v1.
6. Do not call real GLM APIs or real Supabase unless credentials are configured and the human explicitly wants live integration testing.
7. Prefer local memory storage for development/test and Supabase storage for production.
8. Every agent must return a handoff packet with files changed, commands run, results, and unresolved risks.
9. Tests must prove behavior. Do not rely on UI optimism or README claims.
10. If a task gets stuck after two attempts, pause that task, document the blocker in `PROJECT_LOG.md`, and let the orchestrator reassign or narrow it.

## 4. Canonical Architecture Decision

Use a simple modular monolith:

- Frontend: React + Vite + TypeScript + Tailwind.
- Backend: Node + Express + TypeScript + Zod.
- Persistence: storage adapter with memory and Supabase implementations.
- AI: provider adapter interface with mock, GLM-OCR, and GLM-5.1 providers.
- Validation: deterministic TypeScript services after model output.
- Audit: every state-changing action writes through the storage adapter.

Do not add Redis, queues, auth, microservices, or server-side rendering for v1.

## 5. Canonical Runtime Modes

### Development and Test

Default to local memory storage when Supabase env vars are absent.

Recommended env:

```env
NODE_ENV=development
PORT=3001
STORAGE_DRIVER=memory
GLM_API_KEY=
GLM_BASE_URL=
GLM_OCR_MODEL=glm-ocr
GLM_EXTRACTION_MODEL=glm-5.1
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
MAX_FILE_SIZE_MB=50
ETA_NEAR_DAYS=3
NUMERIC_TOLERANCE_PCT=0.05
HS_CODE_MISSING_SEVERITY=blocking
MISSING_PARTY_SEVERITY=blocking
```

### Production

Production should require Supabase credentials and should fail fast if `STORAGE_DRIVER=supabase` is configured without usable values.

Do not silently use placeholder Supabase URLs in production.

## 6. Canonical API Contract

All backend responses must use this envelope:

```ts
type ApiResponse<T> = {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
```

Errors should be JSON, never default Express HTML.

### Documents

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/documents` | Upload file or create pasted text document |
| `GET` | `/api/documents` | List recent documents |
| `GET` | `/api/documents/:id` | Get document |
| `DELETE` | `/api/documents/:id` | Delete document |
| `GET` | `/api/documents/:id/extraction-runs` | Get document extraction history |

`POST /api/documents` accepts:

- Multipart form with `file`, optional `document_type`, optional `raw_text`.
- JSON body with `filename`, `raw_text`, `source_type`, optional `document_type`.

`source_type` must be one of:

```ts
'pdf' | 'image' | 'excel' | 'text' | 'email' | 'csv'
```

Do not store `source_type` as `upload` or `paste`. Those are ingestion methods, not document source types.

### Extraction

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/extraction/run` | Run extraction for a stored document |
| `GET` | `/api/extraction/runs/:id` | Get extraction run |

Request:

```json
{
  "documentId": "uuid",
  "options": {
    "useMock": true,
    "scenario": "complete_valid"
  }
}
```

Backend behavior:

1. Fetch document by ID.
2. Use raw text directly when present.
3. Use file path / file buffer OCR path when raw text is absent.
4. Run mock or GLM provider.
5. Normalize output.
6. Validate schema.
7. Run deterministic rules.
8. Store extraction run.
9. Store shipment record.
10. Write audit log.
11. Return extraction run plus shipment record.

Response data should include:

```ts
{
  extractionRun: ExtractionRun;
  shipmentRecord: ShipmentRecord;
  validation: ValidationResult;
}
```

### Shipment Records

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/shipment-records/:id` | Get shipment record |
| `GET` | `/api/shipment-records/:id/checklist-runs` | Get checklist history |
| `GET` | `/api/shipment-records/:id/corrections` | Get correction history |
| `GET` | `/api/shipment-records/:id/exports` | Get export history |

### Checklist

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/checklist/run` | Run checklist for shipment record |
| `GET` | `/api/checklist/runs/:id` | Get checklist run |

Request:

```json
{
  "shipmentRecordId": "uuid",
  "config": {
    "etaNearDays": 3,
    "hsCodeMissingSeverity": "blocking",
    "missingPartySeverity": "blocking",
    "numericTolerancePct": 0.05
  }
}
```

Backend fetches the stored shipment record, runs checklist, stores a checklist run, writes audit, and returns a persisted checklist run.

### Corrections

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/shipment-records/:id/corrections` | Apply human correction |
| `GET` | `/api/shipment-records/:id/corrections` | List corrections |

Request:

```json
{
  "corrected_data": {},
  "correction_notes": "Manual review notes",
  "unavailable_fields": ["free_days"],
  "failure_type": "missing_field"
}
```

Backend behavior:

1. Fetch previous shipment data.
2. Apply corrected data and unavailable field nulls.
3. Re-run normalization.
4. Update shipment record.
5. Store human correction row.
6. Write audit log.
7. Return updated shipment record and correction row.

### Export

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/export/preview` | Preview Canopus CSV |
| `POST` | `/api/export/generate` | Generate Canopus CSV |
| `GET` | `/api/export/:id/download` | Download CSV |

Preview query:

```text
/api/export/preview?shipmentRecordId=...&checklistRunId=...
```

Generate request:

```json
{
  "shipmentRecordId": "uuid",
  "checklistRunId": "uuid",
  "exportType": "canopus_csv"
}
```

Backend behavior:

1. Fetch shipment and checklist.
2. Refuse export if checklist has blocking errors or `canopus_export.allowed` is false.
3. Store export attempt audit whether allowed or blocked.
4. Store export file only when allowed.
5. Sanitize CSV injection.
6. Return generated export row or a structured blocked response.

### Evaluations

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/evaluations/examples` | Create evaluation example |
| `GET` | `/api/evaluations/examples` | List examples |
| `POST` | `/api/evaluations/run/:exampleId` | Run evaluation against mock/provider output |
| `GET` | `/api/evaluations/examples/:exampleId/runs` | List runs for example |
| `GET` | `/api/evaluations/runs/:id` | Get evaluation run |

## 7. Canonical Data Shapes

### Evidence Shape

Use the requirements shape everywhere:

```ts
evidence: {
  field_level: {
    [fieldName: string]: {
      value: string | number | null;
      confidence: number;
      evidence_text: string | null;
      page: number | null;
      bbox: [number, number, number, number] | null;
    };
  };
}
```

Action: migrate backend type, mock provider output, schema validation, and frontend viewer to this shape.

Do not support one shape in backend and a different one in frontend.

### Document Statuses

Use these statuses:

```ts
'pending' | 'processing' | 'needs_review' | 'export_ready' | 'exported' | 'failed'
```

Map the dashboard "Needs Review" card to `needs_review`, not `review`.

### Checklist Output Shape

Use the required output shape:

```ts
{
  ready_for_export: boolean;
  blocking_errors: ValidationError[];
  warnings: ValidationWarning[];
  checklist: ChecklistItem[];
  canopus_export: {
    allowed: boolean;
    reason: string;
    csv_preview: string | null;
  };
}
```

Persist this exact object in `checklist_runs.checklist_output`.

## 8. Multi-Agent Roster

The orchestrator should assign agents by role. Agents may work in parallel only when their file ownership does not conflict.

### Agent A - Contract and Root Runtime Lead

Owns:

- Root `package.json`
- Root `.env.example`
- README command alignment
- Shared API envelope
- Contract tests skeleton
- Port alignment

Primary outcome:

- Root commands work.
- API contract is documented and enforced.

### Agent B - Backend Persistence and Routes Lead

Owns:

- `backend/src/db/*`
- `backend/src/routes/*`
- `backend/src/services/audit/*`
- Persistence adapter interfaces and implementations

Primary outcome:

- Backend supports memory mode and Supabase mode.
- Routes match frontend contract.
- All state-changing flows persist and audit.

### Agent C - Extraction, Validation, and Export Lead

Owns:

- `backend/src/services/ai/*`
- `backend/src/services/validation/*`
- `backend/src/services/export/*`
- Shipment normalization
- Business rules

Primary outcome:

- Mock extraction runs end-to-end.
- GLM adapters are isolated and patchable.
- Validation gates enforce requirements.
- CSV generation is safe and gated.

### Agent D - Frontend Product Flow Lead

Owns:

- `frontend/src/lib/api.ts`
- `frontend/src/lib/types.ts`
- `frontend/src/routes/*`
- `frontend/src/components/*`

Primary outcome:

- User can complete upload -> review -> correction -> checklist -> export in the browser.
- UI surfaces evidence, missing fields, conflicts, warnings, and blocking errors.

### Agent E - Test and Verification Lead

Owns:

- Backend route/integration tests
- Frontend tests
- Root test orchestration
- End-to-end mock smoke script
- Test fixtures

Primary outcome:

- `npm run test` proves the acceptance path.
- Failures are reproducible and useful.

### Agent F - Documentation and Final Audit Lead

Owns:

- README
- `PROJECT_LOG.md`
- `.env.example`
- Known limitations
- Final self-review checklist

Primary outcome:

- Documentation matches real behavior.
- Final acceptance evidence is captured.

## 9. Phase Plan

### Phase 0 - Baseline and Safety

Owner: Orchestrator

Tasks:

1. Read this plan and `PROJECT_LOG.md`.
2. Run baseline commands and capture results:

```powershell
git status --short
npm install --dry-run
npm run dev
npm run test
cd backend; npm run build; npm run test
cd ..\frontend; npm run build; npm run test
```

3. Confirm no unapproved commits are made.
4. Add a `PROJECT_LOG.md` phase-start entry.

Exit criteria:

- Baseline failures are recorded.
- Agents know current blockers.

### Phase 1 - Root Runtime and Port Alignment

Owner: Agent A

Tasks:

1. Add root `package.json` with npm workspaces:

```json
{
  "private": true,
  "workspaces": ["backend", "frontend"],
  "scripts": {
    "dev": "concurrently -n backend,frontend -c blue,green \"npm run dev -w backend\" \"npm run dev -w frontend\"",
    "build": "npm run build -w backend && npm run build -w frontend",
    "test": "npm run test -w backend && npm run test -w frontend",
    "test:backend": "npm run test -w backend",
    "test:frontend": "npm run test -w frontend",
    "smoke:e2e": "npm run smoke:e2e -w backend"
  },
  "devDependencies": {
    "concurrently": "latest"
  }
}
```

2. Align backend port to `3001` or align frontend default to backend. Prefer `3001` because frontend currently targets `http://localhost:3001/api`.
3. Add root `.env.example` values including `PORT=3001` and `STORAGE_DRIVER=memory`.
4. Ensure `npm install` from root installs both workspaces.

Acceptance gates:

```powershell
npm install
npm run build
```

Do not proceed to frontend flow work until this phase is green.

### Phase 2 - Persistence Adapter and Audit Logging

Owner: Agent B

Tasks:

1. Replace direct route-level Supabase usage with repository/storage interfaces.
2. Implement `memoryStorage` for development/test.
3. Implement `supabaseStorage` for production.
4. Add storage driver selection:

```ts
STORAGE_DRIVER=memory | supabase | auto
```

5. Default `auto` to memory in development/test when Supabase env vars are absent.
6. Fail fast in production when Supabase is required but missing.
7. Persist these entities through the storage adapter:

- Document
- ExtractionRun
- ShipmentRecord
- ChecklistRun
- HumanCorrection
- ExportFile
- AuditLog
- EvaluationExample
- EvaluationRun

8. Update `schema.sql` if required:

- Add `mime_type`
- Add `size_bytes`
- Add `file_path`
- Align document statuses with frontend and requirements
- Confirm `source_type` enum matches source types

9. Remove placeholder Supabase client behavior. Do not create a client using `https://placeholder.supabase.co`.

Acceptance gates:

- With no Supabase env vars, document create/list/get works in memory mode.
- With `STORAGE_DRIVER=supabase` and missing env vars, backend fails clearly.
- Audit log entries can be queried in tests.

Recommended tests:

- Document create/list in memory mode.
- Audit log persists for document creation.
- Storage driver selection behaves correctly.

### Phase 3 - Backend Route Contract Repair

Owner: Agent B, with Agent A reviewing contracts

Tasks:

1. Implement all canonical routes from Section 6.
2. Ensure all route responses use `ApiResponse<T>`.
3. Ensure all errors are JSON responses.
4. Add request validation with Zod for every write endpoint.
5. Add route-level tests for:

- `POST /api/documents`
- `GET /api/documents`
- `POST /api/extraction/run`
- `GET /api/extraction/runs/:id`
- `POST /api/checklist/run`
- `GET /api/checklist/runs/:id`
- `POST /api/shipment-records/:id/corrections`
- `GET /api/export/preview`
- `POST /api/export/generate`
- `POST /api/evaluations/examples`
- `POST /api/evaluations/run/:exampleId`

Acceptance gates:

```powershell
cd backend
npm run build
npm run test
```

Smoke check:

```powershell
# Expected: success true and persisted data in memory mode
curl.exe -s http://localhost:3001/health
```

### Phase 4 - Extraction and Document Handling

Owner: Agent C

Tasks:

1. Fix text-only upload handling:

- JSON text upload stores `raw_text`.
- Multipart text files decode as UTF-8.

2. Fix binary upload handling:

- Do not decode PDF/image/Excel as UTF-8.
- Store file metadata and file path or buffer reference.
- In mock mode, binary files can still produce mock extraction.
- In real mode, pass file path/base64 to OCR adapter.

3. Normalize model output before validation:

- Ensure missing critical nulls appear in `missing_fields`.
- Ensure conflict fields are preserved.
- Ensure evidence shape is `evidence.field_level`.
- Ensure line items are arrays.
- Ensure confidence fields exist.

4. Implement invalid JSON retry once:

- First GLM-5.1 response parse fails.
- Retry once with a repair prompt or the same extraction prompt plus strict JSON correction instruction.
- If retry fails, create failed extraction run, human review data, and audit log.

5. Clarify GLM-OCR adapter:

- Keep provider interface stable.
- If exact GLM file API is unknown, isolate request body in one function and fail with a clear actionable error when real mode is invoked without supported payload.
- Mock mode must remain fully working.

Acceptance gates:

- Mock extraction creates persisted extraction run and shipment record.
- Invalid JSON path is tested.
- Evidence renders from normalized shape.
- No binary file is decoded into garbage text.

### Phase 5 - Validation, Checklist, Corrections, and Export Gates

Owner: Agent C

Tasks:

1. Expand deterministic business rules:

- Missing invoice number blocks.
- Missing BL number blocks.
- Missing container number blocks.
- Missing invoice total blocks.
- Missing currency blocks.
- Missing supplier/importer/consignee follows config.
- Missing HS code blocks by default.
- Invoice total mismatch blocks.
- Quantity x unit price mismatch warns or blocks by configured threshold.
- Conflicting invoice totals block.
- Conflicting BL/container numbers block.
- Unknown document type blocks.
- ETA missing warns.
- ETA near threshold warns/high risk.
- Free days missing on NOA warns/high risk.
- Low OCR confidence requires human review.
- Invalid JSON retry/failure path creates human review.
- Any null critical field appears in `missing_fields`.
- Any conflict appears in `conflicting_fields`.
- CSV generation disabled when any blocking error exists.

2. Stop discarding conflict detection output. Merge conflicts into checklist and blocking errors where applicable.
3. Ensure correction saves update the shipment record and audit log.
4. Ensure checklist runs store `ready_for_export`, blocking count, warning count, and full output.
5. Ensure export attempts are audited whether blocked or successful.
6. Ensure CSV preview mode does not create an export file.
7. Ensure final generation mode creates an export file only when allowed.
8. Ensure CSV injection protection prefixes dangerous values beginning with `=`, `+`, `-`, `@`, tab, or carriage return.

Acceptance gates:

```powershell
cd backend
npm run test
```

Required test cases:

1. Valid shipment schema passes.
2. Missing invoice number creates blocking error.
3. Missing BL number creates blocking error.
4. Missing container number creates blocking error.
5. Missing HS code blocks export by default.
6. Invoice total mismatch creates blocking error.
7. Quantity x unit price mismatch creates warning/block depending threshold.
8. ETA near creates warning.
9. Free days missing creates warning/high risk.
10. Unknown document type blocks export.
11. Invalid model JSON triggers retry then failure path.
12. CSV injection is prevented.
13. CSV export is disabled when blocking errors exist.
14. Human correction updates shipment record and saves audit log.
15. Evaluation metrics calculate field accuracy.

### Phase 6 - Frontend API and User Flow Repair

Owner: Agent D

Tasks:

1. Update `frontend/src/lib/api.ts` to match the canonical API contract.
2. Update `frontend/src/lib/types.ts` to match backend types exactly.
3. Upload screen:

- Support file upload.
- Support text paste without fabricating a file if JSON upload is simpler.
- Send `document_type`.
- Trigger extraction using returned document ID.
- Navigate to review using returned shipment/extraction IDs.

4. Dashboard:

- Display recent documents.
- Display status counts: pending, needs review, export ready, exported, failed.
- Display basic token/cost usage estimate from extraction runs where available.
- Do not depend on incorrect `review` status.

5. Review screen:

- Fetch document and extraction run through working routes.
- Show raw text/layout.
- Show fields and confidence.
- Show evidence from `evidence.field_level`.
- Show missing fields, conflicting fields, risk flags, human review reason.
- Provide actions to correct or run checklist.

6. Corrections screen:

- Fetch latest shipment record by ID, not document ID.
- Allow scalar field edits.
- Allow line-item table edits.
- Allow mark-as-unavailable.
- Save correction notes.
- Navigate to checklist for updated shipment record.

7. Checklist screen:

- Fetch checklist by ID or run checklist for shipment record.
- Show grouped checklist categories.
- Show blocking errors and warnings.
- Show export readiness.
- Only enable Generate Canopus CSV when allowed.
- Show preview when allowed.

8. Export UI:

- Preview does not generate final export file.
- Generate final export only when backend allows.
- Download uses backend file endpoint.

9. Evaluations screen:

- Create example with expected JSON.
- Run evaluation.
- Show field accuracy, JSON validity, critical field recall, human correction required rate.

10. Settings screen:

- Show GLM API key status, not the raw key.
- Do not store GLM API keys in `localStorage` unless explicitly accepted as a v1 limitation.
- Show model config, ETA threshold, HS severity, debug toggle, export format settings.
- Persist non-secret settings through backend or clearly document local-only behavior.

Acceptance gates:

```powershell
cd frontend
npm run build
npm run test
```

Browser smoke:

- Upload/paste sample invoice.
- Review page shows data and evidence.
- Correction save works.
- Checklist run works.
- Export blocks or succeeds correctly.

### Phase 7 - Tests and End-to-End Smoke

Owner: Agent E

Tasks:

1. Add backend route/integration tests using the Express app in memory mode.
2. Add frontend tests. Minimum acceptable:

- API client request path tests.
- Upload screen happy path using mocked API.
- Review evidence rendering test.
- Checklist export button gating test.

3. Add `npm run smoke:e2e` script. It may be backend-only if browser automation is unavailable, but it must prove the persisted mock flow:

- Create text document.
- Run mock extraction.
- Fetch extraction run.
- Fetch shipment record.
- Apply correction.
- Run checklist.
- Attempt blocked export for bad data.
- Generate allowed export for valid data.
- Assert audit logs exist.

4. Optional but preferred: add Playwright browser smoke test after local dev server is available.

Acceptance gates:

```powershell
npm run test
npm run smoke:e2e
```

The final test output should be pasted into `PROJECT_LOG.md`.

### Phase 8 - Documentation, Cleanup, and Final Self-Review

Owner: Agent F

Tasks:

1. Update README with true commands:

- Root install.
- Root dev.
- Backend/frontend separate commands.
- Test commands.
- Mock mode.
- Supabase production mode.
- GLM credential requirements.
- Sample fixture usage.

2. Update `.env.example` files to match real env behavior.
3. Document known limitations honestly:

- Real GLM API may need final API-shape patch.
- Excel binary parsing may be limited if not implemented.
- No auth in v1.
- Local memory mode is not durable.

4. Remove debug-only root files if safe:

- `backend/debug_test.ts`
- `backend/test_debug*.ts`
- stray `nul` file

Do not remove anything unless it is confirmed unused and not needed by tests.

5. Run final self-review:

- Compare implementation against every acceptance criterion.
- Confirm no frontend path calls a missing backend route.
- Confirm no backend route returns HTML errors for API requests.
- Confirm no claim in README contradicts tested behavior.
- Confirm `PROJECT_LOG.md` has final evidence.

Acceptance gates:

```powershell
npm run build
npm run test
npm run smoke:e2e
git status --short
```

## 10. Parallelization Plan

### Wave 1

Parallel:

- Agent A: root runtime and contract.
- Agent B: storage adapter design.
- Agent C: evidence shape and normalization design.

Do not let Agent D start deep frontend changes until Agent A finalizes route names and response envelope.

### Wave 2

Parallel:

- Agent B: implement routes and persistence.
- Agent C: implement extraction normalization, validation, export gates.
- Agent E: start backend route test scaffolding.

Agent E should write tests against the canonical contract, even before all tests pass.

### Wave 3

Parallel:

- Agent D: update frontend API/types and screens.
- Agent E: frontend tests and smoke tests.
- Agent F: README updates based on implemented behavior.

### Wave 4

Serial:

1. Run full verification.
2. Fix integration failures.
3. Run final self-review.
4. Prepare commit only after human approval.

## 11. Agent Handoff Packet Template

Every agent must report using this exact template:

````markdown
## Agent Handoff: <Agent Name>

### Scope Completed
- ...

### Files Changed
- `path/to/file`

### Commands Run
```powershell
command
```

### Results
- Passed:
- Failed:

### Contract Notes
- API routes added/changed:
- Data shapes changed:
- Env vars added/changed:

### Risks / Follow-Ups
- ...

### Ready For
- Next agent:
- Next phase:
````

## 12. File Ownership Guide

Avoid concurrent edits to the same file unless orchestrator serializes changes.

| Path | Primary Owner | Secondary Reviewer |
|---|---|---|
| `package.json` | Agent A | Agent E |
| `.env.example` | Agent A | Agent F |
| `backend/src/db/*` | Agent B | Agent E |
| `backend/src/routes/*` | Agent B | Agent A |
| `backend/src/services/audit/*` | Agent B | Agent E |
| `backend/src/services/ai/*` | Agent C | Agent E |
| `backend/src/services/validation/*` | Agent C | Agent E |
| `backend/src/services/export/*` | Agent C | Agent E |
| `frontend/src/lib/api.ts` | Agent D | Agent A |
| `frontend/src/lib/types.ts` | Agent D | Agent A |
| `frontend/src/routes/*` | Agent D | Agent E |
| `frontend/src/components/*` | Agent D | Agent E |
| `backend/tests/*` | Agent E | Agent B/C |
| `frontend/src/**/*.test.*` | Agent E | Agent D |
| `README.md` | Agent F | Orchestrator |
| `PROJECT_LOG.md` | Orchestrator | Agent F |

## 13. Specific Fix Checklist From Audit

Use this as a traceability matrix.

| Audit Finding | Fix Phase | Done Evidence |
|---|---:|---|
| Root npm commands fail | 1 | Root `npm install`, `npm run build`, `npm run test` pass |
| Frontend calls `/documents/upload`, backend has `/documents` | 3, 6 | Route tests and frontend API tests pass |
| Frontend expects `success`, backend returns bare data | 3, 6 | All API responses use envelope |
| Extraction frontend sends `document_id`, backend expects `documentId` | 3, 6 | Contract tests pass |
| Checklist/export frontend sends IDs, backend expects raw data | 3, 5, 6 | Persisted checklist/export flow passes |
| Evaluations paths mismatch | 3, 6 | Evaluation route tests pass |
| No mock persistence without Supabase | 2 | Memory storage integration test passes |
| Audit logs are in-memory only | 2 | Audit repository test passes |
| Corrections are in-memory only and do not update shipment records | 2, 5 | Correction integration test passes |
| Binary upload decoded as UTF-8 | 4 | Binary upload test proves file metadata/path stored |
| GLM OCR file handling placeholder | 4 | Real mode isolated with clear adapter behavior |
| Evidence shape mismatch | 4, 6 | Review evidence test passes |
| Invalid JSON does not retry once | 4, 5 | Invalid JSON retry test passes |
| Conflict detector output discarded | 5 | BL/container conflict blocking tests pass |
| Frontend test script fails | 7 | `cd frontend; npm run test` passes |
| README claims do not match runtime | 8 | README reviewed against commands |

## 14. Minimum Test Matrix

### Backend Unit Tests

- Shipment schema accepts valid canonical shipment.
- Shipment schema rejects invalid field types.
- Business rules enforce every blocking/warning rule.
- Numeric consistency handles tolerance.
- Conflict detector handles invoice, BL, and container conflicts.
- CSV safety handles `=`, `+`, `-`, `@`, tab, carriage return, quotes, commas, and newlines.
- Evaluation metrics calculate field accuracy, JSON validity, critical field recall, and human correction rate.

### Backend Integration Tests

- Text document create/list/get.
- Multipart text document create.
- Binary document metadata create.
- Extraction run from stored document using mock provider.
- Extraction creates shipment record.
- Extraction invalid JSON retry/failure path.
- Checklist creates persisted checklist run.
- Correction updates shipment record and saves correction row.
- Export blocked when checklist blocks.
- Export generated when checklist allows.
- Audit log has expected action sequence.
- Evaluation example/run persists.

### Frontend Tests

- API client uses correct paths and payloads.
- Upload screen handles paste path.
- Review screen renders evidence and missing fields.
- Corrections screen sends corrected data and unavailable fields.
- Checklist screen disables export when not ready.
- Checklist screen enables export when ready.
- Evaluations screen creates example and runs metrics.

### Smoke / E2E Tests

One command should prove the happy path:

```powershell
npm run smoke:e2e
```

Expected output should include:

- Created document ID.
- Created extraction run ID.
- Created shipment record ID.
- Created correction ID.
- Created checklist run ID.
- Blocked export result for invalid data.
- Generated export ID for valid data.
- Audit action count.

## 15. Implementation Notes and Guardrails

### Do Not Store Secrets In Browser Local Storage

The current settings screen stores `glm_api_key` in `localStorage`. Prefer server-side env configuration. The frontend may show key status, but should not persist service credentials in the browser.

If the team keeps browser-local keys for v1, document it as a security limitation and do not call it production-ready.

### Do Not Let Mock Mode Hide Broken Persistence

Mock AI can produce fake extraction output, but documents, runs, corrections, checklists, exports, and audit logs still need real storage through the memory adapter.

### Do Not Let Tests Only Cover Pure Functions

The backend already has useful service tests. The missing proof is route and workflow integration. Add tests at the boundary where frontend and backend meet.

### Do Not Treat README As Evidence

README statements are only valid after commands prove them.

### Keep Supabase Optional In Development, Required In Production

Development should work with memory storage. Production should not start with fake placeholder credentials.

## 16. Suggested Orchestrator Prompts

Use these prompts as task assignments.

### Prompt For Agent A

```text
You are Agent A, Contract and Root Runtime Lead.
Read docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md Sections 2, 5, 6, and 13.
Fix root npm workspace/runtime setup and define the canonical API response contract.
Do not touch frontend screens or persistence internals except for contract types if needed.
Run root install/build checks and return the handoff packet.
```

### Prompt For Agent B

```text
You are Agent B, Backend Persistence and Routes Lead.
Read docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md Sections 4, 5, 6, 8, and 13.
Implement memory/supabase storage adapters and repair backend routes to the canonical API contract.
Persist all entities and audit logs through the adapter.
Run backend build/tests and return the handoff packet.
```

### Prompt For Agent C

```text
You are Agent C, Extraction, Validation, and Export Lead.
Read docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md Sections 7, 14, and 15.
Fix extraction normalization, evidence shape, invalid JSON retry, business rules, conflict handling, corrections behavior, and CSV export gates.
Do not alter frontend UI.
Run backend tests and return the handoff packet.
```

### Prompt For Agent D

```text
You are Agent D, Frontend Product Flow Lead.
Read docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md Sections 6, 7, and 9 Phase 6.
Update frontend API/types and screens so the user can complete upload, review, correction, checklist, and export against the repaired backend.
Run frontend build/tests and return the handoff packet.
```

### Prompt For Agent E

```text
You are Agent E, Test and Verification Lead.
Read docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md Sections 2, 10, 13, and 14.
Add backend integration tests, frontend tests, and a smoke:e2e command that proves the mock document workflow end-to-end.
Do not relax assertions to make tests pass. Tests should enforce the requirements.
Run root test commands and return the handoff packet.
```

### Prompt For Agent F

```text
You are Agent F, Documentation and Final Audit Lead.
Read docs/ANTIGRAVITY_MULTI_AGENT_REPAIR_PLAN.md Sections 2, 8, and 15.
Update README, env docs, known limitations, and PROJECT_LOG.md based only on verified behavior.
Run the final command checklist or cite the latest passing outputs from Agent E.
Return the final self-review handoff packet.
```

## 17. Final Go / No-Go Checklist

The orchestrator should answer every line with `PASS`, `FAIL`, or `NOT VERIFIED`.

| Check | Status |
|---|---|
| Root `npm install` works | |
| Root `npm run dev` starts backend and frontend | |
| Root `npm run build` passes | |
| Root `npm run test` passes | |
| Backend build passes | |
| Backend tests pass | |
| Frontend build passes | |
| Frontend tests pass | |
| Mock document upload/paste works without Supabase | |
| Extraction run persists | |
| Shipment record persists | |
| Review screen renders evidence | |
| Correction updates shipment record | |
| Correction audit log persists | |
| Checklist run persists | |
| Blocking checklist disables export | |
| Passing checklist allows CSV preview | |
| Passing checklist allows CSV generation | |
| Export attempt audit persists | |
| Evaluation example/run persists | |
| README commands are accurate | |
| `.env.example` is accurate | |
| No browser API call targets a missing backend route | |
| No API endpoint returns default HTML errors | |
| No secrets are stored in browser localStorage unless documented as a limitation | |

Release recommendation:

- If any P0/P1 line fails: no-go.
- If only documented production limitations remain and all mock acceptance gates pass: go for v1 audit handoff.

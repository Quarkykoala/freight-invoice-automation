# Freight & Customs Invoice Automation

A production-ready web application for processing import/export freight documents (invoices, packing lists, Bills of Lading, NOA documents, master files, and shipment emails). Extracts structured data, validates deterministically, generates export-readiness checklists, and produces Canopus-ready CSV files.

## Core Philosophy

- **AI extracts** — GLM-OCR for layout/tables, GLM-5.1 for structured JSON
- **Code validates** — Zod schemas + deterministic business rules
- **Human approves** — Review and correction UI before any export
- **System audits** — Every action logged to audit tables
- **No hallucinated data** silently enters export output
- **No irreversible actions** without human review

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS |
| Backend | Node.js, Express, TypeScript, Zod |
| Database | Supabase Postgres |
| AI | GLM-OCR (layout/tables), GLM-5.1 (structured extraction) |
| Testing | Vitest |

## Application Flow

1. **Upload** — PDF, image, Excel, text, or pasted email/OCR content
2. **Extract** — GLM-OCR → GLM-5.1 → structured shipment JSON
3. **Validate** — Zod schema + deterministic business rules
4. **Review** — Human reviews extracted fields, confidence, evidence, risk flags
5. **Correct** — Human edits fields, marks absent data, adds notes
6. **Checklist** — Export-readiness checklist with pass/fail/warning status
7. **Export** — Canopus-ready CSV generated only when all gates pass

## Quick Start

### Prerequisites

- Node.js 18+
- npm 9+

### Installation

Install all backend and frontend dependencies directly from the root folder:

```bash
# Clone and navigate
cd import_checklist

# Install all dependencies (leveraging npm workspaces)
npm install
```

### Workspaces Configuration & Monorepo Structure

This project is configured as an **NPM Workspaces** monorepo to coordinate dependencies, linting, builds, and test runner tasks efficiently from the repository root:
- **Root Workspace (`import_checklist/`)**: Controls the master tasks orchestration, monorepo dev scripts, full end-to-end (E2E) smoke test orchestrations, and integration/playwright configuration.
- **Backend Workspace (`import_checklist/backend`)**: Standard Node.js & Express server built in TypeScript. Implements the dynamic dual-driver persistence engine (`MemoryStorage` vs `Supabase`), GLM OCR/JSON extraction providers, and business-rules validation engine. It runs on port `3001` by default in development mode.
- **Frontend Workspace (`import_checklist/frontend`)**: React application powered by Vite, Tailwind CSS, and TypeScript. Provides an intuitive human-in-the-loop review dashboard, interactive correction fields, checklist gates, and CSV export previews.

### Environment Variables

Copy the example file at the root and fill in your values:

```bash
cp .env.example .env
```

| Variable | Required | Description |
|---|---|---|
| `STORAGE_DRIVER` | No | Storage driver selector: `memory`, `supabase`, or `auto` (default: `auto`) |
| `GLM_API_KEY` | Yes (for real AI) | GLM API key for OCR and extraction |
| `GLM_BASE_URL` | Yes (for real AI) | GLM API base URL |
| `GLM_OCR_MODEL` | No | OCR model name (default: `glm-ocr`) |
| `GLM_EXTRACTION_MODEL` | No | Extraction model name (default: `glm-5.1`) |
| `SUPABASE_URL` | Yes (for production) | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes (for production) | Supabase service role key |
| `PORT` | No | Port for the backend server (default: `3001`) |
| `NODE_ENV` | No | `development` or `production` |
| `MAX_FILE_SIZE_MB` | No | Max upload size in MB (default: 50) |
| `ETA_NEAR_DAYS` | No | Days before ETA to trigger warning (default: 3) |

> **Architecture Spotlight: Storage Persistence & AI Mocking**
> 
> *   **Dynamic Dual-Driver Storage Adapter**: To facilitate seamless transitions between local testing and production, the backend features a unified storage adapter layer (`dbStorage`) that implements a common `IStorage` interface.
>     *   `STORAGE_DRIVER=supabase`: Directs all persistence operations to Supabase Postgres. Requires real connection credentials.
>     *   `STORAGE_DRIVER=memory`: Holds all documents, shipment records, extraction logs, checklist runs, corrections, exports, and audit trails in-memory. Data is persisted within the process life cycle—ideal for zero-setup local dev and vitest suites.
>     *   `STORAGE_DRIVER=auto` (Default): The engine automatically inspects connection strings. If Supabase keys are empty or set to placeholders, it seamlessly falls back to the in-memory driver.
> *   **Credentials-Free Mock AI Provider**: If no `GLM_API_KEY` is provided, the API transparently boots using the Mock AI Provider. It produces realistic JSON payloads based on mock scenarios, simulating real extraction results with high structural accuracy.
>     *   `complete_valid`: Perfect happy path with all mandatory fields and flawless numerical consistency.
>     *   `missing_critical`: Simulates incomplete scans or missing invoice details, triggering high-severity blocking checklist gates.
>     *   `numeric_mismatch`: Line item math conflicts with invoice totals, simulating calculation discrepancies.
>     *   `low_confidence`: Simulates low-quality OCR inputs to trigger mandatory human-in-the-loop review.
>     *   `conflicting`: Generates conflicting container or BL values to test conflict resolution workflows.
> *   **Local Port Alignment (PORT=3001)**: The backend API boots on `PORT=3001` by default in development (`http://localhost:3001/api`), and Vite proxies API requests to this target cleanly, preserving cookie/session isolation. Check the health dashboard at `http://localhost:3001/health`.
> *   **Strict Server-Side Secrets**: Sensitive credentials (e.g., API keys and DB secrets) are managed strictly server-side inside Express configurations. The frontend has no access to `localStorage` key injections or environment leakage.

### Running the App

Start both backend and frontend servers concurrently:

```bash
npm run dev
```

- **Frontend**: http://localhost:5173
- **Backend (API)**: http://localhost:3001/api
- **Health check**: http://localhost:3001/health

### Running Tests

Execute automated Vitest suites for both the backend and frontend:

```bash
# Run all workspace tests (backend unit tests + frontend client logic tests)
npm run test

# Run backend tests only
npm run test:backend

# Run frontend tests only
npm run test:frontend
```

### Running End-to-End Smoke Test

Run the full pipeline smoke test verifying the complete happy path:

```bash
npm run smoke:e2e
```

### Building for Production

Compile both frontend and backend typescript builds:

```bash
npm run build
```

## Project Structure

```
import_checklist/
├── .env.example              # Environment variable template
├── README.md                 # This file
├── backend/
│   ├── src/
│   │   ├── app.ts            # Express app setup
│   │   ├── server.ts         # Server entry point
│   │   ├── config/
│   │   │   └── env.ts        # Environment validation
│   │   ├── db/
│   │   │   ├── schema.sql    # Database schema
│   │   │   └── supabaseClient.ts
│   │   ├── routes/
│   │   │   ├── documents.ts
│   │   │   ├── extraction.ts
│   │   │   ├── checklist.ts
│   │   │   ├── corrections.ts
│   │   │   ├── export.ts
│   │   │   └── evaluations.ts
│   │   ├── services/
│   │   │   ├── ai/
│   │   │   │   ├── providers/
│   │   │   │   │   ├── glmOcrProvider.ts
│   │   │   │   │   ├── glm51Provider.ts
│   │   │   │   │   └── mockProvider.ts
│   │   │   │   ├── extractionOrchestrator.ts
│   │   │   │   └── prompts.ts
│   │   │   ├── validation/
│   │   │   │   ├── shipmentSchema.ts
│   │   │   │   ├── businessRules.ts
│   │   │   │   ├── checklistEngine.ts
│   │   │   │   ├── conflictDetector.ts
│   │   │   │   └── numericConsistency.ts
│   │   │   ├── export/
│   │   │   │   ├── canopusCsvGenerator.ts
│   │   │   │   └── csvSafety.ts
│   │   │   ├── corrections/
│   │   │   │   └── correctionService.ts
│   │   │   ├── audit/
│   │   │   │   └── auditLogger.ts
│   │   │   └── evaluation/
│   │   │       ├── evalRunner.ts
│   │   │       └── metrics.ts
│   │   └── tests/
│   │       ├── validation.test.ts
│   │       ├── checklist.test.ts
│   │       ├── csvExport.test.ts
│   │       ├── extractionMock.test.ts
│   │       └── numericConsistency.test.ts
│   └── fixtures/
│       ├── sample_invoice_text.txt
│       ├── sample_packing_list_text.txt
│       ├── sample_bl_text.txt
│       ├── sample_noa_text.txt
│       ├── expected_outputs/
│       │   └── sample_invoice_expected.json
│       └── evaluation_examples.json
│   └── package.json
└── frontend/
    ├── src/
    │   ├── main.tsx
    │   ├── App.tsx
    │   ├── routes/
    │   │   ├── Dashboard.tsx
    │   │   ├── Upload.tsx
    │   │   ├── Review.tsx
    │   │   ├── Checklist.tsx
    │   │   ├── Corrections.tsx
    │   │   ├── Evaluations.tsx
    │   │   └── Settings.tsx
    │   ├── components/
    │   │   ├── FieldReviewTable.tsx
    │   │   ├── LineItemsEditor.tsx
    │   │   ├── ChecklistPanel.tsx
    │   │   ├── RiskFlagsPanel.tsx
    │   │   ├── MissingFieldsPanel.tsx
    │   │   ├── EvidenceViewer.tsx
    │   │   ├── CsvPreview.tsx
    │   │   └── StatusBadge.tsx
    │   └── lib/
    │       ├── api.ts
    │       ├── types.ts
    │       └── formatters.ts
    └── package.json
```

## API Endpoints

All API endpoints strictly accept and return a standard JSON envelope: `{ success: boolean, data?: T, error?: string, message?: string }`. Zero HTML trace screens are served.

### Documents
- `POST /api/documents` — Upload a document or create pasted text
- `GET /api/documents` — List documents with pagination
- `GET /api/documents/:id` — Get document details
- `DELETE /api/documents/:id` — Delete document and associated records (cascaded)
- `GET /api/documents/:id/extraction-runs` — Get extraction run history for document

### Extraction
- `POST /api/extraction/run` — Orchestrate AI extraction run on a document
- `GET /api/extraction/runs/:id` — Retrieve details of a specific extraction run

### Shipments
- `GET /api/shipment-records/:id` — Get shipment record details (flattens `current_data`)
- `GET /api/shipment-records/:id/checklist-runs` — List checklist runs for shipment record
- `GET /api/shipment-records/:id/corrections` — List human corrections applied to shipment record
- `GET /api/shipment-records/:id/exports` — List export files generated for shipment record
- `POST /api/shipment-records/:id/corrections` — Submit a human correction to shipment record

### Checklist
- `POST /api/checklist/run` — Run deterministic checklist validation engine
- `GET /api/checklist/runs/:id` — Get a specific checklist validation run's metrics

### Export
- `POST /api/export/generate` — Generate Canopus-ready CSV export file (fails if blocking errors are present)
- `GET /api/export/preview` — Preview Canopus CSV structure
- `GET /api/export/:exportId/download` — Download export file as raw CSV attachment

### Evaluations
- `POST /api/evaluations/examples` — Add an evaluation golden example
- `GET /api/evaluations/examples` — List all evaluation examples
- `POST /api/evaluations/run/:exampleId` — Run evaluation metrics against a golden example
- `GET /api/evaluations/examples/:exampleId/runs` — Get run history for an evaluation example
- `GET /api/evaluations/runs/:id` — Get metrics of a specific evaluation run

## Business Rules

| # | Rule | Severity |
|---|---|---|
| 1 | Missing invoice number | Blocking |
| 2 | Missing BL number | Blocking |
| 3 | Missing container number | Blocking |
| 4 | Missing invoice total | Blocking |
| 5 | Missing currency | Blocking |
| 6 | Missing supplier/importer/consignee | Blocking/High |
| 7 | Missing HS code on line item | Blocking (configurable) |
| 8 | Quantity × unit price ≠ line amount | Warning/Block |
| 9 | Sum of line amounts ≠ invoice total | Blocking |
| 10 | Conflicting invoice totals | Blocking |
| 11 | Conflicting BL/container numbers | Blocking |
| 12 | Unknown document type | Blocking |
| 13 | ETA missing | Warning |
| 14 | ETA within threshold | Warning/High |
| 15 | Free days missing on NOA | Warning/High |
| 16 | Low OCR confidence | Human review |
| 17 | Invalid JSON from model | Retry → Human review |
| 21 | Canopus CSV disabled with blocking errors | Safety gate |

## Risk Flags

`eta_near`, `eta_missing`, `free_days_missing`, `last_free_day_missing`, `container_number_missing`, `BL_number_missing`, `invoice_number_missing`, `invoice_value_missing`, `currency_missing`, `HS_code_missing`, `multiple_containers_detected`, `multiple_invoices_detected`, `conflicting_dates`, `conflicting_container_numbers`, `conflicting_invoice_values`, `low_ocr_quality`, `missing_mandatory_customs_field`, `possible_duplicate_document`, `charges_unclear`, `demurrage_or_detention_risk`, `human_review_required`

## Checklist Categories

1. Document identity
2. Invoice details
3. Supplier/importer/consignee details
4. BL/container details
5. Vessel/voyage/port details
6. Line items
7. HS-code readiness
8. Quantity/price/currency consistency
9. Weight/package consistency
10. Country of origin/incoterm
11. ETA/free-days/demurrage risk
12. Canopus export readiness

## v1 Target & Limitations

This application is built as an **acceptance-ready v1 application with a production-oriented architecture**. It is optimized for structural correctness, canonical contract validation, robust persistence interfaces, and local credentials-free evaluation mock runs.

### Known Limitations (v1)
- **No authentication** — v1 assumes deployment in a trusted internal container or private network.
- **Single-user** — No team coordination or multi-tenant workspaces yet.
- **Mock AI OCR by default** — Local mock provider is highly structured; live extraction requires configuring a GLM API Key.
- **Polling progress** — No live WebSocket notifications. Polling is used on dashboard views.
- **No document deduplication** — Duplicate detection flags potential errors but doesn't block upload.

## What's Needed for Production (Future Phases)

Real, final production-readiness will require the following additional steps before live deployment:
1. **Supabase Verification** — Deploy a live database on Supabase.com and execute the schema at `backend/src/db/schema.sql`.
2. **GLM OCR Integration** — Procure active GLM credentials, verify the live layout/table extraction, and analyze real Canopus custom fields.
3. **Security & Authentication** — Introduce JWT, OAuth, or cookie-based session verification middleware to all API paths.
4. **Rate Limiting** — Install API rate-limit protections (such as `express-rate-limit`).
5. **Monitoring & Logging** — Wire up a production logger (e.g. `winston` or `pino`) and link an error-tracking system (e.g. Sentry).

## License

Private — Internal use only.

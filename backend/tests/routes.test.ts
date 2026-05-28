import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import app from '../src/app';
import type { Server } from 'http';
import fs from 'node:fs';
import { dbStorage } from '../src/db/storageAdapter';
import { createTestShipment } from './testFixtures';

describe('API Route Integration Tests', () => {
  let server: Server;
  let port: number;
  let baseUrl: string;

  beforeAll(async () => {
    // Clear storage for fresh tests
    await dbStorage.clearAll();

    // Start server on a dynamic port
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          port = addr.port;
          baseUrl = `http://localhost:${port}/api`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    // Shutdown server
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('should return 404 JSON for unsupported /api/* routes and never default HTML', async () => {
    const res = await fetch(`${baseUrl}/invalid-route`);
    expect(res.status).toBe(404);
    const body = await res.json() as any;
    expect(body.success).toBe(false);
    expect(body.error).toBe('Not found');
    expect(body.message).toContain('does not exist');
  });

  it('should run full happy path end-to-end', async () => {
    // 1. Create a Document
    const createDocRes = await fetch(`${baseUrl}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'test_invoice.txt',
        source_type: 'text',
        raw_text: 'Invoice INV-987654 Supplier: Global Freight Logistics. Buyer: Importers Inc. MBL: MBL9999. Container: CN1, CN2. Voyage: V100. Gross Weight: 25000. Free Days: 14.'
      })
    });

    expect(createDocRes.status).toBe(201);
    const docData = await createDocRes.json() as any;
    expect(docData.success).toBe(true);
    expect(docData.data.id).toBeDefined();
    const docId = docData.data.id;

    // 2. Run Extraction (mock scenario complete_valid)
    const runExtractRes = await fetch(`${baseUrl}/extraction/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: docId,
        options: {
          useMock: true,
          scenario: 'complete_valid'
        }
      })
    });

    expect(runExtractRes.status).toBe(200);
    const extractData = await runExtractRes.json() as any;
    expect(extractData.success).toBe(true);
    expect(extractData.data.extractionRun).toBeDefined();
    expect(extractData.data.shipmentRecord).toBeDefined();
    
    const shipmentRecordId = extractData.data.shipmentRecord.id;
    const extractionRunId = extractData.data.extractionRun.id;

    // 3. Retrieve Shipment Record via route
    const getShipmentRes = await fetch(`${baseUrl}/shipment-records/${shipmentRecordId}`);
    expect(getShipmentRes.status).toBe(200);
    const shipmentData = await getShipmentRes.json() as any;
    expect(shipmentData.success).toBe(true);
    expect(shipmentData.data.id).toBe(shipmentRecordId);

    // 4. Apply Human Correction
    const correctedPayload = {
      invoice_number: 'INV-CORRECTED-999',
      line_items: [
        {
          item_description: 'Containers Shipping Charge',
          HS_code: '8409.91',
          quantity: 2,
          unit: 'units',
          unit_price: 2500,
          amount: 5000,
          currency: 'USD',
          origin_country: 'US'
        }
      ]
    };

    const correctionRes = await fetch(`${baseUrl}/shipment-records/${shipmentRecordId}/corrections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        corrected_data: correctedPayload,
        correction_notes: 'Adjusted invoice number and added one line item to pass validation rules',
        unavailable_fields: [],
        failure_type: 'human_correction'
      })
    });

    expect(correctionRes.status).toBe(200);
    const correctionData = await correctionRes.json() as any;
    expect(correctionData.success).toBe(true);
    expect(correctionData.data.shipmentRecord.current_data.invoice_number).toBe('INV-CORRECTED-999');

    // 5. Run Checklist Validation
    const checklistRes = await fetch(`${baseUrl}/checklist/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shipmentRecordId: shipmentRecordId
      })
    });

    expect(checklistRes.status).toBe(200);
    const checklistData = await checklistRes.json() as any;
    expect(checklistData.success).toBe(true);
    expect(checklistData.data.id).toBeDefined();
    
    const checklistRunId = checklistData.data.id;

    // 6. Preview CSV Export
    const previewRes = await fetch(`${baseUrl}/export/preview?shipmentRecordId=${shipmentRecordId}&checklistRunId=${checklistRunId}`);
    expect(previewRes.status).toBe(200);
    const previewData = await previewRes.json() as any;
    expect(previewData.success).toBe(true);
    expect(previewData.data.csv_preview).toBeDefined();

    // 7. Generate CSV Export file
    const exportRes = await fetch(`${baseUrl}/export/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shipmentRecordId,
        checklistRunId,
        exportType: 'canopus_csv'
      })
    });

    expect(exportRes.status).toBe(200);
    const exportData = await exportRes.json() as any;
    expect(exportData.success).toBe(true);
    expect(exportData.data.id).toBeDefined();
    const exportId = exportData.data.id;

    // 8. Download CSV Export
    const downloadRes = await fetch(`${baseUrl}/export/${exportId}/download`);
    expect(downloadRes.status).toBe(200);
    const csvContent = await downloadRes.text();
    expect(csvContent).toContain('INV-CORRECTED-999');

    // Ensure CSV safety features: injection attempts blocked
    expect(csvContent).not.toContain('=cmd');
  });

  it('should run checklist validation using documentId in place of shipmentRecordId and strictly associate with shipmentRecordId without writing documentId', async () => {
    // 1. Create a Document
    const createDocRes = await fetch(`${baseUrl}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'corruption_test.txt',
        source_type: 'text',
        raw_text: 'Invoice INV-CORRUPT Supplier: Supplier A. Buyer: Buyer B. MBL: MBL8888. Container: C1. Voyage: V200. Gross Weight: 1000. Free Days: 7.'
      })
    });
    const docData = await createDocRes.json() as any;
    const docId = docData.data.id;

    // 2. Run Extraction to get shipment record
    const runExtractRes = await fetch(`${baseUrl}/extraction/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: docId,
        options: {
          useMock: true,
          scenario: 'complete_valid'
        }
      })
    });
    const extractData = await runExtractRes.json() as any;
    const shipmentRecordId = extractData.data.shipmentRecord.id;

    // Verify documentId and shipmentRecordId are distinct
    expect(docId).not.toBe(shipmentRecordId);

    // 3. Post to run checklist using the document ID instead of shipmentRecordId
    const checklistRes = await fetch(`${baseUrl}/checklist/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shipmentRecordId: docId // Corrupted parameter passing
      })
    });

    expect(checklistRes.status).toBe(200);
    const checklistData = await checklistRes.json() as any;
    expect(checklistData.success).toBe(true);

    // Assert that checklist run associates strictly with the actual shipmentRecordId
    expect(checklistData.data.shipment_record_id).toBe(shipmentRecordId);
    expect(checklistData.data.shipment_record_id).not.toBe(docId);
  });

  it('should return 404 for GET /shipment-records/:id with a document ID', async () => {
    // 1. Create a Document and shipment
    const createDocRes = await fetch(`${baseUrl}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'not_found_test.txt',
        source_type: 'text',
        raw_text: 'Invoice INV-NF Supplier: Supplier A. Buyer: Buyer B.'
      })
    });
    const docData = await createDocRes.json() as any;
    const docId = docData.data.id;

    const runExtractRes = await fetch(`${baseUrl}/extraction/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: docId,
        options: {
          useMock: true,
          scenario: 'complete_valid'
        }
      })
    });
    const extractData = await runExtractRes.json() as any;
    const shipmentRecordId = extractData.data.shipmentRecord.id;

    // 2. Fetch using document ID - should be 404
    const getShipmentByDocId = await fetch(`${baseUrl}/shipment-records/${docId}`);
    expect(getShipmentByDocId.status).toBe(404);

    // 3. Fetch using shipment record ID - should be 200
    const getShipmentByActualId = await fetch(`${baseUrl}/shipment-records/${shipmentRecordId}`);
    expect(getShipmentByActualId.status).toBe(200);
  });

  it('should fail export preview with document ID and succeed only with shipment record ID', async () => {
    // 1. Create a Document, shipment and checklist run
    const createDocRes = await fetch(`${baseUrl}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'preview_test.txt',
        source_type: 'text',
        raw_text: 'Invoice INV-PREV Supplier: Supplier A. Buyer: Buyer B. MBL: MBL777. Container: C1. Gross Weight: 5000. Free Days: 14.'
      })
    });
    const docData = await createDocRes.json() as any;
    const docId = docData.data.id;

    const runExtractRes = await fetch(`${baseUrl}/extraction/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: docId,
        options: {
          useMock: true,
          scenario: 'complete_valid'
        }
      })
    });
    const extractData = await runExtractRes.json() as any;
    const shipmentRecordId = extractData.data.shipmentRecord.id;

    const checklistRes = await fetch(`${baseUrl}/checklist/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shipmentRecordId })
    });
    const checklistData = await checklistRes.json() as any;
    const checklistRunId = checklistData.data.id;

    // 2. Export preview with document ID in place of shipmentRecordId - should fail (404)
    const previewWithDocId = await fetch(
      `${baseUrl}/export/preview?shipmentRecordId=${docId}&checklistRunId=${checklistRunId}`
    );
    expect(previewWithDocId.status).toBe(404);

    // 3. Export preview with actual shipmentRecordId - should succeed (200)
    const previewWithActualId = await fetch(
      `${baseUrl}/export/preview?shipmentRecordId=${shipmentRecordId}&checklistRunId=${checklistRunId}`
    );
    expect(previewWithActualId.status).toBe(200);
    const previewBody = await previewWithActualId.json() as any;
    expect(previewBody.success).toBe(true);
    expect(previewBody.data.csv_preview).toBeDefined();
  });

  it('should assert that GET /api/settings/status returns configuration booleans and model names but never secrets', async () => {
    const res = await fetch(`${baseUrl}/settings/status`);
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    
    expect(body.success).toBe(true);
    expect(body.data).toBeDefined();
    
    // Assert status contains booleans and model names
    expect(typeof body.data.glm_api_key_configured).toBe('boolean');
    expect(typeof body.data.supabase_configured).toBe('boolean');
    expect(typeof body.data.ocr_model).toBe('string');
    expect(typeof body.data.extraction_model).toBe('string');
    
    // Assert status NEVER exposes secret values or structural keys
    const bodyStr = JSON.stringify(body);
    expect(bodyStr).not.toContain('placeholder-key');
    expect(body.data.glm_api_key).toBeUndefined();
    expect(body.data.supabase_service_role_key).toBeUndefined();
  });

  it('should persist binary upload metadata and a retrievable local file path', async () => {
    const formData = new FormData();
    const fakePdf = new Blob([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34])], {
      type: 'application/pdf'
    });
    formData.append('file', fakePdf, 'audit-binary.pdf');
    formData.append('document_type', 'invoice');

    const res = await fetch(`${baseUrl}/documents`, {
      method: 'POST',
      body: formData
    });

    expect(res.status).toBe(201);
    const body = await res.json() as any;
    expect(body.success).toBe(true);
    expect(body.data.source_type).toBe('pdf');
    expect(body.data.raw_text).toBeNull();
    expect(body.data.mime_type).toBe('application/pdf');
    expect(body.data.file_size).toBe(8);
    expect(body.data.file_path).toEqual(expect.any(String));
    expect(fs.existsSync(body.data.file_path)).toBe(true);

    fs.rmSync(body.data.file_path, { force: true });
  });

  it('should run evaluation without explicit modelOutput by using mock extraction output', async () => {
    const expected = createTestShipment();
    const createRes = await fetch(`${baseUrl}/evaluations/examples`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'No explicit model output evaluation',
        input_text: 'Invoice INV-EVAL Supplier: Supplier Co. BL: BL-001 Container: CONT-001.',
        expected_output: expected,
        tags: ['route-test']
      })
    });

    expect(createRes.status).toBe(201);
    const createBody = await createRes.json() as any;

    const runRes = await fetch(`${baseUrl}/evaluations/run/${createBody.data.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });

    expect(runRes.status).toBe(200);
    const runBody = await runRes.json() as any;
    expect(runBody.success).toBe(true);
    expect(runBody.data.modelOutput).toBeDefined();
    expect(runBody.data.metrics.overall_score).toEqual(expect.any(Number));
  });
});

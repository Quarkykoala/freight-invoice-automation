/**
 * End-to-end smoke verification pipeline testing the entire mock path
 * and asserting the complete audit trail logs through the dbStorage adapter.
 */
import app from '../src/app';
import { dbStorage } from '../src/db/storageAdapter';

async function runSmokeTest() {
  console.log('=== STARTING END-TO-END PIPELINE SMOKE TEST ===');
  
  // Clear any existing storage
  await dbStorage.clearAll();

  // Start Express on a dynamic port
  const server = app.listen(0);
  const port = (server.address() as any).port;
  const baseUrl = `http://localhost:${port}/api`;

  try {
    // 1. Upload/Paste document
    console.log('Step 1: Pasting document text content...');
    const docRes = await fetch(`${baseUrl}/documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'invoice-e2e-smoke.txt',
        source_type: 'text',
        raw_text: 'Carrier: Maersk. Voyage: V-505. ETA: 2026-06-15. Invoice Number: INV-E2E-SMOKE. Total Price: 8000 USD.'
      })
    });
    
    if (!docRes.ok) throw new Error(`Document upload failed: ${docRes.statusText}`);
    const docData = await docRes.json() as any;
    const documentId = docData.data.id;
    console.log(`Document created successfully. ID: ${documentId}`);

    // 2. Trigger Extraction (mock scenario complete_valid)
    console.log('Step 2: Triggering mock extraction run...');
    const extractRes = await fetch(`${baseUrl}/extraction/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId,
        options: { useMock: true, scenario: 'complete_valid' }
      })
    });

    if (!extractRes.ok) throw new Error(`Extraction failed: ${extractRes.statusText}`);
    const extractData = await extractRes.json() as any;
    const shipmentRecordId = extractData.data.shipmentRecord.id;
    const extractionRunId = extractData.data.extractionRun.id;
    console.log(`Extraction run complete. Record ID: ${shipmentRecordId}, Run ID: ${extractionRunId}`);

    // 3. Make Human Correction (ensures pass of checklist rules)
    console.log('Step 3: Applying human corrections payload...');
    const correctionRes = await fetch(`${baseUrl}/shipment-records/${shipmentRecordId}/corrections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        corrected_data: {
          invoice_number: 'INV-SMOKE-100%SUCCESS',
          BL_number: 'BL-MAERSK-SMOKE',
          ETA: '2026-06-25',
          free_days: 14,
          line_items: [
            {
              item_description: 'Ocean Freight Charge',
              HS_code: '8708.29',
              quantity: 1,
              unit: 'container',
              unit_price: 8000,
              amount: 8000,
              currency: 'USD',
              origin_country: 'DK'
            }
          ]
        },
        correction_notes: 'Aligning fields to pass all mandatory checklist gates',
        unavailable_fields: [],
        failure_type: 'human_correction'
      })
    });

    if (!correctionRes.ok) throw new Error(`Correction application failed: ${correctionRes.statusText}`);
    const correctionData = await correctionRes.json() as any;
    console.log('Human corrections successfully applied and persisted.');

    // 4. Run Checklist Engine
    console.log('Step 4: Executing Checklist Engine validation gates...');
    const checklistRes = await fetch(`${baseUrl}/checklist/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shipmentRecordId })
    });

    if (!checklistRes.ok) throw new Error(`Checklist execution failed: ${checklistRes.statusText}`);
    const checklistData = await checklistRes.json() as any;
    const checklistRunId = checklistData.data.id;
    const readyForExport = checklistData.data.ready_for_export;
    console.log(`Checklist runs finished. Ready for export: ${readyForExport}. Checklist Run ID: ${checklistRunId}`);

    // 5. Generate and Download Export File
    console.log('Step 5: Exporting to Canopus CSV format...');
    const exportRes = await fetch(`${baseUrl}/export/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ shipmentRecordId, checklistRunId, exportType: 'canopus_csv' })
    });

    if (!exportRes.ok) throw new Error(`CSV Generation failed: ${exportRes.statusText}`);
    const exportData = await exportRes.json() as any;
    const exportFileId = exportData.data.id;
    console.log(`Canopus CSV successfully generated. Export File ID: ${exportFileId}`);

    // 6. Assert Audit Logs Persistence
    console.log('Step 6: Querying database persistence layer for Audit Trail Logs...');
    const auditLogs = await dbStorage.listAuditLogs();
    
    // We expect at least the following actions:
    // 'created' on entity_type 'document'
    // 'extraction_completed' on entity_type 'document'
    // 'corrected' on entity_type 'shipment_record'
    // 'validated' on entity_type 'shipment_record'
    // 'exported' on entity_type 'shipment_record'
    
    const actions = auditLogs.map(log => `${log.action} on ${log.entity_type}`);
    console.log('Persisted Audit Log Trace:', actions);

    const requiredActions = [
      'created on document',
      'extraction_completed on document',
      'corrected on shipment_record',
      'validated on shipment_record',
      'exported on shipment_record'
    ];

    for (const required of requiredActions) {
      if (!actions.includes(required)) {
        throw new Error(`Audit log is missing expected action: "${required}"`);
      }
    }

    console.log('All required audit logs are fully verified and persisted.');
    console.log('=== END-TO-END PIPELINE SMOKE TEST: PASSED ===');

  } catch (err) {
    console.error('=== END-TO-END PIPELINE SMOKE TEST: FAILED ===');
    console.error(err);
    process.exitCode = 1;
  } finally {
    server.close();
  }
}

runSmokeTest();

import { test, expect } from '@playwright/test';

test.describe('E2E Complete Shipment Workflow', () => {
  test('should execute full dashboard -> upload/paste -> extraction -> review -> checklist -> CSV export flow', async ({ page }) => {
    // 1. Start from Dashboard page
    await page.goto('/');
    
    // Assert layout headers
    await expect(page.locator('text=Freight & Customs Invoice Automation')).toBeVisible();

    // 2. Navigate to Upload page using Sidebar link
    await page.click('nav a:has-text("Upload")');
    await expect(page).toHaveURL(/\/upload/);
    await expect(page.locator('main h1')).toContainText('Upload Document');

    // 3. Choose Document Type "invoice" and paste raw text for mock extraction
    await page.selectOption('select', 'invoice');
    
    const rawInvoiceText = `Invoice INV-987654 
Supplier: Global Freight Logistics. 
Buyer: Importers Inc. 
MBL: MBL9999. 
Container: CN1, CN2. 
Voyage: V100. 
Gross Weight: 25000. 
Free Days: 14.`;
    await page.fill('textarea[placeholder*="Paste document text"]', rawInvoiceText);

    // Proactively submit run extraction
    await page.click('button:has-text("Run Extraction")');

    // 4. Wait for extraction redirect to Review page with path params
    await page.waitForURL(/\/review\/[^\/]+\/[^\/]+/);
    
    const currentUrl = page.url();
    expect(currentUrl).toContain('/review/');
    
    // Assert url has shipmentRecordId and extractionRunId
    const urlParts = currentUrl.split('/');
    const shipmentRecordId = urlParts[urlParts.length - 2];
    const extractionRunId = urlParts[urlParts.length - 1];
    
    expect(shipmentRecordId).toBeTruthy();
    expect(extractionRunId).toBeTruthy();
    
    // Assert elements on Review view
    await expect(page.locator('main h1')).toContainText('Extraction Review');

    // 5. Proceed to Checklist screen
    await page.click('button:has-text("Proceed to Checklist")');

    // Wait for route change to checklist run details
    await page.waitForURL(/\/checklist\/[^\/]+/);
    await expect(page.locator('main h1')).toContainText('Export Checklist');

    // Wait for the checklist to complete and show Export Ready status
    await expect(page.locator('text=Export Ready')).toBeVisible();

    // 6. Generate the final CSV
    await page.click('button:has-text("Generate Canopus CSV")');

    // 7. Verify download button is enabled and download CSV export
    const downloadBtn = page.locator('button:has-text("Download CSV")');
    await expect(downloadBtn).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await downloadBtn.click();
    const download = await downloadPromise;

    // Verify downloaded filename format matches Canopus CSV file type
    expect(download.suggestedFilename()).toContain('.csv');
  });
});

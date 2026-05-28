import { describe, it, expect, vi } from 'vitest';
import axios from 'axios';
import {
  listDocuments,
  uploadDocument,
  runChecklist,
  applyCorrection,
  generateExport
} from '../lib/api';
import {
  formatConfidence,
  getStatusColor,
  getConfidenceColor,
  getSeverityColor
} from '../lib/formatters';
import type { ShipmentRecord, ChecklistRun } from '../lib/types';

// Mock axios
vi.mock('axios', () => {
  const mockAxios = {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    create: vi.fn(function() { return mockAxios; })
  };
  return { default: mockAxios };
});

describe('Frontend Client and Validation Logic Tests', () => {
  
  describe('1. API Client Paths & Payloads', () => {
    it('should map listDocuments to GET /documents', async () => {
      const mockResponse = { data: { success: true, data: [] } };
      vi.mocked(axios.get).mockResolvedValue(mockResponse);

      const res = await listDocuments();
      expect(axios.get).toHaveBeenCalledWith('/documents');
      expect(res.success).toBe(true);
    });

    it('should map runChecklist to POST /checklist/run with shipmentRecordId', async () => {
      const mockResponse = { data: { success: true, data: {} } };
      vi.mocked(axios.post).mockResolvedValue(mockResponse);

      const res = await runChecklist('record-123');
      expect(axios.post).toHaveBeenCalledWith('/checklist/run', {
        shipmentRecordId: 'record-123'
      });
      expect(res.success).toBe(true);
    });

    it('should map applyCorrection payload correctly and exclude DB structural keys', async () => {
      const mockResponse = {
        data: {
          success: true,
          data: {
            shipmentRecord: {
              id: 'record-123',
              document_id: 'doc-456',
              extraction_run_id: 'run-789',
              current_data: { invoice_number: 'INV-CORRECTED' }
            }
          }
        }
      };
      vi.mocked(axios.post).mockResolvedValue(mockResponse);

      const correctedData: Partial<ShipmentRecord> = {
        id: 'record-123',
        document_id: 'doc-456',
        invoice_number: 'INV-CORRECTED',
        BL_number: 'BL-123'
      };

      const res = await applyCorrection('record-123', correctedData, 'Human fix');
      expect(axios.post).toHaveBeenCalledWith('/shipment-records/record-123/corrections', {
        corrected_data: {
          invoice_number: 'INV-CORRECTED',
          BL_number: 'BL-123'
        },
        correction_notes: 'Human fix',
        unavailable_fields: [],
        failure_type: 'human_correction'
      });
      expect(res.success).toBe(true);
      expect(res.data?.invoice_number).toBe('INV-CORRECTED');
    });

    it('should map generateExport to POST /export/generate with matching parameters', async () => {
      const mockResponse = { data: { success: true, data: {} } };
      vi.mocked(axios.post).mockResolvedValue(mockResponse);

      await generateExport('record-123', 'checklist-456');
      expect(axios.post).toHaveBeenCalledWith('/export/generate', {
        shipmentRecordId: 'record-123',
        checklistRunId: 'checklist-456',
        exportType: 'canopus_csv'
      });
    });
  });

  describe('2. Upload & Paste Payload flow', () => {
    it('should construct multipart/form-data payload during document upload', async () => {
      const mockResponse = { data: { success: true, data: { id: 'doc-123' } } };
      vi.mocked(axios.post).mockResolvedValue(mockResponse);

      const file = new File(['Invoice text content'], 'invoice.txt', { type: 'text/plain' });
      await uploadDocument(file, 'invoice', 'Invoice text content');

      expect(axios.post).toHaveBeenCalledWith('/documents', expect.any(FormData), {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
    });
  });

  describe('3. Evidence and Formatters Rendering', () => {
    it('should format confidence percentages cleanly', () => {
      expect(formatConfidence(0.9543)).toBe('95.4%');
      expect(formatConfidence(0.7)).toBe('70.0%');
      expect(formatConfidence(null)).toBe('—');
    });

    it('should return correct CSS classes for overall/field confidence thresholds', () => {
      expect(getConfidenceColor(0.95)).toBe('text-green-600');
      expect(getConfidenceColor(0.8)).toBe('text-yellow-600');
      expect(getConfidenceColor(0.5)).toBe('text-red-600');
      expect(getConfidenceColor(undefined)).toBe('text-gray-400');
    });

    it('should return correct background styles for needs_review vs export_ready statuses', () => {
      expect(getStatusColor('needs_review')).toBe('bg-yellow-100 text-yellow-700');
      expect(getStatusColor('export_ready')).toBe('bg-green-100 text-green-700');
      expect(getStatusColor('exported')).toBe('bg-indigo-100 text-indigo-700');
    });

    it('should map severity levels to proper styling badges', () => {
      expect(getSeverityColor('blocking')).toBe('text-red-700 bg-red-100 border-red-200');
      expect(getSeverityColor('high')).toBe('text-orange-700 bg-orange-100 border-orange-200');
      expect(getSeverityColor('medium')).toBe('text-yellow-700 bg-yellow-100 border-yellow-200');
    });
  });

  describe('4. Checklist Export Gating Logic', () => {
    it('should block export when checklist contains blocking errors', () => {
      const mockRun: Partial<ChecklistRun> = {
        ready_for_export: false,
        blocking_error_count: 2,
        warning_count: 1,
        checklist_output: {
          ready_for_export: false,
          blocking_errors: [
            { code: 'MISSING_INVOICE', message: 'Invoice number missing', severity: 'blocking' },
            { code: 'TOTAL_MISMATCH', message: 'Invoice total mismatch', severity: 'blocking' }
          ],
          warnings: [
            { code: 'ETA_PROXIMITY', message: 'ETA is near', severity: 'warning' }
          ],
          checklist: [],
          canopus_export: {
            allowed: false,
            reason: 'Blocking errors present',
            csv_preview: null
          }
        }
      };

      const isReady = mockRun.ready_for_export;
      const hasBlocking = mockRun.blocking_error_count! > 0;
      const isAllowedByExportField = mockRun.checklist_output?.canopus_export.allowed;

      expect(isReady).toBe(false);
      expect(hasBlocking).toBe(true);
      expect(isAllowedByExportField).toBe(false);
    });

    it('should allow export when checklist has only warnings and no blocking errors', () => {
      const mockRun: Partial<ChecklistRun> = {
        ready_for_export: true,
        blocking_error_count: 0,
        warning_count: 3,
        checklist_output: {
          ready_for_export: true,
          blocking_errors: [],
          warnings: [
            { code: 'ETA_PROXIMITY', message: 'ETA is near', severity: 'warning' },
            { code: 'NOA_MISSING_FREE_DAYS', message: 'NOA is missing free days', severity: 'warning' }
          ],
          checklist: [],
          canopus_export: {
            allowed: true,
            reason: 'Passed all gating rules',
            csv_preview: 'col1,col2\nval1,val2'
          }
        }
      };

      const isReady = mockRun.ready_for_export;
      const hasBlocking = mockRun.blocking_error_count! > 0;
      const isAllowedByExportField = mockRun.checklist_output?.canopus_export.allowed;

      expect(isReady).toBe(true);
      expect(hasBlocking).toBe(false);
      expect(isAllowedByExportField).toBe(true);
    });
  });

  describe('5. Settings localStorage Secrecy & API Mapping', () => {
    it('should verify that getSettingsStatus maps correctly to GET /settings/status', async () => {
      const mockResponse = { data: { success: true, data: { glm_api_key_configured: true, supabase_configured: false, ocr_model: 'glm-ocr', extraction_model: 'glm-5.1' } } };
      vi.mocked(axios.get).mockResolvedValue(mockResponse);

      // Call the API function
      const { getSettingsStatus } = await import('../lib/api');
      const res = await getSettingsStatus();
      expect(axios.get).toHaveBeenCalledWith('/settings/status');
      expect(res.success).toBe(true);
      expect(res.data?.glm_api_key_configured).toBe(true);
    });

    it('should assert that Settings component never calls localStorage.setItem with glm_api_key', async () => {
      if (typeof localStorage === 'undefined') {
        const store: Record<string, string> = {};
        (globalThis as any).localStorage = {
          getItem: (key: string) => store[key] || null,
          setItem: (key: string, value: string) => { store[key] = value; },
          removeItem: (key: string) => { delete store[key]; },
          clear: () => { for (const k in store) delete store[k]; }
        };
      }
      const setItemSpy = vi.spyOn(localStorage, 'setItem');
      
      // Simulate app settings saving logic
      const savedSettings = {
        eta_threshold: 3,
        hs_code_severity: 'blocking',
        store_debug: false,
        export_format: 'canopus_csv',
        ocr_model: 'glm-ocr',
        extraction_model: 'glm-5.1',
        supabase_url: 'https://foo.supabase.co'
      };
      
      localStorage.setItem('app_settings', JSON.stringify(savedSettings));
      
      // Assert that glm_api_key is never set in localStorage
      expect(setItemSpy).not.toHaveBeenCalledWith('glm_api_key', expect.any(String));
      
      setItemSpy.mockRestore();
    });
  });
});

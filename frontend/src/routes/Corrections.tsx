import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getShipmentRecord, applyCorrection, runChecklist } from '../lib/api';
import type { ShipmentRecord } from '../lib/types';
import LineItemsEditor from '../components/LineItemsEditor';
import {
  Save,
  Loader2,
  AlertCircle,
  CheckCircle,
  ArrowRight,
  Eye,
} from 'lucide-react';

// All editable scalar fields
const EDITABLE_FIELDS: (keyof ShipmentRecord)[] = [
  'document_type',
  'document_subtype',
  'job_number',
  'shipment_reference',
  'invoice_number',
  'invoice_date',
  'invoice_currency',
  'invoice_total_value',
  'supplier_name',
  'buyer_name',
  'importer_name',
  'consignee_name',
  'notify_party',
  'BL_number',
  'MBL_number',
  'HBL_number',
  'vessel_name',
  'voyage_number',
  'ETA',
  'ETD',
  'port_of_loading',
  'port_of_discharge',
  'place_of_delivery',
  'free_days',
  'last_free_day',
  'gross_weight',
  'net_weight',
  'package_count',
  'package_type',
  'country_of_origin',
  'incoterm',
];

// Fields that can be marked as unavailable
const MARKABLE_FIELDS = new Set<string>(EDITABLE_FIELDS);

export default function Corrections() {
  const { shipmentRecordId } = useParams<{ shipmentRecordId: string }>();
  const navigate = useNavigate();

  const [shipment, setShipment] = useState<ShipmentRecord | null>(null);
  const [originalShipment, setOriginalShipment] = useState<ShipmentRecord | null>(null);
  const [unavailableFields, setUnavailableFields] = useState<Set<string>>(new Set());
  const [correctionNotes, setCorrectionNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Changed fields tracker
  const [changedFields, setChangedFields] = useState<Record<string, unknown>>({});

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      try {
        const res = await getShipmentRecord(shipmentRecordId!);
        if (!cancelled && res.success && res.data) {
          setShipment({ ...res.data });
          setOriginalShipment({ ...res.data });
        }
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (shipmentRecordId) fetchData();
    return () => { cancelled = true; };
  }, [shipmentRecordId]);

  const handleFieldChange = (field: keyof ShipmentRecord, value: unknown) => {
    if (!shipment) return;
    setShipment((prev) => prev ? { ...prev, [field]: value } : null);

    const orig = originalShipment?.[field];
    if (JSON.stringify(value) !== JSON.stringify(orig)) {
      setChangedFields((prev) => ({ ...prev, [field]: value }));
    } else {
      const copy = { ...changedFields };
      delete copy[field];
      setChangedFields(copy);
    }
  };

  const handleLineItemsChange = (items: ShipmentRecord['line_items']) => {
    handleFieldChange('line_items', items);
  };

  const toggleUnavailable = (field: string) => {
    setUnavailableFields((prev) => {
      const next = new Set(prev);
      if (next.has(field)) {
        next.delete(field);
      } else {
        next.add(field);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!shipment || !shipmentRecordId) return;
    setSaving(true);
    setError(null);

    try {
      // Apply unavailable marks
      const corrected: Partial<ShipmentRecord> = { ...shipment };
      for (const field of unavailableFields) {
        (corrected as Record<string, unknown>)[field] = null;
      }

      const res = await applyCorrection(shipmentRecordId, corrected, correctionNotes || undefined);
      if (res.success) {
        setSuccess(true);

        // Navigate to checklist
        setTimeout(async () => {
          try {
            const checklistRes = await runChecklist(shipmentRecordId);
            if (checklistRes.success && checklistRes.data) {
              navigate(`/checklist/${shipmentRecordId}/${checklistRes.data.id}`);
            }
          } catch {
            navigate(`/checklist/${shipmentRecordId}`);
          }
        }, 800);
      } else {
        setError(res.error || 'Failed to save corrections');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save corrections');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (!shipment) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
        <p className="text-sm text-red-700">No shipment data found.</p>
      </div>
    );
  }

  const fieldLabel = (field: string) =>
    field
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const renderFieldInput = (field: keyof ShipmentRecord) => {
    const value = shipment[field];
    const origValue = originalShipment?.[field];
    const hasChanged = JSON.stringify(value) !== JSON.stringify(origValue);
    const isUnavailable = unavailableFields.has(field);

    const baseClasses =
      'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm ' +
      'focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400';

    if (isUnavailable) {
      return (
        <div className="text-sm text-gray-400 italic px-3 py-2 bg-gray-100 rounded-lg border border-gray-200">
          Marked as unavailable
        </div>
      );
    }

    // Array fields
    if (field === 'container_numbers' || field === 'seal_numbers') {
      const arr = Array.isArray(value) ? value : [];
      return (
        <input
          type="text"
          className={baseClasses}
          value={arr.join(', ')}
          onChange={(e) => {
            const items = e.target.value
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
            handleFieldChange(field, items);
          }}
          placeholder="Comma-separated values"
        />
      );
    }

    // Number fields
    const numberFields: (keyof ShipmentRecord)[] = [
      'invoice_total_value',
      'free_days',
      'gross_weight',
      'net_weight',
      'package_count',
    ];

    if (numberFields.includes(field)) {
      return (
        <input
          type="number"
          className={`${baseClasses} ${hasChanged ? 'border-indigo-400 bg-indigo-50/30' : ''}`}
          value={value === null ? '' : String(value)}
          onChange={(e) => {
            const v = e.target.value === '' ? null : parseFloat(e.target.value);
            handleFieldChange(field, v);
          }}
          step="0.01"
        />
      );
    }

    // Date fields
    const dateFields: (keyof ShipmentRecord)[] = [
      'invoice_date',
      'ETA',
      'ETD',
      'last_free_day',
    ];

    if (dateFields.includes(field)) {
      return (
        <input
          type="date"
          className={`${baseClasses} ${hasChanged ? 'border-indigo-400 bg-indigo-50/30' : ''}`}
          value={value === null ? '' : String(value).slice(0, 10)}
          onChange={(e) => handleFieldChange(field, e.target.value || null)}
        />
      );
    }

    // Default text
    return (
      <input
        type="text"
        className={`${baseClasses} ${hasChanged ? 'border-indigo-400 bg-indigo-50/30' : ''}`}
        value={value === null ? '' : String(value)}
        onChange={(e) => handleFieldChange(field, e.target.value || null)}
        placeholder={fieldLabel(field)}
      />
    );
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Make Corrections</h1>
        <p className="text-sm text-gray-500 mt-1">
          Edit extracted fields, mark unavailable fields, and add notes
        </p>
      </div>

      {/* Error / Success */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}
      {success && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
          <p className="text-sm text-green-700">Corrections saved. Navigating to checklist...</p>
        </div>
      )}

      {/* Changed fields summary */}
      {Object.keys(changedFields).length > 0 && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-2">
          <Eye className="w-4 h-4 text-blue-500" />
          <span className="text-sm text-blue-700">
            {Object.keys(changedFields).length} field{Object.keys(changedFields).length !== 1 ? 's' : ''} changed
            (highlighted in blue)
          </span>
        </div>
      )}

      {/* Scalar Fields */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-3 bg-gray-50 border-b border-gray-200">
          <span className="font-semibold text-gray-700 text-sm">Shipment Fields</span>
        </div>
        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {EDITABLE_FIELDS.map((field) => (
            <div key={field}>
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium text-gray-700">{fieldLabel(field)}</label>
                {MARKABLE_FIELDS.has(field) && (
                  <label className="flex items-center gap-1 text-xs text-gray-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={unavailableFields.has(field)}
                      onChange={() => toggleUnavailable(field)}
                      className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-300"
                    />
                    Unavailable
                  </label>
                )}
              </div>
              {renderFieldInput(field)}
              {/* Previous value hint */}
              {changedFields[field] !== undefined && originalShipment && (
                <p className="text-xs text-gray-400 mt-1">
                  Previous: {String(originalShipment[field] ?? 'null')}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Line Items Editor */}
      <LineItemsEditor
        lineItems={shipment.line_items}
        onChange={handleLineItemsChange}
      />

      {/* Correction Notes */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">
          Correction Notes
        </label>
        <textarea
          value={correctionNotes}
          onChange={(e) => setCorrectionNotes(e.target.value)}
          rows={3}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
            focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400"
          placeholder="Describe what corrections were made and why..."
        />
      </div>

      {/* Save Button */}
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white
          bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
      >
        {saving ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Save className="w-4 h-4" />
        )}
        Save Corrections & Proceed to Checklist
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );
}

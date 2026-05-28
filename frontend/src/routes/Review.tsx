import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getDocument, getExtractionRun, runChecklist, getShipmentRecord } from '../lib/api';
import type { Document, ExtractionRun, FieldEvidence, ShipmentRecord } from '../lib/types';
import FieldReviewTable from '../components/FieldReviewTable';
import EvidenceViewer from '../components/EvidenceViewer';
import MissingFieldsPanel from '../components/MissingFieldsPanel';
import RiskFlagsPanel from '../components/RiskFlagsPanel';
import StatusBadge from '../components/StatusBadge';
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Loader2,
  AlertTriangle,
  FileText,
  RotateCcw,
  ClipboardCheck,
  Pencil,
} from 'lucide-react';

export default function Review() {
  const { shipmentRecordId, extractionRunId } = useParams<{
    shipmentRecordId: string;
    extractionRunId: string;
  }>();
  const navigate = useNavigate();

  const [document, setDocument] = useState<Document | null>(null);
  const [extractionRun, setExtractionRun] = useState<ExtractionRun | null>(null);
  const [shipmentRecord, setShipmentRecord] = useState<ShipmentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showRawText, setShowRawText] = useState(false);
  const [selectedEvidenceField, setSelectedEvidenceField] = useState<string | null>(null);
  const [runningChecklist, setRunningChecklist] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      try {
        const [shipmentRes, runRes] = await Promise.all([
          getShipmentRecord(shipmentRecordId!),
          getExtractionRun(extractionRunId!),
        ]);

        if (cancelled) return;

        if (!shipmentRes.success || !shipmentRes.data) {
          setError(shipmentRes.error || 'Failed to load shipment record');
          setLoading(false);
          return;
        }

        if (!runRes.success || !runRes.data) {
          setError(runRes.error || 'Failed to load extraction run');
          setLoading(false);
          return;
        }

        const shipmentData = shipmentRes.data;
        const runData = runRes.data;

        if (shipmentData.document_id !== runData.document_id) {
          setError('Document ID mismatch between shipment record and extraction run.');
          setLoading(false);
          return;
        }

        // Fetch document structure
        const docRes = await getDocument(shipmentData.document_id);
        if (cancelled) return;

        if (!docRes.success || !docRes.data) {
          setError(docRes.error || 'Failed to load document');
          setLoading(false);
          return;
        }

        setDocument(docRes.data);
        setExtractionRun(runData);
        setShipmentRecord(shipmentData);
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load data');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (shipmentRecordId && extractionRunId) fetchData();
    return () => { cancelled = true; };
  }, [shipmentRecordId, extractionRunId]);

  const shipment = shipmentRecord || extractionRun?.parsed_output;

  const handleProceedToChecklist = async () => {
    if (!shipmentRecordId) return;
    setRunningChecklist(true);
    try {
      const res = await runChecklist(shipmentRecordId);
      if (res.success && res.data) {
        navigate(`/checklist/${shipmentRecordId}`);
      } else {
        setError(res.error || 'Failed to run checklist');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to run checklist');
    } finally {
      setRunningChecklist(false);
    }
  };

  const handleMakeCorrections = () => {
    if (!shipmentRecord) return;
    navigate(`/corrections/${shipmentRecord.id}`);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-red-700">{error}</p>
          <button
            className="mt-2 text-xs text-red-600 underline hover:text-red-800"
            onClick={() => navigate('/')}
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Extraction Review</h1>
          <p className="text-sm text-gray-500 mt-1">
            {document?.filename} —{' '}
            <StatusBadge status={document?.status || 'processing'} />
          </p>
        </div>
        {extractionRun && (
          <div className="text-xs text-gray-400">
            {extractionRun.provider} / {extractionRun.model}
          </div>
        )}
      </div>

      {/* Human Review Banner */}
      {shipment?.human_review_required && (
        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-yellow-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-yellow-800">Human Review Required</p>
            {shipment.human_review_reason && (
              <p className="text-xs text-yellow-700 mt-1">{shipment.human_review_reason}</p>
            )}
          </div>
        </div>
      )}

      {/* Raw Document Text Toggle */}
      {document && (
        <div className="border border-gray-200 rounded-lg overflow-hidden">
          <button
            type="button"
            className="flex items-center gap-2 w-full p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
            onClick={() => setShowRawText(!showRawText)}
          >
            {showRawText ? (
              <ChevronDown className="w-4 h-4 text-gray-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-gray-500" />
            )}
            <FileText className="w-4 h-4 text-gray-500" />
            <span className="font-medium text-sm text-gray-700">Raw Document Text</span>
          </button>
          {showRawText && (
            <div className="p-4 bg-white max-h-80 overflow-y-auto">
              <pre className="text-xs text-gray-700 whitespace-pre-wrap font-mono leading-relaxed">
                {document.raw_text || document.ocr_output || '(no text content)'}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* Field Review Table */}
      {shipment && (
        <div>
          <h2 className="text-lg font-semibold text-gray-800 mb-3">Extracted Fields</h2>
          <FieldReviewTable
            shipment={shipment}
            onViewEvidence={(field) => setSelectedEvidenceField(field)}
          />
        </div>
      )}

      {/* Evidence Viewer */}
      {selectedEvidenceField && shipment && (
        <div>
          <h2 className="text-lg font-semibold text-gray-800 mb-3">
            Evidence — {selectedEvidenceField.replace(/_/g, ' ')}
          </h2>
          <EvidenceViewer
            evidence={
              shipment.evidence?.field_level?.[selectedEvidenceField] as
                | FieldEvidence
                | undefined
            }
            fieldName={selectedEvidenceField}
          />
        </div>
      )}

      {/* Missing Fields */}
      {shipment && shipment.missing_fields && shipment.missing_fields.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-gray-800 mb-3">
            Missing Fields ({shipment.missing_fields.length})
          </h2>
          <MissingFieldsPanel fields={shipment.missing_fields} />
        </div>
      )}

      {/* Risk Flags */}
      {shipment && shipment.risk_flags && shipment.risk_flags.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold text-gray-800 mb-3">
            Risk Flags ({shipment.risk_flags.length})
          </h2>
          <RiskFlagsPanel flags={shipment.risk_flags} />
        </div>
      )}

      {/* Conflicting Fields */}
      {shipment && shipment.conflicting_fields && shipment.conflicting_fields.length > 0 && (
        <div className="p-4 bg-orange-50 border border-orange-200 rounded-lg">
          <h2 className="text-sm font-semibold text-orange-800 mb-2 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            Conflicting Fields
          </h2>
          <ul className="space-y-1">
            {shipment.conflicting_fields.map((field) => (
              <li key={field} className="text-sm text-orange-700">
                • {field.replace(/_/g, ' ')}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex items-center gap-3 pt-4 border-t border-gray-200">
        <button
          type="button"
          onClick={handleProceedToChecklist}
          disabled={runningChecklist}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white
            bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
        >
          {runningChecklist ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <ClipboardCheck className="w-4 h-4" />
          )}
          Proceed to Checklist
        </button>
        <button
          type="button"
          onClick={handleMakeCorrections}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-700
            bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
        >
          <Pencil className="w-4 h-4" />
          Make Corrections
        </button>
        <button
          type="button"
          onClick={() => {
            if (shipmentRecordId)
              navigate(`/upload`);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-500
            hover:text-gray-700 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Re-run Extraction
        </button>
      </div>
    </div>
  );
}

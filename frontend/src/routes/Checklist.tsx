import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { runChecklist, getChecklistRun, getChecklistRuns, generateExport, previewExport, downloadExport } from '../lib/api';
import type { ChecklistRun, ExportFile } from '../lib/types';
import ChecklistPanel from '../components/ChecklistPanel';
import CsvPreview from '../components/CsvPreview';
import {
  Loader2,
  AlertCircle,
  CheckCircle,
  AlertTriangle,
  XCircle,
  FileDown,
  ClipboardCheck,
  Download,
} from 'lucide-react';

export default function Checklist() {
  const { shipmentRecordId, checklistRunId } = useParams<{
    shipmentRecordId: string;
    checklistRunId: string;
  }>();

  const [checklistRun, setChecklistRun] = useState<ChecklistRun | null>(null);
  const [csvPreview, setCsvPreview] = useState<string | null>(null);
  const [exportFile, setExportFile] = useState<ExportFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      try {
        let run: ChecklistRun | null = null;

        if (checklistRunId) {
          const res = await getChecklistRun(checklistRunId);
          if (res.success && res.data) run = res.data;
        }

        if (!run && shipmentRecordId) {
          // Try to get runs for this shipment
          const res = await getChecklistRuns(shipmentRecordId);
          if (res.success && res.data && res.data.length > 0) {
            run = res.data[0];
          }
        }

        if (!cancelled && run) {
          setChecklistRun(run);

          // If export ready, fetch preview
          if (run.ready_for_export && shipmentRecordId && run.id) {
            try {
              const previewRes = await previewExport(shipmentRecordId, run.id);
              if (previewRes.success && previewRes.data) {
                setCsvPreview(previewRes.data.csv_preview);
              }
            } catch {
              // Preview optional
            }
          }
        }
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load checklist');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchData();
    return () => { cancelled = true; };
  }, [shipmentRecordId, checklistRunId]);

  const handleRunChecklist = async () => {
    if (!shipmentRecordId) return;
    setRunning(true);
    setError(null);
    try {
      const res = await runChecklist(shipmentRecordId);
      if (res.success && res.data) {
        setChecklistRun(res.data);

        if (res.data.ready_for_export) {
          try {
            const previewRes = await previewExport(shipmentRecordId, res.data.id);
            if (previewRes.success && previewRes.data) {
              setCsvPreview(previewRes.data.csv_preview);
            }
          } catch {
            // Preview optional
          }
        }
      } else {
        setError(res.error || 'Failed to run checklist');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to run checklist');
    } finally {
      setRunning(false);
    }
  };

  const handleGenerateExport = async () => {
    if (!shipmentRecordId || !checklistRun) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await generateExport(shipmentRecordId, checklistRun.id);
      if (res.success && res.data) {
        setExportFile(res.data);
        setCsvPreview(res.data.csv_content);
      } else {
        setError(res.error || 'Failed to generate export');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to generate export');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async () => {
    const id = exportFile?.id;
    if (!id) return;
    setDownloading(true);
    try {
      const blob = await downloadExport(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `canopus_export_${id}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to download');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  const hasBlocking = checklistRun ? checklistRun.blocking_error_count > 0 : false;
  const hasWarnings = checklistRun ? checklistRun.warning_count > 0 : false;
  const isExportReady = checklistRun?.ready_for_export ?? false;

  // Count items by status
  const itemCounts = {
    pass: checklistRun?.checklist_output?.checklist?.filter((i) => i.status === 'pass').length ?? 0,
    fail: checklistRun?.checklist_output?.checklist?.filter((i) => i.status === 'fail').length ?? 0,
    warning: checklistRun?.checklist_output?.checklist?.filter((i) => i.status === 'warning').length ?? 0,
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Export Checklist</h1>
        <p className="text-sm text-gray-500 mt-1">
          Validation results and export readiness assessment
        </p>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* No checklist yet */}
      {!checklistRun && (
        <div className="text-center py-12">
          <ClipboardCheck className="w-12 h-12 mx-auto text-gray-300 mb-4" />
          <p className="text-gray-500 mb-4">No checklist results yet.</p>
          <button
            type="button"
            onClick={handleRunChecklist}
            disabled={running}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white
              bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            {running && <Loader2 className="w-4 h-4 animate-spin" />}
            Run Checklist
          </button>
        </div>
      )}

      {/* Export Readiness Banner */}
      {checklistRun && (
        <>
          {isExportReady ? (
            <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3">
              <CheckCircle className="w-6 h-6 text-green-500" />
              <div>
                <p className="font-semibold text-green-800">Export Ready</p>
                <p className="text-sm text-green-700">
                  All validation gates passed. You can generate the Canopus CSV.
                </p>
              </div>
            </div>
          ) : (
            <div className={`p-4 border rounded-lg flex items-center gap-3 ${
              hasBlocking
                ? 'bg-red-50 border-red-200'
                : 'bg-yellow-50 border-yellow-200'
            }`}>
              {hasBlocking ? (
                <XCircle className="w-6 h-6 text-red-500" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-yellow-500" />
              )}
              <div>
                <p className={`font-semibold ${hasBlocking ? 'text-red-800' : 'text-yellow-800'}`}>
                  {hasBlocking ? 'Export Blocked' : 'Warnings Present'}
                </p>
                <p className={`text-sm ${hasBlocking ? 'text-red-700' : 'text-yellow-700'}`}>
                  {hasBlocking
                    ? `${checklistRun.blocking_error_count} blocking error(s) must be resolved before export.`
                    : `${checklistRun.warning_count} warning(s) detected. Export may still be possible but review recommended.`}
                </p>
              </div>
            </div>
          )}

          {/* Summary Counts */}
          <div className="grid grid-cols-3 gap-4">
            <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-center">
              <p className="text-2xl font-bold text-green-700">{itemCounts.pass}</p>
              <p className="text-xs font-medium text-green-600">Passed</p>
            </div>
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-center">
              <p className="text-2xl font-bold text-red-700">{itemCounts.fail}</p>
              <p className="text-xs font-medium text-red-600">Failed</p>
            </div>
            <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-center">
              <p className="text-2xl font-bold text-yellow-700">{itemCounts.warning}</p>
              <p className="text-xs font-medium text-yellow-600">Warnings</p>
            </div>
          </div>

          {/* Blocking Errors Banner */}
          {hasBlocking && (
            <div className="p-3 bg-red-100 border border-red-300 rounded-lg">
              <p className="text-sm font-semibold text-red-800 flex items-center gap-2">
                <XCircle className="w-4 h-4" />
                {checklistRun.blocking_error_count} blocking error(s)
              </p>
              <ul className="mt-1 space-y-0.5">
                {checklistRun.checklist_output.checklist
                  .filter((i) => i.severity === 'blocking' && i.status === 'fail')
                  .slice(0, 5)
                  .map((item) => (
                    <li key={item.id} className="text-xs text-red-700">
                      • {item.label} — {item.reason}
                    </li>
                  ))}
                {(checklistRun.blocking_error_count > 5) && (
                  <li className="text-xs text-red-600 italic">
                    ...and {checklistRun.blocking_error_count - 5} more
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* Warnings Banner */}
          {hasWarnings && (
            <div className="p-3 bg-yellow-100 border border-yellow-300 rounded-lg">
              <p className="text-sm font-semibold text-yellow-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                {checklistRun.warning_count} warning(s)
              </p>
              <ul className="mt-1 space-y-0.5">
                {checklistRun.checklist_output.checklist
                  .filter((i) => i.status === 'warning')
                  .slice(0, 5)
                  .map((item) => (
                    <li key={item.id} className="text-xs text-yellow-700">
                      • {item.label} — {item.reason}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* Checklist Panel */}
          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-3">Detailed Checklist</h2>
            <ChecklistPanel items={checklistRun.checklist_output.checklist} />
          </div>

          {/* CSV Preview */}
          {csvPreview && (
            <div>
              <h2 className="text-lg font-semibold text-gray-800 mb-3">CSV Preview</h2>
              <CsvPreview csvContent={csvPreview} />
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-4 border-t border-gray-200">
            <button
              type="button"
              onClick={handleRunChecklist}
              disabled={running}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-700
                bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
            >
              {running ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ClipboardCheck className="w-4 h-4" />
              )}
              Re-run Checklist
            </button>

            <button
              type="button"
              onClick={handleGenerateExport}
              disabled={generating || hasBlocking}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white
                bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed
                transition-colors"
              title={hasBlocking ? 'Export disabled due to blocking errors' : undefined}
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              Generate Canopus CSV
            </button>

            {exportFile && (
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-green-700
                  bg-green-50 border border-green-200 rounded-lg hover:bg-green-100 disabled:opacity-50
                  transition-colors"
              >
                {downloading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Download CSV
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

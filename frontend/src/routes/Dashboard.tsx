import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listDocuments, getShipmentSummary } from '../lib/api';
import type { Document } from '../lib/types';
import { formatDate } from '../lib/formatters';
import StatusBadge from '../components/StatusBadge';
import {
  FileText,
  Eye,
  Clock,
  AlertCircle,
  CheckCircle,
  XCircle,
  ArrowRight,
  Package,
} from 'lucide-react';

export default function Dashboard() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [summary, setSummary] = useState<{ totalRuns: number; totalTokens: number; totalCost: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchDocs() {
      try {
        const res = await listDocuments();
        if (!cancelled && res.success && res.data) {
          setDocuments(res.data);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load documents');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    async function fetchSummary() {
      try {
        const res = await getShipmentSummary();
        if (!cancelled && res.success && res.data) {
          setSummary(res.data);
        }
      } catch (err) {
        console.error('Failed to fetch summary metrics', err);
      }
    }
    fetchDocs();
    fetchSummary();
    return () => { cancelled = true; };
  }, []);

  // Compute status counts
  const counts = {
    pending: documents.filter((d) => d.status === 'pending').length,
    processing: documents.filter((d) => d.status === 'processing').length,
    review: documents.filter((d) => d.status === 'needs_review').length,
    export_ready: documents.filter((d) => d.status === 'export_ready').length,
    exported: documents.filter((d) => d.status === 'exported').length,
    failed: documents.filter((d) => d.status === 'failed').length,
  };

  const recentDocs = [...documents]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 10);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
        <div className="flex items-center gap-2">
          <AlertCircle className="w-5 h-5" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500 mt-1">
          Overview of document processing and extraction status
        </p>
      </div>

      {/* Status Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatusCard
          icon={<Clock className="w-5 h-5" />}
          label="Pending"
          count={counts.pending}
          color="bg-gray-50 border-gray-200 text-gray-700"
          iconColor="text-gray-400"
        />
        <StatusCard
          icon={<FileText className="w-5 h-5" />}
          label="Processing"
          count={counts.processing}
          color="bg-blue-50 border-blue-200 text-blue-700"
          iconColor="text-blue-400"
        />
        <StatusCard
          icon={<Eye className="w-5 h-5" />}
          label="Needs Review"
          count={counts.review}
          color="bg-yellow-50 border-yellow-200 text-yellow-700"
          iconColor="text-yellow-400"
        />
        <StatusCard
          icon={<CheckCircle className="w-5 h-5" />}
          label="Export Ready"
          count={counts.export_ready}
          color="bg-green-50 border-green-200 text-green-700"
          iconColor="text-green-400"
        />
        <StatusCard
          icon={<Package className="w-5 h-5" />}
          label="Exported"
          count={counts.exported}
          color="bg-indigo-50 border-indigo-200 text-indigo-700"
          iconColor="text-indigo-400"
        />
        <StatusCard
          icon={<XCircle className="w-5 h-5" />}
          label="Failed"
          count={counts.failed}
          color="bg-red-50 border-red-200 text-red-700"
          iconColor="text-red-400"
        />
      </div>

      {/* AI Extraction Metrics & Cost Summary */}
      {summary && (
        <div className="bg-white border border-gray-200 rounded-lg shadow-sm p-4">
          <h2 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <Package className="w-4 h-4 text-indigo-500" />
            AI Extraction Metrics & Cost Summary
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 bg-indigo-50/50 rounded-lg border border-indigo-100 flex flex-col justify-between">
              <span className="text-sm font-medium text-indigo-700">Total Extraction Runs</span>
              <span className="text-3xl font-extrabold text-indigo-900 mt-2">{summary.totalRuns}</span>
            </div>
            <div className="p-4 bg-teal-50/50 rounded-lg border border-teal-100 flex flex-col justify-between">
              <span className="text-sm font-medium text-teal-700">Combined Tokens Consumed</span>
              <span className="text-3xl font-extrabold text-teal-900 mt-2">{summary.totalTokens.toLocaleString()}</span>
            </div>
            <div className="p-4 bg-emerald-50/50 rounded-lg border border-emerald-100 flex flex-col justify-between">
              <span className="text-sm font-medium text-emerald-700">Estimated Cost (USD)</span>
              <span className="text-3xl font-extrabold text-emerald-900 mt-2">${summary.totalCost.toFixed(4)}</span>
            </div>
          </div>
        </div>
      )}

      {/* Recent Documents */}
      <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="font-semibold text-gray-800">Recent Documents</h2>
          <span className="text-xs text-gray-400">{documents.length} total</span>
        </div>

        {recentDocs.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <FileText className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No documents yet. Upload a document to get started.</p>
            <Link
              to="/upload"
              className="inline-flex items-center gap-1.5 mt-3 text-sm font-medium text-indigo-600 hover:text-indigo-800"
            >
              Go to Upload <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-2.5 font-medium text-gray-600">Filename</th>
                <th className="text-left px-4 py-2.5 font-medium text-gray-600">Type</th>
                <th className="text-left px-4 py-2.5 font-medium text-gray-600">Status</th>
                <th className="text-left px-4 py-2.5 font-medium text-gray-600">Date</th>
              </tr>
            </thead>
            <tbody>
              {recentDocs.map((doc) => (
                <tr
                  key={doc.id}
                  className="border-b border-gray-100 hover:bg-gray-50/50 transition-colors"
                >
                  <td className="px-4 py-2.5 font-medium text-gray-900 truncate max-w-xs">
                    {doc.filename}
                  </td>
                  <td className="px-4 py-2.5 text-gray-600 text-xs uppercase">
                    {doc.source_type}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={doc.status} />
                  </td>
                  <td className="px-4 py-2.5 text-gray-500 text-xs">
                    {formatDate(doc.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function StatusCard({
  icon,
  label,
  count,
  color,
  iconColor,
}: {
  icon: React.ReactNode;
  label: string;
  count: number;
  color: string;
  iconColor: string;
}) {
  return (
    <div className={`flex items-center gap-3 p-4 rounded-lg border ${color}`}>
      <span className={iconColor}>{icon}</span>
      <div>
        <div className="text-2xl font-bold">{count}</div>
        <div className="text-xs font-medium opacity-70">{label}</div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import {
  FileText,
  AlertCircle,
  Loader2,
  Download,
} from 'lucide-react';
import { runImportMatch, exportImportTemplate } from '../lib/api';
import type { ImportLineItem, MatchCandidate, BatchMatchResult } from '../lib/types';
import clsx from 'clsx';

interface CurrentItemState {
  item: ImportLineItem;
  candidates: MatchCandidate[];
  confidence: 'high' | 'medium' | 'review';
  reasons: string[];
  resolved?: Record<string, any>;
  status: 'pending' | 'accepted' | 'review' | 'edited';
}

function confidenceBadge(c: 'high' | 'medium' | 'review') {
  if (c === 'high') return { label: 'high', color: 'text-green-700', bg: 'bg-green-100' };
  if (c === 'medium') return { label: 'medium', color: 'text-yellow-700', bg: 'bg-yellow-100' };
  return { label: 'review', color: 'text-orange-700', bg: 'bg-orange-100' };
}

function fieldValue(item: ImportLineItem, key: string): string | number {
  const v = (item as any)[key];
  return v != null ? v : '';
}

const ITEM_FIELDS = [
  { key: 'item_description', label: 'Desc' },
  { key: 'HS_code', label: 'HS' },
  { key: 'quantity', label: 'Qty' },
  { key: 'unit', label: 'Unit' },
  { key: 'unit_price', label: 'Price' },
];

export default function ImportWorkflow() {
  const [masterFile, setMasterFile] = useState<File | null>(null);
  const [templateFile, setTemplateFile] = useState<File | null>(null);
  const [currentText, setCurrentText] = useState('');
  const [currentFile, setCurrentFile] = useState<File | null>(null);

  const [results, setResults] = useState<CurrentItemState[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [resolvedSet, setResolvedSet] = useState<Set<number>>(new Set());
  const [reviewSet, setReviewSet] = useState<Set<number>>(new Set());

  const handleMasterSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) setMasterFile(e.target.files[0]);
  };
  const handleTemplateSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) setTemplateFile(e.target.files[0]);
  };
  const handleCurrentFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) setCurrentFile(e.target.files[0]);
  };

  async function runMatch() {
    setError(null);
    setLoading(true);
    setResults([]);
    setResolvedSet(new Set());
    setReviewSet(new Set());

    try {
      const form = new FormData();
      if (masterFile) form.append('masterFile', masterFile);
      if (templateFile) form.append('templateFile', templateFile);

      if (currentFile) {
        form.append('currentItems', currentFile);
      } else if (currentText.trim()) {
        form.append('currentItems', currentText);
      } else {
        setError('Provide current items (file or JSON) and master file');
        setLoading(false);
        return;
      }

      const res = await runImportMatch(form);
      if (!res.success || !res.data) {
        throw new Error(res.error || 'Match failed');
      }

      const raw = (res.data as any).results || res.data;
      const mapped: CurrentItemState[] = raw.map((r: BatchMatchResult) => ({
        item: r.item,
        candidates: r.candidates || [],
        confidence: r.confidence || 'medium',
        reasons: r.reasons || [],
        status: (r.confidence === 'review' ? 'review' : 'pending') as any,
      }));

      setResults(mapped);
    } catch (e: any) {
      setError(e.message || 'Match failed');
    } finally {
      setLoading(false);
    }
  }

  function useCandidate(idx: number, candIdx = 0) {
    setResults(prev => {
      const copy = [...prev];
      const r = { ...copy[idx] };
      const cand = r.candidates[candIdx];
      if (cand) {
        r.resolved = { ...cand.master };
        r.status = 'accepted';
        setResolvedSet(s => { const n = new Set(s); n.add(idx); return n; });
      }
      copy[idx] = r;
      return copy;
    });
  }

  function markReview(idx: number) {
    setReviewSet(s => { const n = new Set(s); n.add(idx); return n; });
    setResults(prev => {
      const copy = [...prev];
      copy[idx] = { ...copy[idx], status: 'review' };
      return copy;
    });
  }

  function saveEdit(idx: number) {
    setResolvedSet(s => { const n = new Set(s); n.add(idx); return n; });
  }

  async function handleExport() {
    if (!results || results.length === 0) return;
    setExporting(true);
    setError(null);
    try {
      const toExport = results
        .filter((_, i) => resolvedSet.has(i))
        .map(r => {
          const best = r.candidates[0];
          return {
            item_description: r.item.item_description ?? best?.master?.item_description ?? '',
            hs_code: r.item.HS_code ?? best?.master?.HS_code ?? '',
            quantity: r.item.quantity ?? best?.master?.quantity ?? 0,
            unit: r.item.unit ?? best?.master?.unit ?? '',
            unit_price: r.item.unit_price ?? best?.master?.unit_price ?? 0,
            amount: r.item.amount ?? best?.master?.amount ?? 0,
            currency: r.item.currency ?? best?.master?.currency ?? '',
            origin_country: r.item.countryOfOrigin ?? best?.master?.countryOfOrigin ?? '',
          };
        });

      if (toExport.length === 0) {
        setError('No resolved rows');
        setExporting(false);
        return;
      }

      const blob = await exportImportTemplate(toExport as any);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'import-template.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e: any) {
      setError(e.message || 'Export failed');
    } finally {
      setExporting(false);
    }
  }

  const summary = {
    total: results.length,
    high: results.filter(r => r.confidence === 'high').length,
    medium: results.filter(r => r.confidence === 'medium').length,
    review: results.filter(r => r.confidence === 'review' || r.status === 'review').length,
    exported: resolvedSet.size,
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-semibold">Import workflow MVP</h1>
        <p className="text-sm text-gray-500 mt-1">
          Current line items → historical master match (deterministic) → review → Product Template export (exact 158 columns)
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <div className="font-medium mb-2 flex items-center gap-2"><FileText className="w-4 h-4" /> Current items (xlsx or JSON)</div>
          <input type="file" accept=".xlsx,.xls" onChange={handleCurrentFile} className="text-sm" />
          <textarea
            className="mt-2 w-full h-24 text-xs font-mono border rounded p-2"
            placeholder='[{"item_description":"...","quantity":10,...}]'
            value={currentText}
            onChange={e => setCurrentText(e.target.value)}
          />
        </div>
        <div className="border rounded p-4">
          <div className="font-medium mb-2">Historical Master (xlsx, required)</div>
          <input type="file" accept=".xlsx,.xls" onChange={handleMasterSelect} className="text-sm" />
          {masterFile && <div className="text-xs text-green-600 mt-1">{masterFile.name}</div>}
        </div>
        <div className="border rounded p-4">
          <div className="font-medium mb-2">Product Template (optional)</div>
          <input type="file" accept=".xlsx,.xls" onChange={handleTemplateSelect} className="text-sm" />
          <div className="text-xs text-gray-500 mt-1">Falls back to built-in 158-col schema (Transit Country included)</div>
        </div>
      </div>

      <button
        onClick={runMatch}
        disabled={loading || !masterFile}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 rounded-lg disabled:opacity-50"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        Run Match
      </button>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded flex gap-2">
          <AlertCircle className="w-4 h-4 mt-0.5" /> {error}
        </div>
      )}

      {results.length > 0 && (
        <div className="flex gap-3 text-sm">
          <div className="px-3 py-1 bg-gray-100 rounded">Total: {summary.total}</div>
          <div className="px-3 py-1 bg-green-100 text-green-800 rounded">High: {summary.high}</div>
          <div className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded">Medium: {summary.medium}</div>
          <div className="px-3 py-1 bg-orange-100 text-orange-800 rounded">Review: {summary.review}</div>
          <div className="px-3 py-1 bg-blue-100 text-blue-800 rounded">Ready: {summary.exported}</div>
        </div>
      )}

      {results.length > 0 && (
        <div className="border rounded overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="text-left px-3 py-2">#</th>
                {ITEM_FIELDS.map(f => <th key={f.key} className="text-left px-3 py-2">{f.label}</th>)}
                <th className="text-left px-3 py-2">Confidence</th>
                <th className="text-left px-3 py-2">Best match</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => {
                const best = r.candidates[0];
                const badge = confidenceBadge(r.confidence);
                const isResolved = resolvedSet.has(i);
                const isReview = reviewSet.has(i);
                return (
                  <tr key={i} className={clsx('border-b border-gray-100', isResolved && 'bg-green-50/50', isReview && 'bg-red-50/50')}>
                    <td className="px-3 py-2 text-gray-400 font-mono">{i + 1}</td>
                    {ITEM_FIELDS.map(f => (
                      <td key={f.key} className="px-3 py-2 text-gray-700 max-w-[120px] truncate" title={String(fieldValue(r.item, f.key))}>
                        {fieldValue(r.item, f.key)}
                      </td>
                    ))}
                    <td className="px-3 py-2">
                      <span className={clsx('inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full', badge.bg, badge.color)}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-3 py-2 max-w-[160px]">
                      {best ? (
                        <span className="text-gray-700 truncate block" title={String(best.master.item_description ?? '')}>
                          {String(best.master.item_description ?? '-')}
                        </span>
                      ) : (
                        <span className="text-gray-400">No match</span>
                      )}
                    </td>
                    <td className="px-3 py-2 space-x-1 text-xs">
                      <button onClick={() => useCandidate(i)} className="px-2 py-1 bg-indigo-600 text-white rounded">Use best</button>
                      <button onClick={() => markReview(i)} className="px-2 py-1 border rounded">Mark review</button>
                      <button onClick={() => saveEdit(i)} className="px-2 py-1 border rounded">Accept</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {results.length > 0 && (
        <button
          onClick={handleExport}
          disabled={exporting || resolvedSet.size === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-600 rounded-lg disabled:opacity-50"
        >
          {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
          Export Product Template (.xlsx)
        </button>
      )}

      <div className="text-xs text-gray-500">
        Compliance note: Suggestions are historical matches only. Review risky duty/classification fields. Output follows exact Product Template column order (158 headers, Transit Country included even if absent from master).
      </div>
    </div>
  );
}

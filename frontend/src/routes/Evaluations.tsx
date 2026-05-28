import { useEffect, useState } from 'react';
import { listExamples, createExample, runEvaluation } from '../lib/api';
import type { EvaluationExample, EvaluationRun, ShipmentRecord } from '../lib/types';
import {
  Loader2,
  AlertCircle,
  Plus,
  Play,
  ChevronDown,
  ChevronRight,
  X,
} from 'lucide-react';
import { formatConfidence, getConfidenceColor } from '../lib/formatters';

export default function Evaluations() {
  const [examples, setExamples] = useState<EvaluationExample[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add example form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newInputText, setNewInputText] = useState('');
  const [newExpectedJson, setNewExpectedJson] = useState('');
  const [newTags, setNewTags] = useState('');

  // Runs per example
  const [runs, setRuns] = useState<Record<string, EvaluationRun[]>>({});
  const [running, setRunning] = useState<string | null>(null);
  const [expandedExamples, setExpandedExamples] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    async function fetchExamples() {
      try {
        const res = await listExamples();
        if (!cancelled && res.success && res.data) {
          setExamples(res.data);
        }
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load examples');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchExamples();
    return () => { cancelled = true; };
  }, []);

  const handleAddExample = async () => {
    if (!newName.trim() || !newExpectedJson.trim()) return;
    setError(null);

    let expectedOutput: ShipmentRecord;
    try {
      expectedOutput = JSON.parse(newExpectedJson);
    } catch {
      setError('Invalid JSON in expected output');
      return;
    }

    try {
      const res = await createExample(
        newName,
        newInputText,
        expectedOutput,
        newTags.split(',').map((t) => t.trim()).filter(Boolean),
      );
      if (res.success && res.data) {
        setExamples((prev) => [...prev, res.data!]);
        setNewName('');
        setNewInputText('');
        setNewExpectedJson('');
        setNewTags('');
        setShowAddForm(false);
      } else {
        setError(res.error || 'Failed to create example');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create example');
    }
  };

  const handleRunEvaluation = async (exampleId: string) => {
    setRunning(exampleId);
    setError(null);
    try {
      const res = await runEvaluation(exampleId);
      if (res.success && res.data) {
        setRuns((prev) => ({
          ...prev,
          [exampleId]: [res.data!, ...(prev[exampleId] || [])],
        }));
      } else {
        setError(res.error || 'Evaluation failed');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Evaluation failed');
    } finally {
      setRunning(null);
    }
  };

  const toggleExpanded = (id: string) => {
    setExpandedExamples((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Evaluations</h1>
          <p className="text-sm text-gray-500 mt-1">
            Benchmark extraction accuracy against known examples
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm(true)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white
            bg-indigo-600 rounded-lg hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Example
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}

      {/* Add Example Modal */}
      {showAddForm && (
        <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-800">Add Evaluation Example</h2>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                    focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  placeholder="e.g., Sample Invoice #1234"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Input Text
                </label>
                <textarea
                  value={newInputText}
                  onChange={(e) => setNewInputText(e.target.value)}
                  rows={6}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono
                    focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-y"
                  placeholder="Paste the raw document text or OCR output..."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Expected JSON Output
                </label>
                <textarea
                  value={newExpectedJson}
                  onChange={(e) => setNewExpectedJson(e.target.value)}
                  rows={10}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono
                    focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-y"
                  placeholder='{"invoice_number": "INV-1234", ...}'
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                    focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  placeholder="invoice, packing-list, standard"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300
                    rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddExample}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg
                    hover:bg-indigo-700 transition-colors"
                >
                  Add Example
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Examples List */}
      {examples.length === 0 ? (
        <div className="text-center py-12 bg-white border border-gray-200 rounded-lg">
          <p className="text-gray-500">No evaluation examples yet.</p>
          <button
            type="button"
            onClick={() => setShowAddForm(true)}
            className="mt-3 text-sm font-medium text-indigo-600 hover:text-indigo-800"
          >
            Add your first example
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {examples.map((example) => {
            const exampleRuns = runs[example.id] || [];
            const isExpanded = expandedExamples.has(example.id);
            const latestRun = exampleRuns[0];

            return (
              <div
                key={example.id}
                className="bg-white border border-gray-200 rounded-lg overflow-hidden"
              >
                {/* Example Header */}
                <div className="p-4 flex items-start gap-3">
                  <button
                    type="button"
                    className="mt-1 text-gray-400 hover:text-gray-600"
                    onClick={() => toggleExpanded(example.id)}
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-800">{example.name}</h3>
                    {example.tags.length > 0 && (
                      <div className="flex gap-1 mt-1 flex-wrap">
                        {example.tags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-block bg-gray-100 text-gray-600 text-xs px-2 py-0.5 rounded-full"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRunEvaluation(example.id)}
                    disabled={running === example.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium
                      text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50
                      transition-colors"
                  >
                    {running === example.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    Run Evaluation
                  </button>
                </div>

                {/* Latest Results */}
                {latestRun && isExpanded && (
                  <div className="px-4 pb-4 border-t border-gray-100 pt-3">
                    <h4 className="text-sm font-semibold text-gray-700 mb-3">
                      Latest Results
                    </h4>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {Object.entries(latestRun.metrics).map(([key, value]) => (
                        <div
                          key={key}
                          className="p-3 bg-gray-50 rounded-lg border border-gray-200 text-center"
                        >
                          <div
                            className={`text-xl font-bold ${getConfidenceColor(value)}`}
                          >
                            {formatConfidence(value)}
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5 capitalize">
                            {key.replace(/_/g, ' ')}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

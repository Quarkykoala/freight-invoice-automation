import { useState } from 'react';
import type { FieldEvidence } from '../lib/types';
import { formatConfidence, getConfidenceColor, getConfidenceBg } from '../lib/formatters';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface EvidenceViewerProps {
  evidence: FieldEvidence | null | undefined;
  fieldName?: string;
}

export default function EvidenceViewer({ evidence, fieldName }: EvidenceViewerProps) {
  const [expanded, setExpanded] = useState(false);

  if (!evidence) {
    return (
      <div className="p-4 text-center text-gray-400 border-2 border-dashed border-gray-200 rounded-lg text-sm">
        No source evidence available for this field.
      </div>
    );
  }

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        type="button"
        className="flex items-center gap-2 w-full p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-gray-500" />
        ) : (
          <ChevronRight className="w-4 h-4 text-gray-500" />
        )}
        <span className="font-medium text-sm text-gray-700">
          Evidence{fieldName ? ` — ${fieldName.replace(/_/g, ' ')}` : ''}
        </span>
        <span
          className={`ml-auto inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium
            ${getConfidenceBg(evidence.confidence)} ${getConfidenceColor(evidence.confidence)}`}
        >
          {formatConfidence(evidence.confidence)}
        </span>
      </button>

      {expanded && (
        <div className="p-4 space-y-3 bg-white">
          {/* Extracted value */}
          <div>
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              Extracted Value
            </span>
            <p className="mt-1 text-sm text-gray-900 bg-gray-50 px-3 py-2 rounded">
              {evidence.value ?? <span className="text-gray-400 italic">null</span>}
            </p>
          </div>

          {/* Evidence text from source */}
          {evidence.evidence_text && (
            <div>
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Source Text
              </span>
              <p className="mt-1 text-sm text-gray-800 bg-yellow-50 px-3 py-2 rounded border border-yellow-100">
                {evidence.evidence_text}
              </p>
            </div>
          )}

          {/* Page & bounding box */}
          <div className="flex gap-4 text-xs text-gray-500">
            {evidence.page != null && (
              <span>
                Page: <span className="font-medium text-gray-700">{evidence.page}</span>
              </span>
            )}
            {evidence.bbox && (
              <span>
                Bounding Box: <span className="font-mono text-gray-700">{JSON.stringify(evidence.bbox)}</span>
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

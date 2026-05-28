import { Download } from 'lucide-react';
import { parseCSV } from '../lib/formatters';

interface CsvPreviewProps {
  csvContent: string;
  onDownload?: () => void;
  maxRows?: number;
}

export default function CsvPreview({ csvContent, onDownload, maxRows = 10 }: CsvPreviewProps) {
  const { headers, rows } = parseCSV(csvContent);
  const displayRows = rows.slice(0, maxRows);
  const hasMore = rows.length > maxRows;

  if (!headers.length) {
    return (
      <div className="p-6 text-center text-gray-400 border-2 border-dashed border-gray-200 rounded-lg text-sm">
        No CSV content to preview.
      </div>
    );
  }

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      {/* Header bar */}
      <div className="flex items-center justify-between p-3 bg-gray-50 border-b border-gray-200">
        <div className="text-sm text-gray-600">
          <span className="font-medium">{rows.length}</span> row{rows.length !== 1 ? 's' : ''}
          {' · '}
          <span className="font-medium">{headers.length}</span> column{headers.length !== 1 ? 's' : ''}
          {hasMore && (
            <span className="text-gray-400 ml-1">(showing first {maxRows})</span>
          )}
        </div>
        {onDownload && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium
              text-white bg-indigo-600 rounded hover:bg-indigo-700 transition-colors"
            onClick={onDownload}
          >
            <Download className="w-3.5 h-3.5" />
            Download CSV
          </button>
        )}
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-gray-100 border-b border-gray-200">
              <th className="text-left px-2 py-2 font-medium text-gray-500 w-8">#</th>
              {headers.map((h, i) => (
                <th key={i} className="text-left px-2 py-2 font-medium text-gray-600 whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, rowIdx) => (
              <tr
                key={rowIdx}
                className={`border-b border-gray-100 ${
                  rowIdx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                } hover:bg-indigo-50/30 transition-colors`}
              >
                <td className="px-2 py-1.5 text-gray-400 text-center">{rowIdx + 1}</td>
                {row.map((cell, colIdx) => (
                  <td key={colIdx} className="px-2 py-1.5 text-gray-800 max-w-xs truncate whitespace-nowrap">
                    {cell || '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Raw content toggle */}
      {hasMore && (
        <div className="p-3 bg-gray-50 border-t border-gray-200 text-center text-xs text-gray-400">
          {rows.length - maxRows} more rows available in download
        </div>
      )}
    </div>
  );
}

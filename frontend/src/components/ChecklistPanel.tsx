import { useState } from 'react';
import type { ChecklistItem as TChecklistItem } from '../lib/types';
import { CheckCircle, XCircle, AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import { getSeverityColor } from '../lib/formatters';

interface ChecklistPanelProps {
  items: TChecklistItem[];
}

const STATUS_ICONS = {
  pass: <CheckCircle className="w-4 h-4 text-green-500" />,
  fail: <XCircle className="w-4 h-4 text-red-500" />,
  warning: <AlertTriangle className="w-4 h-4 text-yellow-500" />,
};

const STATUS_COLORS = {
  pass: 'text-green-700',
  fail: 'text-red-700',
  warning: 'text-yellow-700',
};

export default function ChecklistPanel({ items }: ChecklistPanelProps) {
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});

  // Group by category, preserve order
  const grouped: Record<string, TChecklistItem[]> = {};
  for (const item of items) {
    if (!grouped[item.category]) grouped[item.category] = [];
    grouped[item.category].push(item);
  }

  const categoryLabels = Object.keys(grouped);

  const toggleCategory = (label: string) => {
    setOpenCategories((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const formatCategory = (cat: string) =>
    cat
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const categoryStatus = (categoryItems: TChecklistItem[]): 'pass' | 'fail' | 'warning' => {
    if (categoryItems.some((i) => i.status === 'fail')) return 'fail';
    if (categoryItems.some((i) => i.status === 'warning')) return 'warning';
    return 'pass';
  };

  if (items.length === 0) {
    return (
      <div className="p-6 text-center text-gray-400 border-2 border-dashed border-gray-200 rounded-lg">
        No checklist items. Run the checklist to generate validation results.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {categoryLabels.map((cat) => {
        const catItems = grouped[cat];
        const catStatus = categoryStatus(catItems);
        const isOpen = openCategories[cat];

        return (
          <div key={cat} className="border border-gray-200 rounded-lg overflow-hidden">
            <button
              type="button"
              className="flex items-center gap-2 w-full p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
              onClick={() => toggleCategory(cat)}
            >
              {isOpen ? (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-500" />
              )}
              <span className="font-semibold text-gray-700">{formatCategory(cat)}</span>
              <span className="ml-auto text-sm">{STATUS_ICONS[catStatus]}</span>
            </button>

            {isOpen && (
              <div className="divide-y divide-gray-100">
                {catItems.map((item) => (
                  <div
                    key={item.id}
                    className="px-4 py-3 hover:bg-gray-50/50 transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex-shrink-0">{STATUS_ICONS[item.status]}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={clsx('font-medium text-sm', STATUS_COLORS[item.status])}>
                            {item.label}
                          </span>
                          <span
                            className={clsx(
                              'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border',
                              getSeverityColor(item.severity),
                            )}
                          >
                            {item.severity}
                          </span>
                        </div>
                        {item.reason && (
                          <p className="text-xs text-gray-500 mt-1">{item.reason}</p>
                        )}
                        {item.field_refs.length > 0 && (
                          <div className="flex gap-1 mt-1.5 flex-wrap">
                            {item.field_refs.map((ref) => (
                              <span
                                key={ref}
                                className="inline-block bg-gray-100 text-gray-600 text-xs px-1.5 py-0.5 rounded"
                              >
                                {ref}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

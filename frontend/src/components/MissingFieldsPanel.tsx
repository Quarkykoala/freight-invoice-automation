import { CheckCircle } from 'lucide-react';

interface MissingFieldsPanelProps {
  fields: string[];
  blockingFields?: string[];
}

// Known critical fields that are blocking when missing
const BLOCKING_FIELDS = new Set([
  'invoice_number',
  'invoice_total_value',
  'invoice_currency',
  'BL_number',
  'container_numbers',
  'supplier_name',
  'importer_name',
  'consignee_name',
]);

export default function MissingFieldsPanel({ fields, blockingFields }: MissingFieldsPanelProps) {
  if (!fields || fields.length === 0) {
    return (
      <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2">
        <CheckCircle className="w-5 h-5 text-green-500" />
        <span className="text-sm font-medium text-green-700">
          No missing fields detected
        </span>
      </div>
    );
  }

  const isBlocking = (field: string) =>
    blockingFields
      ? blockingFields.includes(field)
      : BLOCKING_FIELDS.has(field);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-sm font-semibold text-gray-700">
          {fields.length} missing field{fields.length !== 1 ? 's' : ''}
        </span>
        {fields.some((f) => isBlocking(f)) && (
          <span className="text-xs font-medium text-red-600 bg-red-100 px-2 py-0.5 rounded-full">
            Blocking errors present
          </span>
        )}
      </div>

      <ul className="space-y-1.5">
        {fields.map((field) => {
          const blocking = isBlocking(field);
          return (
            <li
              key={field}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm border ${
                blocking
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-yellow-50 border-yellow-200 text-yellow-700'
              }`}
            >
              <span
                className={`inline-block w-2 h-2 rounded-full flex-shrink-0 ${
                  blocking ? 'bg-red-500' : 'bg-yellow-500'
                }`}
              />
              <span className="font-medium">{field.replace(/_/g, ' ')}</span>
              {blocking && (
                <span className="ml-auto text-xs font-semibold text-red-600">BLOCKING</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

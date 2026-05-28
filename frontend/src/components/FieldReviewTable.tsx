import { useState } from 'react';
import type { ShipmentRecord, FieldEvidence } from '../lib/types';
import {
  formatConfidence,
  formatCurrency,
  getConfidenceBg,
  getConfidenceColor,
  formatDate,
  truncate,
} from '../lib/formatters';
import { Edit2, Eye, ChevronDown, ChevronRight } from 'lucide-react';

// Logical groupings
const GROUPS = [
  {
    label: 'Document Info',
    fields: [
      'document_type',
      'document_subtype',
      'job_number',
      'shipment_reference',
    ] as (keyof ShipmentRecord)[],
  },
  {
    label: 'Invoice',
    fields: [
      'invoice_number',
      'invoice_date',
      'invoice_currency',
      'invoice_total_value',
    ] as (keyof ShipmentRecord)[],
  },
  {
    label: 'Parties',
    fields: [
      'supplier_name',
      'buyer_name',
      'importer_name',
      'consignee_name',
      'notify_party',
    ] as (keyof ShipmentRecord)[],
  },
  {
    label: 'Shipping',
    fields: [
      'BL_number',
      'MBL_number',
      'HBL_number',
      'container_numbers',
      'seal_numbers',
      'vessel_name',
      'voyage_number',
      'ETA',
      'ETD',
      'port_of_loading',
      'port_of_discharge',
      'place_of_delivery',
      'free_days',
      'last_free_day',
    ] as (keyof ShipmentRecord)[],
  },
  {
    label: 'Cargo',
    fields: [
      'gross_weight',
      'net_weight',
      'package_count',
      'package_type',
      'country_of_origin',
      'incoterm',
    ] as (keyof ShipmentRecord)[],
  },
];

interface FieldReviewTableProps {
  shipment: ShipmentRecord;
  onEdit?: (field: keyof ShipmentRecord) => void;
  onViewEvidence?: (field: keyof ShipmentRecord) => void;
}

export default function FieldReviewTable({
  shipment,
  onEdit,
  onViewEvidence,
}: FieldReviewTableProps) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(
    () => Object.fromEntries(GROUPS.map((g) => [g.label, true])),
  );

  const toggleGroup = (label: string) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const renderFieldValue = (
    field: keyof ShipmentRecord,
    value: ShipmentRecord[keyof ShipmentRecord],
  ) => {
    if (value === null || value === undefined) {
      return <span className="text-gray-400 italic">Not extracted</span>;
    }

    if (field === 'invoice_total_value' && typeof value === 'number') {
      return formatCurrency(value, shipment.invoice_currency || 'USD');
    }

    if (field === 'invoice_date' || field === 'ETA' || field === 'ETD' || field === 'last_free_day') {
      return formatDate(value as string);
    }

    if (Array.isArray(value)) {
      return (
        <span className="text-sm">
          {value.length === 0 ? (
            <span className="text-gray-400 italic">None</span>
          ) : (
            <span className="flex flex-wrap gap-1">
              {value.map((v, i) => (
                <span
                  key={i}
                  className="inline-block bg-gray-100 rounded px-2 py-0.5 text-xs"
                >
                  {String(v)}
                </span>
              ))}
            </span>
          )}
        </span>
      );
    }

    return truncate(String(value), 80);
  };

  const renderConfidence = (field: keyof ShipmentRecord) => {
    const score = shipment.confidence?.field_level?.[field];
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${getConfidenceBg(score)} ${getConfidenceColor(score)}`}
      >
        {formatConfidence(score)}
      </span>
    );
  };

  const hasEvidence = (field: keyof ShipmentRecord) => {
    const ev = shipment.evidence?.field_level?.[field as string] as FieldEvidence | undefined;
    return ev && (ev.evidence_text || ev.page != null);
  };

  const fieldLabel = (field: string) =>
    field
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <div className="space-y-4">
      {/* Overall confidence */}
      <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
        <span className="text-sm font-medium text-gray-600">Overall Confidence</span>
        <span
          className={`inline-flex items-center px-2 py-0.5 rounded-full text-sm font-bold ${getConfidenceBg(shipment.confidence?.overall)} ${getConfidenceColor(shipment.confidence?.overall)}`}
        >
          {formatConfidence(shipment.confidence?.overall)}
        </span>
      </div>

      {GROUPS.map((group) => (
        <div key={group.label} className="border border-gray-200 rounded-lg overflow-hidden">
          <button
            type="button"
            className="flex items-center gap-2 w-full p-3 bg-gray-50 hover:bg-gray-100 transition-colors"
            onClick={() => toggleGroup(group.label)}
          >
            {openGroups[group.label] ? (
              <ChevronDown className="w-4 h-4 text-gray-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-gray-500" />
            )}
            <span className="font-semibold text-gray-700">{group.label}</span>
          </button>

          {openGroups[group.label] && (
            <table className="w-full text-sm">
              <tbody>
                {group.fields.map((field, idx) => (
                  <tr
                    key={field}
                    className={`${idx % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'} border-t border-gray-100 hover:bg-blue-50/50 transition-colors`}
                  >
                    <td className="px-4 py-2.5 font-medium text-gray-600 w-48">
                      {fieldLabel(field)}
                    </td>
                    <td className="px-4 py-2.5 text-gray-900 max-w-md">
                      {renderFieldValue(field, shipment[field])}
                    </td>
                    <td className="px-4 py-2.5 w-24 text-center">
                      {renderConfidence(field)}
                    </td>
                    <td className="px-4 py-2.5 w-24 text-center">
                      {hasEvidence(field) && (
                        <button
                          type="button"
                          className="text-indigo-600 hover:text-indigo-800"
                          title="View evidence"
                          onClick={() => onViewEvidence?.(field)}
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2.5 w-16 text-center">
                      <button
                        type="button"
                        className="text-gray-400 hover:text-indigo-600 transition-colors"
                        title="Edit field"
                        onClick={() => onEdit?.(field)}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
    </div>
  );
}

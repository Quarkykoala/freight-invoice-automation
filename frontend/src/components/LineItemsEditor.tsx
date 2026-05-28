import { useState } from 'react';
import type { LineItem } from '../lib/types';
import { Plus, Trash2, AlertTriangle } from 'lucide-react';

interface LineItemsEditorProps {
  lineItems: LineItem[];
  onChange: (items: LineItem[]) => void;
}

const EMPTY_ITEM: LineItem = {
  item_description: null,
  HS_code: null,
  quantity: null,
  unit: null,
  unit_price: null,
  amount: null,
  currency: null,
  origin_country: null,
};

export default function LineItemsEditor({ lineItems, onChange }: LineItemsEditorProps) {
  const [items, setItems] = useState<LineItem[]>(
    lineItems.length === 0 ? [{ ...EMPTY_ITEM }] : lineItems.map((i) => ({ ...i })),
  );

  const update = (idx: number, field: keyof LineItem, value: string) => {
    const updated = [...items];
    const parsed = value === '' ? null : value;

    if (field === 'quantity' || field === 'unit_price' || field === 'amount') {
      (updated[idx] as Record<keyof LineItem, unknown>)[field] =
        parsed === null ? null : parseFloat(parsed);
    } else {
      (updated[idx] as Record<keyof LineItem, unknown>)[field] = parsed;
    }

    setItems(updated);
    onChange(updated);
  };

  const addRow = () => {
    const updated = [...items, { ...EMPTY_ITEM }];
    setItems(updated);
    onChange(updated);
  };

  const removeRow = (idx: number) => {
    if (items.length <= 1) return;
    const updated = items.filter((_, i) => i !== idx);
    setItems(updated);
    onChange(updated);
  };

  const validateRow = (item: LineItem) => {
    if (item.quantity && item.unit_price && item.amount) {
      const expected = item.quantity * item.unit_price;
      const diff = Math.abs(expected - item.amount);
      const threshold = Math.max(expected * 0.01, 0.01);
      return diff > threshold ? 'Amount mismatch (expected ' + expected.toFixed(2) + ')' : null;
    }
    return null;
  };

  const renderInput = (
    idx: number,
    field: keyof LineItem,
    type: 'text' | 'number' = 'text',
    placeholder?: string,
  ) => {
    const value = itemFieldValue(items[idx], field);
    const warning =
      type === 'number' && field === 'amount' ? validateRow(items[idx]) : null;

    return (
      <div className="relative">
        <input
          type={type}
          className={`w-full text-sm px-2 py-1.5 border border-gray-200 rounded
            focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400
            ${warning ? 'border-yellow-400 bg-yellow-50' : ''}`}
          value={value ?? ''}
          placeholder={placeholder || field.replace(/_/g, ' ')}
          onChange={(e) => update(idx, field, e.target.value)}
          step={type === 'number' ? '0.01' : undefined}
        />
        {warning && (
          <div className="absolute right-1 top-1/2 -translate-y-1/2">
            <span title={warning}><AlertTriangle className="w-3.5 h-3.5 text-yellow-500" /></span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <div className="p-3 bg-gray-50 flex items-center justify-between">
        <span className="font-semibold text-gray-700 text-sm">Line Items</span>
        <button
          type="button"
          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-indigo-600
            bg-indigo-50 rounded hover:bg-indigo-100 transition-colors"
          onClick={addRow}
        >
          <Plus className="w-3.5 h-3.5" />
          Add Row
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-100 border-b border-gray-200">
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs">#</th>
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs w-48">
                Description
              </th>
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs w-28">
                HS Code
              </th>
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs w-20">
                Qty
              </th>
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs w-20">
                Unit
              </th>
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs w-24">
                Unit Price
              </th>
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs w-24">
                Amount
              </th>
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs w-20">
                Currency
              </th>
              <th className="text-left px-2 py-2 font-medium text-gray-600 text-xs w-24">
                Origin
              </th>
              <th className="px-2 py-2 w-12"></th>
            </tr>
          </thead>
          <tbody>
            {items.map((_item, idx) => (
              <tr
                key={idx}
                className="border-b border-gray-100 hover:bg-blue-50/30 transition-colors"
              >
                <td className="px-2 py-1.5 text-gray-400 text-xs">{idx + 1}</td>
                <td className="px-2 py-1.5">{renderInput(idx, 'item_description', 'text', 'Item desc')}</td>
                <td className="px-2 py-1.5">{renderInput(idx, 'HS_code', 'text', 'HS code')}</td>
                <td className="px-2 py-1.5">{renderInput(idx, 'quantity', 'number', '0')}</td>
                <td className="px-2 py-1.5">{renderInput(idx, 'unit', 'text', 'pcs/kg')}</td>
                <td className="px-2 py-1.5">{renderInput(idx, 'unit_price', 'number', '0.00')}</td>
                <td className="px-2 py-1.5">{renderInput(idx, 'amount', 'number', '0.00')}</td>
                <td className="px-2 py-1.5">{renderInput(idx, 'currency', 'text', 'USD')}</td>
                <td className="px-2 py-1.5">{renderInput(idx, 'origin_country', 'text', 'CN')}</td>
                <td className="px-2 py-1.5 text-center">
                  <button
                    type="button"
                    className="text-gray-300 hover:text-red-500 transition-colors disabled:opacity-30"
                    disabled={items.length <= 1}
                    onClick={() => removeRow(idx)}
                    title="Remove row"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function itemFieldValue(item: LineItem, field: keyof LineItem): string | number | null {
  const v = item[field];
  if (v === null || v === undefined) return '';
  return v;
}

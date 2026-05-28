import { AlertTriangle, ShieldAlert, Flag, CheckCircle } from 'lucide-react';
import clsx from 'clsx';

interface RiskFlagsPanelProps {
  flags: string[];
}

const FLAG_SEVERITY: Record<string, 'high' | 'medium' | 'low'> = {
  eta_near: 'high',
  eta_missing: 'high',
  free_days_missing: 'high',
  last_free_day_missing: 'high',
  container_number_missing: 'high',
  BL_number_missing: 'high',
  invoice_number_missing: 'high',
  invoice_value_missing: 'high',
  currency_missing: 'high',
  HS_code_missing: 'high',
  multiple_containers_detected: 'medium',
  multiple_invoices_detected: 'medium',
  conflicting_dates: 'medium',
  conflicting_container_numbers: 'high',
  conflicting_invoice_values: 'high',
  low_ocr_quality: 'medium',
  missing_mandatory_customs_field: 'high',
  possible_duplicate_document: 'medium',
  charges_unclear: 'medium',
  demurrage_or_detention_risk: 'high',
  human_review_required: 'low',
};

const FLAG_LABELS: Record<string, string> = {
  eta_near: 'ETA approaching threshold',
  eta_missing: 'ETA not found',
  free_days_missing: 'Free days not specified',
  last_free_day_missing: 'Last free day not specified',
  container_number_missing: 'Container number missing',
  BL_number_missing: 'Bill of Lading number missing',
  invoice_number_missing: 'Invoice number missing',
  invoice_value_missing: 'Invoice total value missing',
  currency_missing: 'Currency not specified',
  HS_code_missing: 'HS code missing on line items',
  multiple_containers_detected: 'Multiple containers detected',
  multiple_invoices_detected: 'Multiple invoices detected',
  conflicting_dates: 'Conflicting dates found',
  conflicting_container_numbers: 'Conflicting container numbers',
  conflicting_invoice_values: 'Conflicting invoice values',
  low_ocr_quality: 'Low OCR quality detected',
  missing_mandatory_customs_field: 'Missing mandatory customs field',
  possible_duplicate_document: 'Possible duplicate document',
  charges_unclear: 'Charges unclear',
  demurrage_or_detention_risk: 'Demurrage/detention risk',
  human_review_required: 'Human review required',
};

const SEVERITY_COLORS = {
  high: 'bg-red-50 border-red-200 text-red-700',
  medium: 'bg-yellow-50 border-yellow-200 text-yellow-700',
  low: 'bg-blue-50 border-blue-200 text-blue-700',
};

const SEVERITY_ICONS = {
  high: <ShieldAlert className="w-4 h-4 text-red-500" />,
  medium: <AlertTriangle className="w-4 h-4 text-yellow-500" />,
  low: <Flag className="w-4 h-4 text-blue-500" />,
};

export default function RiskFlagsPanel({ flags }: RiskFlagsPanelProps) {
  if (!flags || flags.length === 0) {
    return (
      <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2">
        <CheckCircle className="w-5 h-5 text-green-500" />
        <span className="text-sm font-medium text-green-700">No risk flags detected</span>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {flags.map((flag) => {
        const severity = FLAG_SEVERITY[flag] || 'low';
        const label = FLAG_LABELS[flag] || flag;

        return (
          <div
            key={flag}
            className={clsx(
              'flex items-start gap-3 p-3 rounded-lg border',
              SEVERITY_COLORS[severity],
            )}
          >
            <span className="mt-0.5 flex-shrink-0">{SEVERITY_ICONS[severity]}</span>
            <div>
              <p className="text-sm font-medium">{label}</p>
              <p className="text-xs opacity-70 mt-0.5">Severity: {severity}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

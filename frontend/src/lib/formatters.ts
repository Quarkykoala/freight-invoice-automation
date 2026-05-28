import {
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';

// ─── Date ─────────────────────────────────────────────────────────────

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

export function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

// ─── Currency ─────────────────────────────────────────────────────────

export function formatCurrency(
  amount: number | null | undefined,
  currency = 'USD',
): string {
  if (amount === null || amount === undefined) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

// ─── Confidence ───────────────────────────────────────────────────────

export function formatConfidence(score: number | null | undefined): string {
  if (score === null || score === undefined) return '—';
  return `${(score * 100).toFixed(1)}%`;
}

export function getConfidenceColor(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'text-gray-400';
  if (score >= 0.9) return 'text-green-600';
  if (score >= 0.7) return 'text-yellow-600';
  return 'text-red-600';
}

export function getConfidenceBg(score: number | null | undefined): string {
  if (score === null || score === undefined) return 'bg-gray-100';
  if (score >= 0.9) return 'bg-green-100';
  if (score >= 0.7) return 'bg-yellow-100';
  return 'bg-red-100';
}

// ─── Status ───────────────────────────────────────────────────────────

export function getStatusColor(
  status: string,
): string {
  switch (status) {
    case 'pending':
      return 'bg-gray-100 text-gray-700';
    case 'processing':
      return 'bg-blue-100 text-blue-700';
    case 'review':
    case 'needs_review':
      return 'bg-yellow-100 text-yellow-700';
    case 'export_ready':
      return 'bg-green-100 text-green-700';
    case 'exported':
      return 'bg-indigo-100 text-indigo-700';
    case 'failed':
      return 'bg-red-100 text-red-700';
    case 'pass':
      return 'bg-green-100 text-green-700';
    case 'fail':
      return 'bg-red-100 text-red-700';
    case 'warning':
      return 'bg-yellow-100 text-yellow-700';
    default:
      return 'bg-gray-100 text-gray-700';
  }
}

// ─── Severity ─────────────────────────────────────────────────────────

export function getSeverityIcon(severity: string): LucideIcon {
  switch (severity) {
    case 'blocking':
      return ShieldAlert;
    case 'high':
      return AlertCircle;
    case 'medium':
      return AlertTriangle;
    case 'low':
    default:
      return CheckCircle;
  }
}

export function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'blocking':
      return 'text-red-700 bg-red-100 border-red-200';
    case 'high':
      return 'text-orange-700 bg-orange-100 border-orange-200';
    case 'medium':
      return 'text-yellow-700 bg-yellow-100 border-yellow-200';
    case 'low':
      return 'text-blue-700 bg-blue-100 border-blue-200';
    default:
      return 'text-gray-700 bg-gray-100 border-gray-200';
  }
}

// ─── String ───────────────────────────────────────────────────────────

export function truncate(str: string | null | undefined, maxLen = 50): string {
  if (!str) return '—';
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen) + '…';
}

// ─── CSV Parser (for preview) ─────────────────────────────────────────

export function parseCSV(csv: string): { headers: string[]; rows: string[][] } {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length === 0) return { headers: [], rows: [] };
  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          result.push(current);
          current = '';
        } else {
          current += ch;
        }
      }
    }
    result.push(current);
    return result;
  };
  return {
    headers: parseLine(lines[0]),
    rows: lines.slice(1).map(parseLine),
  };
}

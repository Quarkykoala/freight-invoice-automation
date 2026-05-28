import { useState, useEffect } from 'react';
import {
  CheckCircle,
  XCircle,
  Loader2,
  AlertCircle,
  Save,
  Database,
  Key,
  Settings as SettingsIcon,
} from 'lucide-react';
import { getSettingsStatus } from '../lib/api';

export default function Settings() {
  const [etaThreshold, setEtaThreshold] = useState('3');
  const [hsCodeSeverity, setHsCodeSeverity] = useState<'blocking' | 'high' | 'medium' | 'low'>('blocking');
  const [storeDebug, setStoreDebug] = useState(false);
  const [exportFormat, setExportFormat] = useState('canopus_csv');
  const [ocrModel, setOcrModel] = useState('glm-ocr');
  const [extractionModel, setExtractionModel] = useState('glm-5.1');
  const [supabaseUrl, setSupabaseUrl] = useState('');

  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Connection status indicators
  const [glmConnected, setGlmConnected] = useState<boolean | null>(null);
  const [supabaseConnected, setSupabaseConnected] = useState<boolean | null>(null);
  const [checking, setChecking] = useState(false);

  const checkConnections = async () => {
    setChecking(true);
    try {
      const res = await getSettingsStatus();
      if (res.success && res.data) {
        setGlmConnected(res.data.glm_api_key_configured);
        setSupabaseConnected(res.data.supabase_configured);
      } else {
        setGlmConnected(false);
        setSupabaseConnected(false);
      }
    } catch {
      setGlmConnected(false);
      setSupabaseConnected(false);
    } finally {
      setChecking(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(false);

    try {
      localStorage.setItem('app_settings', JSON.stringify({
        eta_threshold: parseInt(etaThreshold) || 3,
        hs_code_severity: hsCodeSeverity,
        store_debug: storeDebug,
        export_format: exportFormat,
        ocr_model: ocrModel,
        extraction_model: extractionModel,
        supabase_url: supabaseUrl,
      }));

      setSuccess(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  // Load saved settings and check status on mount
  useEffect(() => {
    // Proactively wipe glm_api_key from localStorage on component mount
    localStorage.removeItem('glm_api_key');

    try {
      const saved = localStorage.getItem('app_settings');
      if (saved) {
        const settings = JSON.parse(saved);
        if (settings.eta_threshold) setEtaThreshold(String(settings.eta_threshold));
        if (settings.hs_code_severity) setHsCodeSeverity(settings.hs_code_severity);
        if (settings.store_debug != null) setStoreDebug(settings.store_debug);
        if (settings.export_format) setExportFormat(settings.export_format);
        if (settings.ocr_model) setOcrModel(settings.ocr_model);
        if (settings.extraction_model) setExtractionModel(settings.extraction_model);
        if (settings.supabase_url) setSupabaseUrl(settings.supabase_url);
      }
    } catch {
      // Ignore parse errors
    }

    // Call checkConnections to populate connection status on mount
    checkConnections();
  }, []);

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <SettingsIcon className="w-6 h-6 text-gray-500" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure API keys, models, thresholds, and export options
          </p>
        </div>
      </div>

      {/* Error / Success */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}
      {success && (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-green-500 flex-shrink-0" />
          <p className="text-sm text-green-700">Settings saved successfully.</p>
        </div>
      )}

      {/* AI Configuration */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50">
          <h2 className="font-semibold text-gray-800 flex items-center gap-2">
            <Key className="w-4 h-4" />
            AI Configuration
          </h2>
        </div>
        <div className="p-4 space-y-4">
          {/* GLM API Key */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              GLM API Key
            </label>
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold ${
                glmConnected ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
              }`}>
                {glmConnected ? 'Configured (Read-Only)' : 'Not Configured (Read-Only)'}
              </span>
              <span className="text-xs text-gray-500">
                Managed securely in backend environment
              </span>
            </div>
          </div>

          {/* OCR Model */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              OCR Model
            </label>
            <select
              value={ocrModel}
              onChange={(e) => setOcrModel(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <option value="glm-ocr">GLM-OCR</option>
              <option value="mock_ocr">Mock OCR (dev)</option>
            </select>
          </div>

          {/* Extraction Model */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Extraction Model
            </label>
            <select
              value={extractionModel}
              onChange={(e) => setExtractionModel(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <option value="glm-5.1">GLM-5.1</option>
              <option value="glm-5">GLM-5</option>
              <option value="mock_extraction">Mock Extraction (dev)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Business Rules */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50">
          <h2 className="font-semibold text-gray-800">Business Rules</h2>
        </div>
        <div className="p-4 space-y-4">
          {/* ETA Threshold */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              ETA Near Threshold (days)
            </label>
            <input
              type="number"
              value={etaThreshold}
              onChange={(e) => setEtaThreshold(e.target.value)}
              min={1}
              max={30}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                focus:outline-none focus:ring-2 focus:ring-indigo-300"
            />
            <p className="text-xs text-gray-400 mt-1">
              Flag shipments with ETA within this many days as high risk
            </p>
          </div>

          {/* HS Code Missing Severity */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Missing HS Code Severity
            </label>
            <select
              value={hsCodeSeverity}
              onChange={(e) => setHsCodeSeverity(e.target.value as typeof hsCodeSeverity)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <option value="blocking">Blocking (prevents export)</option>
              <option value="high">High warning</option>
              <option value="medium">Medium warning</option>
              <option value="low">Low warning</option>
            </select>
          </div>

          {/* Store Debug */}
          <div className="flex items-center justify-between">
            <div>
              <label className="text-sm font-medium text-gray-700">
                Store Debug Output
              </label>
              <p className="text-xs text-gray-400 mt-0.5">
                Save raw model output and debug info in the database
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={storeDebug}
                onChange={(e) => setStoreDebug(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none peer-focus:ring-2
                peer-focus:ring-indigo-300 rounded-full peer peer-checked:after:translate-x-full
                peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px]
                after:left-[2px] after:bg-white after:border after:rounded-full after:h-4 after:w-4
                after:transition-all peer-checked:bg-indigo-600"></div>
            </label>
          </div>
        </div>
      </div>

      {/* Export Settings */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50">
          <h2 className="font-semibold text-gray-800">Export Settings</h2>
        </div>
        <div className="p-4 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Default Export Format
            </label>
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
                focus:outline-none focus:ring-2 focus:ring-indigo-300"
            >
              <option value="canopus_csv">Canopus CSV</option>
              <option value="standard_csv">Standard CSV</option>
              <option value="json">JSON</option>
            </select>
          </div>
        </div>
      </div>

      {/* Connection Status */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
          <h2 className="font-semibold text-gray-800 flex items-center gap-2">
            <Database className="w-4 h-4" />
            Connection Status
          </h2>
          <button
            type="button"
            onClick={checkConnections}
            disabled={checking}
            className="text-xs text-indigo-600 hover:text-indigo-800 disabled:opacity-50
              flex items-center gap-1"
          >
            {checking ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : null}
            Check Connections
          </button>
        </div>
        <div className="p-4 space-y-3">
          {/* GLM API */}
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <span className="text-sm font-medium text-gray-700">GLM API</span>
            {glmConnected === null ? (
              <span className="text-xs text-gray-400">Not checked</span>
            ) : glmConnected ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600">
                <CheckCircle className="w-3.5 h-3.5" /> Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600">
                <XCircle className="w-3.5 h-3.5" /> Not connected
              </span>
            )}
          </div>

          {/* Supabase */}
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <span className="text-sm font-medium text-gray-700">Supabase</span>
            {supabaseConnected === null ? (
              <span className="text-xs text-gray-400">Not checked</span>
            ) : supabaseConnected ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-green-600">
                <CheckCircle className="w-3.5 h-3.5" /> Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-600">
                <XCircle className="w-3.5 h-3.5" /> Not connected
              </span>
            )}
          </div>

          {/* Supabase URL */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">
              Supabase URL
            </label>
            <input
              type="text"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono
                focus:outline-none focus:ring-2 focus:ring-indigo-300"
              placeholder="https://xxxxx.supabase.co"
            />
          </div>
        </div>
      </div>

      {/* Save Button */}
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium text-white
          bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
      >
        {saving ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Save className="w-4 h-4" />
        )}
        Save Settings
      </button>
    </div>
  );
}

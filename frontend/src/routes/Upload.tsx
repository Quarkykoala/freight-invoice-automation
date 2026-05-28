import { useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { uploadDocument, runExtraction } from '../lib/api';
import {
  Upload as UploadIcon,
  FileText,
  AlertCircle,
  Loader2,
  CheckCircle,
  X,
} from 'lucide-react';

const DOCUMENT_TYPES = [
  { value: 'invoice', label: 'Invoice' },
  { value: 'packing_list', label: 'Packing List' },
  { value: 'bill_of_lading', label: 'Bill of Lading' },
  { value: 'noa', label: 'NOA (Notice of Arrival)' },
  { value: 'master_file', label: 'Master File' },
  { value: 'shipment_email', label: 'Shipment Email' },
  { value: 'unknown', label: 'Unknown' },
];

const ACCEPTED_EXTENSIONS = '.pdf,.jpg,.jpeg,.png,.tiff,.tif,.xlsx,.xls,.txt,.eml,.msg';

export default function Upload() {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [documentType, setDocumentType] = useState('unknown');
  const [dragOver, setDragOver] = useState(false);

  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'idle' | 'uploading' | 'extracting' | 'done'>('idle');

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      setSelectedFile(files[0]);
      setError(null);
    }
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      setSelectedFile(files[0]);
      setError(null);
    }
  }, []);

  const handleRemoveFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async () => {
    if (!selectedFile && !pastedText.trim()) {
      setError('Please select a file or paste text content.');
      return;
    }

    setStep('uploading');
    setError(null);
    setUploadProgress(0);

    try {
      let docId: string;

      if (selectedFile) {
        // Simulate progress during upload
        const progressInterval = setInterval(() => {
          setUploadProgress((prev) => Math.min(prev + 10, 90));
        }, 200);

        const res = await uploadDocument(selectedFile, documentType, pastedText || undefined);
        clearInterval(progressInterval);
        setUploadProgress(100);

        if (!res.success || !res.data) {
          throw new Error(res.error || 'Upload failed');
        }

        docId = res.data.id;
      } else {
        // Text-only upload via FormData with a blob
        const blob = new Blob([pastedText], { type: 'text/plain' });
        const file = new File([blob], 'pasted_content.txt', { type: 'text/plain' });
        const res = await uploadDocument(file, documentType, pastedText);
        setUploadProgress(100);

        if (!res.success || !res.data) {
          throw new Error(res.error || 'Upload failed');
        }

        docId = res.data.id;
      }

      // Run extraction
      setStep('extracting');
      const extractRes = await runExtraction(docId, documentType);

      if (!extractRes.success || !extractRes.data) {
        throw new Error(extractRes.error || 'Extraction failed');
      }

      setStep('done');

      const { extractionRun, shipmentRecord } = extractRes.data;

      // Navigate to review
      setTimeout(() => {
        navigate(`/review/${shipmentRecord.id}/${extractionRun.id}`);
      }, 500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      setStep('idle');
    } finally {
      // step state already reflects current status
    }
  };

  const isProcessing = step === 'uploading' || step === 'extracting';

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Upload Document</h1>
        <p className="text-sm text-gray-500 mt-1">
          Upload a freight document or paste content for extraction
        </p>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-700">{error}</p>
          </div>
        </div>
      )}

      {/* Document Type Selector */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">
          Document Type
        </label>
        <select
          value={documentType}
          onChange={(e) => setDocumentType(e.target.value)}
          disabled={isProcessing}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm
            focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400
            disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {DOCUMENT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {/* File Upload Area */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">
          File Upload
        </label>
        {!selectedFile ? (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors
              ${
                dragOver
                  ? 'border-indigo-400 bg-indigo-50'
                  : 'border-gray-300 hover:border-indigo-300 hover:bg-gray-50'
              }
              ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            <UploadIcon className="w-10 h-10 mx-auto text-gray-400 mb-3" />
            <p className="text-sm text-gray-600 font-medium">
              Drop files here or click to browse
            </p>
            <p className="text-xs text-gray-400 mt-1">
              PDF, images, Excel, text, email files
            </p>
            <p className="text-xs text-gray-300 mt-1">{ACCEPTED_EXTENSIONS}</p>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_EXTENSIONS}
              className="hidden"
              onChange={handleFileSelect}
              disabled={isProcessing}
            />
          </div>
        ) : (
          <div className="flex items-center gap-3 p-4 bg-indigo-50 border border-indigo-200 rounded-lg">
            <FileText className="w-6 h-6 text-indigo-500" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{selectedFile.name}</p>
              <p className="text-xs text-gray-500">
                {(selectedFile.size / 1024).toFixed(1)} KB
              </p>
            </div>
            {!isProcessing && (
              <button
                type="button"
                onClick={handleRemoveFile}
                className="text-gray-400 hover:text-red-500 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Pasted Text Area */}
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1.5">
          Or paste email / OCR text
        </label>
        <textarea
          value={pastedText}
          onChange={(e) => setPastedText(e.target.value)}
          disabled={isProcessing}
          rows={8}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono
            focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-400
            disabled:opacity-50 disabled:cursor-not-allowed resize-y"
          placeholder="Paste document text, OCR output, or email content here..."
        />
      </div>

      {/* Upload Progress */}
      {isProcessing && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>
              {step === 'uploading' ? 'Uploading document...' : 'Running extraction...'}
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {step === 'done' && (
        <div className="flex items-center gap-2 text-sm text-green-600">
          <CheckCircle className="w-5 h-5" />
          <span>Processing complete. Navigating to review...</span>
        </div>
      )}

      {/* Submit Button */}
      <button
        type="button"
        onClick={handleSubmit}
        disabled={isProcessing || (!selectedFile && !pastedText.trim())}
        className="w-full px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 rounded-lg
          hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-300
          disabled:opacity-50 disabled:cursor-not-allowed transition-colors
          flex items-center justify-center gap-2"
      >
        {isProcessing ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            {step === 'uploading' ? 'Uploading...' : 'Extracting...'}
          </>
        ) : (
          <>Run Extraction</>
        )}
      </button>
    </div>
  );
}

import { useState, useRef } from 'react';

const ACCOUNT_COLUMNS = [
  { value: 'name', label: 'Name *' },
  { value: 'address', label: 'Address' },
  { value: 'city', label: 'City' },
  { value: 'state', label: 'State' },
  { value: 'zip', label: 'Zip' },
  { value: 'phone', label: 'Phone' },
  { value: 'email', label: 'Email' },
  { value: 'website', label: 'Website' },
  { value: 'type', label: 'Type' },
  { value: 'annual_revenue', label: 'Annual Revenue' },
  { value: 'employee_count', label: 'Employee Count' },
  { value: 'notes', label: 'Notes' },
  { value: 'status', label: 'Status' },
  { value: '', label: '— Skip this column —' },
];

export default function ImportAccounts() {
  const [step, setStep] = useState('upload'); // upload | map | importing | done
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({});
  const [clearExisting, setClearExisting] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');
  const fileRef = useRef();

  function handleFile(f) {
    if (!f) return;
    setFile(f);
    setError(null);
  }

  async function handlePreview() {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/import/accounts/preview', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Preview failed');
      setPreview(data);
      setMapping(data.mapping);
      setStep('map');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleImport() {
    setStep('importing');
    setProgress('Uploading and importing…');
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mapping', JSON.stringify(mapping));
      fd.append('clearExisting', String(clearExisting));
      const res = await fetch('/api/import/accounts', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      setResult(data);
      setStep('done');
    } catch (e) {
      setError(e.message);
      setStep('map');
    }
  }

  function reset() {
    setStep('upload');
    setFile(null);
    setPreview(null);
    setMapping({});
    setResult(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  return (
    <div className="max-w-3xl mx-auto p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Import Accounts</h1>
      <p className="text-sm text-gray-500 mb-6">Upload an Excel (.xlsx) or CSV file to import restaurants in bulk.</p>

      {/* Steps indicator */}
      <div className="flex items-center gap-2 mb-8 text-sm">
        {['Upload', 'Map Columns', 'Import'].map((label, i) => {
          const stepKeys = ['upload', 'map', 'importing'];
          const active = stepKeys.indexOf(step) >= i;
          return (
            <div key={label} className="flex items-center gap-2">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${active ? 'bg-[#0176D3] text-white' : 'bg-gray-200 text-gray-500'}`}>
                {i + 1}
              </div>
              <span className={active ? 'font-semibold text-gray-800' : 'text-gray-400'}>{label}</span>
              {i < 2 && <span className="text-gray-300 mx-1">→</span>}
            </div>
          );
        })}
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
      )}

      {/* Step 1: Upload */}
      {step === 'upload' && (
        <div className="bg-white border border-gray-200 rounded-xl p-6">
          <label
            className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-[#0176D3] hover:bg-blue-50/30 transition-colors"
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); handleFile(e.dataTransfer.files[0]); }}
          >
            <svg className="w-10 h-10 text-gray-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            {file ? (
              <span className="text-sm font-medium text-[#0176D3]">{file.name}</span>
            ) : (
              <>
                <span className="text-sm font-medium text-gray-600">Drop your file here or click to browse</span>
                <span className="text-xs text-gray-400 mt-1">Supports .xlsx and .csv</span>
              </>
            )}
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
              onChange={e => handleFile(e.target.files[0])} />
          </label>

          <div className="mt-5 flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
              <input type="checkbox" checked={clearExisting} onChange={e => setClearExisting(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-[#0176D3]" />
              Replace existing accounts (delete all current accounts first)
            </label>
          </div>

          <button
            onClick={handlePreview}
            disabled={!file || loading}
            className="mt-5 w-full py-2.5 rounded-lg text-white font-semibold text-sm transition-colors disabled:opacity-40"
            style={{ background: '#0176D3' }}
          >
            {loading ? 'Reading file…' : 'Continue →'}
          </button>
        </div>
      )}

      {/* Step 2: Map columns */}
      {step === 'map' && preview && (
        <div className="space-y-5">
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-gray-900">Map Columns</h2>
              <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                {preview.total.toLocaleString()} rows detected
              </span>
            </div>
            <p className="text-sm text-gray-500 mb-4">We auto-detected the column mapping below. Adjust if anything looks wrong.</p>

            <div className="space-y-2">
              {preview.headers.map(header => (
                <div key={header} className="flex items-center gap-3">
                  <span className="w-48 text-sm text-gray-700 truncate font-mono bg-gray-50 px-2 py-1 rounded border border-gray-200 flex-shrink-0">
                    {header}
                  </span>
                  <span className="text-gray-400 text-sm">→</span>
                  <select
                    value={mapping[header] || ''}
                    onChange={e => setMapping(m => ({ ...m, [header]: e.target.value }))}
                    className="flex-1 text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#0176D3]"
                  >
                    {ACCOUNT_COLUMNS.map(c => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Preview table */}
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <h2 className="font-semibold text-gray-900 mb-3">Preview (first 5 rows)</h2>
            <div className="overflow-x-auto">
              <table className="text-xs w-full">
                <thead>
                  <tr className="border-b border-gray-100">
                    {preview.headers.map(h => (
                      <th key={h} className="text-left py-1.5 px-2 text-gray-500 font-medium whitespace-nowrap">
                        {h}
                        {mapping[h] && <span className="ml-1 text-[#0176D3]">({mapping[h]})</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.preview.map((row, i) => (
                    <tr key={i} className="border-b border-gray-50">
                      {preview.headers.map(h => (
                        <td key={h} className="py-1.5 px-2 text-gray-700 max-w-[200px] truncate">{String(row[h] || '')}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={reset} className="px-4 py-2.5 text-sm font-medium text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50">
              ← Back
            </button>
            <button
              onClick={handleImport}
              disabled={!Object.values(mapping).includes('name')}
              className="flex-1 py-2.5 rounded-lg text-white font-semibold text-sm transition-colors disabled:opacity-40"
              style={{ background: '#0176D3' }}
            >
              {clearExisting
                ? `Import ${preview.total.toLocaleString()} accounts (replace existing)`
                : `Import ${preview.total.toLocaleString()} accounts (add to existing)`}
            </button>
          </div>
          {!Object.values(mapping).includes('name') && (
            <p className="text-xs text-red-500 text-center">You must map at least one column to "Name"</p>
          )}
        </div>
      )}

      {/* Step 3: Importing */}
      {step === 'importing' && (
        <div className="bg-white border border-gray-200 rounded-xl p-10 text-center">
          <div className="w-12 h-12 border-4 border-[#0176D3] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-700 font-medium">{progress}</p>
          <p className="text-sm text-gray-400 mt-1">This may take a moment for large files…</p>
        </div>
      )}

      {/* Done */}
      {step === 'done' && result && (
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center">
          <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-7 h-7 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-1">Import Complete</h2>
          <p className="text-gray-500 text-sm mb-4">
            <span className="font-semibold text-gray-800">{result.imported.toLocaleString()}</span> accounts imported
            {result.skipped > 0 && `, ${result.skipped} rows skipped (no name)`}
          </p>
          <div className="flex justify-center gap-3">
            <a href="/accounts" className="px-5 py-2 rounded-lg text-white text-sm font-semibold" style={{ background: '#0176D3' }}>
              View Accounts →
            </a>
            <button onClick={reset} className="px-5 py-2 rounded-lg text-sm font-medium text-gray-600 border border-gray-300 hover:bg-gray-50">
              Import Another File
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

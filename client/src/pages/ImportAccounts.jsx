import { useState, useRef, useEffect } from 'react';

const ACCOUNT_COLUMNS = [
  { value: 'name', label: 'Name *' },
  { value: 'cuisine', label: 'Cuisine' },
  { value: 'segment', label: 'Segment' },
  { value: 'unit_count', label: 'Number of Units' },
  { value: 'purchase_potential', label: 'Purchase Potential' },
  { value: 'contact_name', label: 'Point of Contact (creates contact)' },
  { value: 'distributor', label: 'Distributor (matched by name)' },
  { value: 'rep', label: 'Rep (added to notes)' },
  { value: 'gpo', label: 'GPO (added to notes)' },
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
  const [clearExisting, setClearExisting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState('');
  const fileRef = useRef();
  const firstMapping = useRef(true);

  // Re-run the preview when the user edits the column mapping so the
  // account count and parsed sample stay accurate.
  useEffect(() => {
    if (step !== 'map' || !file) return;
    if (firstMapping.current) { firstMapping.current = false; return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      setRefreshing(true);
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('mapping', JSON.stringify(mapping));
        const res = await fetch('/api/import/accounts/preview', { method: 'POST', body: fd });
        const data = await res.json();
        if (!cancelled && res.ok) setPreview(p => ({ ...p, accountCount: data.accountCount, skipped: data.skipped, groupedByCuisine: data.groupedByCuisine, accountsPreview: data.accountsPreview }));
      } finally {
        if (!cancelled) setRefreshing(false);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [mapping]); // eslint-disable-line react-hooks/exhaustive-deps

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
      firstMapping.current = true;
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
      <h1 className="text-2xl font-semibold tracking-tight text-gray-900 mb-1">Import Accounts</h1>
      <p className="text-sm text-gray-500 mb-6">Upload an Excel (.xlsx) or CSV file to import restaurants in bulk. Pivot-table exports like the Chicago accounts sheet are supported: cuisine and segment rows are read as groupings, not accounts.</p>

      {/* Steps indicator */}
      <div className="flex items-center gap-2 mb-8 text-sm">
        {['Upload', 'Map Columns', 'Import'].map((label, i) => {
          const stepKeys = ['upload', 'map', 'importing'];
          const active = stepKeys.indexOf(step) >= i;
          return (
            <div key={label} className="flex items-center gap-2">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${active ? 'bg-[#3B8060] text-white' : 'bg-gray-200 text-gray-500'}`}>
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
            className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-[#3B8060] hover:bg-blue-50/30 transition-colors"
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); handleFile(e.dataTransfer.files[0]); }}
          >
            <svg className="w-10 h-10 text-gray-400 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            {file ? (
              <span className="text-sm font-medium text-[#3B8060]">{file.name}</span>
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
                className="w-4 h-4 rounded border-gray-300 text-[#3B8060]" />
              Replace existing accounts (delete all current accounts first)
            </label>
          </div>
          {clearExisting ? (
            <p className="mt-2 text-xs text-red-600">This also deletes the opportunities, call targets and other records linked to current accounts.</p>
          ) : (
            <p className="mt-2 text-xs text-gray-500">Accounts with a name already in the CRM are updated instead of duplicated.</p>
          )}
          <button
            onClick={handlePreview}
            disabled={!file || loading}
            className="mt-5 w-full py-2.5 rounded-lg text-white font-semibold text-sm transition-colors disabled:opacity-40"
            style={{ background: '#3B8060' }}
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
                {preview.accountCount.toLocaleString()} accounts in {preview.total.toLocaleString()} rows{refreshing ? ' …' : ''}
              </span>
            </div>
            {preview.groupedByCuisine && (
              <p className="text-sm text-[#3B8060] bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 mb-3">
                Pivot-table export detected. Lowercase group rows are saved as each account's cuisine and segment, and {preview.skipped} blank/total rows are skipped.
              </p>
            )}
            <p className="text-sm text-gray-500 mb-4">We auto-detected the column mapping below. Adjust if anything looks wrong. Unmapped columns (such as product actuals and estimates) are not imported.</p>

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
                    className="flex-1 text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#3B8060]"
                  >
                    {ACCOUNT_COLUMNS.map(c => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          {/* Parsed accounts preview */}
          <div className="bg-white border border-gray-200 rounded-xl p-5">
            <h2 className="font-semibold text-gray-900 mb-3">Accounts to import (first {preview.accountsPreview.length})</h2>
            <div className="overflow-x-auto">
              <table className="text-xs w-full">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-gray-500">
                    <th className="py-1.5 px-2 font-medium">Name</th>
                    <th className="py-1.5 px-2 font-medium">Cuisine</th>
                    <th className="py-1.5 px-2 font-medium">Segment</th>
                    <th className="py-1.5 px-2 font-medium text-right">Units</th>
                    <th className="py-1.5 px-2 font-medium text-right">Purchase Potential</th>
                    <th className="py-1.5 px-2 font-medium">City</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.accountsPreview.map((a, i) => (
                    <tr key={i} className="border-b border-gray-50 text-gray-700">
                      <td className="py-1.5 px-2 max-w-[200px] truncate">{a.name}</td>
                      <td className="py-1.5 px-2">{a.cuisine || '—'}</td>
                      <td className="py-1.5 px-2">{a.segment || '—'}</td>
                      <td className="py-1.5 px-2 text-right">{a.unit_count ?? '—'}</td>
                      <td className="py-1.5 px-2 text-right">{a.purchase_potential != null ? '$' + Math.round(a.purchase_potential).toLocaleString() : '—'}</td>
                      <td className="py-1.5 px-2">{a.city || '—'}</td>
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
              disabled={!Object.values(mapping).includes('name') || refreshing || !preview.accountCount}
              className="flex-1 py-2.5 rounded-lg text-white font-semibold text-sm transition-colors disabled:opacity-40"
              style={{ background: '#3B8060' }}
            >
              {clearExisting
                ? `Import ${preview.accountCount.toLocaleString()} accounts (replace existing)`
                : `Import ${preview.accountCount.toLocaleString()} accounts (add to existing)`}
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
          <div className="w-12 h-12 border-4 border-[#3B8060] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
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
            <span className="font-semibold text-gray-800">{result.imported.toLocaleString()}</span> new accounts imported
            {result.updated > 0 && <>, <span className="font-semibold text-gray-800">{result.updated.toLocaleString()}</span> existing accounts updated</>}
            {result.contactsCreated > 0 && `, ${result.contactsCreated} contacts created`}
            {result.skipped > 0 && `. ${result.skipped} blank or total rows skipped`}
          </p>
          {result.unmatchedDistributors?.length > 0 && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 mb-4">
              No distributor found named: {result.unmatchedDistributors.join(', ')}. Add them on the Distributors page and re-import to link them.
            </p>
          )}
          <div className="flex justify-center gap-3">
            <a href="/accounts" className="px-5 py-2 rounded-lg text-white text-sm font-semibold" style={{ background: '#3B8060' }}>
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

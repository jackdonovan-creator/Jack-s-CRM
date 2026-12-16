import { useState } from 'react';
import { api } from '../api';
import { localISO, localToday } from '../lib/dates';

export default function TeamEmailModal({ authorId, divisionId, onClose }) {
  const [synopsis, setSynopsis]   = useState('');
  const [dateFrom, setDateFrom]   = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return localISO(d);
  });
  const [dateTo, setDateTo]       = useState(localToday());
  const [loading, setLoading]     = useState(false);
  const [draft, setDraft]         = useState(null);   // { subject, body }
  const [editBody, setEditBody]   = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [copied, setCopied]       = useState(false);
  const [error, setError]         = useState(null);

  async function handleGenerate() {
    if (!synopsis.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api.generateTeamEmail({
        author_id:   authorId,
        division_id: divisionId || null,
        synopsis:    synopsis.trim(),
        date_from:   dateFrom,
        date_to:     dateTo,
      });
      setDraft(result);
      setEditSubject(result.subject);
      setEditBody(result.body);
    } catch (e) {
      setError(e.message || 'Generation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function handleCopy() {
    const text = `Subject: ${editSubject}\n\n${editBody}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  const placeholders = [
    'Write a weekly summary of the team\'s activities and a look ahead at next week.',
    'Summarize this week\'s wins and set expectations for the upcoming week.',
    'Highlight top performers, key deals closed, and upcoming trade shows.',
    'Write an energizing end-of-week note covering results and next steps.',
  ];
  const placeholder = placeholders[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* Panel */}
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <span className="text-2xl">✉️</span>
            <div>
              <h2 className="font-semibold text-gray-900 text-lg leading-tight">Draft Team Email</h2>
              <p className="text-xs text-gray-500">Claude will pull team data and write the email for you</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>

        <div className="overflow-y-auto flex-1">
          {!draft ? (
            /* ── Compose step ── */
            <div className="p-6 space-y-5">
              {/* Period */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1.5">
                  Period to summarise
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="date" value={dateFrom}
                    onChange={e => setDateFrom(e.target.value)}
                    className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  />
                  <span className="text-gray-400 text-sm">to</span>
                  <input
                    type="date" value={dateTo}
                    onChange={e => setDateTo(e.target.value)}
                    className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-400"
                  />
                </div>
              </div>

              {/* Synopsis */}
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1.5">
                  What do you want to say?
                  <span className="ml-1 font-normal normal-case text-gray-400">(Claude will handle the rest)</span>
                </label>
                <textarea
                  rows={5}
                  value={synopsis}
                  onChange={e => setSynopsis(e.target.value)}
                  placeholder={placeholder}
                  className="w-full text-sm border border-gray-200 rounded-xl px-4 py-3 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400 placeholder-gray-300"
                />
                {/* Quick-fill chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {[
                    'Weekly summary + look ahead at next week',
                    'Highlight top performers and key wins',
                    'Upcoming trade shows and prep notes',
                    'Pipeline update and closing priorities',
                  ].map(chip => (
                    <button
                      key={chip}
                      onClick={() => setSynopsis(chip)}
                      className="text-xs px-2.5 py-1 rounded-full bg-gray-100 hover:bg-brand-50 hover:text-brand-700 text-gray-600 transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
                  {error}
                </div>
              )}
            </div>
          ) : (
            /* ── Result step ── */
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1">Subject</label>
                <input
                  type="text"
                  value={editSubject}
                  onChange={e => setEditSubject(e.target.value)}
                  className="w-full text-sm font-medium border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-brand-400"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wide mb-1">Body</label>
                <textarea
                  rows={16}
                  value={editBody}
                  onChange={e => setEditBody(e.target.value)}
                  className="w-full text-sm font-mono border border-gray-200 rounded-xl px-4 py-3 resize-none focus:outline-none focus:ring-2 focus:ring-brand-400 leading-relaxed"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between gap-3">
          {!draft ? (
            <>
              <button onClick={onClose} className="text-sm text-gray-500 hover:text-gray-700">
                Cancel
              </button>
              <button
                onClick={handleGenerate}
                disabled={!synopsis.trim() || loading}
                className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2 rounded-lg transition-colors"
              >
                {loading ? (
                  <>
                    <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Generating…
                  </>
                ) : (
                  <>✨ Generate with Claude</>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => { setDraft(null); setError(null); }}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                ← Regenerate
              </button>
              <div className="flex items-center gap-2">
                <button onClick={onClose} className="text-sm text-gray-500 hover:text-gray-700 px-3 py-2">
                  Close
                </button>
                <button
                  onClick={handleCopy}
                  className="flex items-center gap-1.5 text-sm font-medium border border-gray-300 hover:border-brand-400 hover:text-brand-700 text-gray-700 px-4 py-2 rounded-lg transition-colors"
                >
                  {copied ? '✓ Copied!' : '📋 Copy to clipboard'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

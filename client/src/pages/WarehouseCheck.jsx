import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useUser } from '../context/UserContext';
import { REGISTRY_ROLES, locationLabel, Pill, when } from '../components/samples/shared';

const STATUS = {
  missing: { label: 'Missing', cls: 'bg-red-100 text-red-700' },
  low: { label: 'Below baseline', cls: 'bg-amber-100 text-amber-800' },
  ok: { label: 'OK', cls: 'bg-green-100 text-green-700' },
};
const CONFIDENCE = { high: 'text-green-700', medium: 'text-amber-700', low: 'text-gray-500' };

// Pull evenly spaced still frames from a video file in the browser, so only
// a few megabytes of JPEGs are uploaded instead of the whole video.
async function extractFrames(file, onProgress, maxSide = 1280) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error("This browser can't read that video. Try an MP4 or MOV file."));
    });
    // Some phones only paint frames after playback has started once.
    try { await video.play(); video.pause(); } catch { /* autoplay blocked; seeking still works */ }
    const duration = Number.isFinite(video.duration) ? video.duration : 60;
    const count = Math.max(12, Math.min(40, Math.round(duration / 3)));
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    const frames = [];
    for (let i = 0; i < count; i++) {
      const t = (duration * (i + 0.5)) / count;
      await new Promise((resolve) => {
        const done = () => { video.removeEventListener('seeked', done); resolve(); };
        video.addEventListener('seeked', done);
        video.currentTime = t;
        setTimeout(done, 4000); // don't hang on a frame that never seeks
      });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      frames.push(canvas.toDataURL('image/jpeg', 0.8));
      onProgress(i + 1, count);
    }
    return { frames, duration };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function isMonday() { return new Date().getDay() === 1; }

export default function WarehouseCheck() {
  const { currentUser } = useUser();
  const [walks, setWalks] = useState([]);
  const [current, setCurrent] = useState(null);
  const [stage, setStage] = useState('');
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const canUpload = REGISTRY_ROLES.includes(currentUser?.role);

  const loadList = () => api.getWalkthroughs().then(w => { setWalks(w); return w; });
  useEffect(() => { loadList().then(w => { if (w[0]) setCurrent(w[0]); }); }, []);

  // Poll while Claude is working.
  useEffect(() => {
    if (current?.status !== 'analyzing') return;
    const t = setInterval(async () => {
      const w = await api.getWalkthrough(current.id);
      if (w.status !== 'analyzing') { setCurrent(w); setStage(''); loadList(); }
    }, 3000);
    return () => clearInterval(t);
  }, [current?.id, current?.status]);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setFlash('');
    try {
      setStage('Reading the video…');
      const { frames } = await extractFrames(file, (n, total) => setStage(`Reading the video: frame ${n} of ${total}`));
      setStage('Uploading frames…');
      const w = await api.uploadWalkthrough({ user_id: currentUser.id, video_name: file.name, frames });
      setStage(w.status === 'analyzing' ? 'Claude is checking the shelves against the baseline. This usually takes a minute or two.' : '');
      setCurrent(w);
      loadList();
    } catch (err) { setError(err.message); setStage(''); }
  };

  const applyCounts = async () => {
    setBusy(true); setError('');
    try {
      const r = await api.applyWalkthroughCounts(current.id, { user_id: currentUser.id });
      setCurrent(r.walkthrough);
      setFlash(`Updated ${r.changed} count${r.changed === 1 ? '' : 's'} in the registry.`);
    } catch (err) { setError(err.message); }
    setBusy(false);
  };

  const draftReorders = async () => {
    setBusy(true); setError('');
    try {
      const r = await api.draftWalkthroughReorders(current.id, { user_id: currentUser.id });
      setCurrent(await api.getWalkthrough(current.id));
      setFlash(r.orders.length
        ? `Drafted ${r.orders.length} sample order${r.orders.length === 1 ? '' : 's'} (${r.orders.map(o => o.manufacturer_name).join(', ')}). They're waiting for approval on Sample orders.`
        : 'Nothing new to order: everything short is already requested or on order.');
    } catch (err) { setError(err.message); }
    setBusy(false);
  };

  const res = current?.result;
  const short = res ? res.items.filter(i => i.status !== 'ok') : [];
  const groups = res ? ['missing', 'low', 'ok'].map(k => [k, res.items.filter(i => i.status === k)]) : [];

  return (
    <div className="p-6 space-y-5 max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Monday warehouse walkthrough</h1>
          <p className="text-sm text-gray-500 max-w-2xl">
            Every Monday, film a slow walk past the freezer, fridge and warehouse shelves: open each door, pause on labels, one to three minutes is plenty.
            Claude compares what it sees with the baseline and lists what's missing so you can reorder it.
          </p>
        </div>
        {canUpload && (
          <div className="flex flex-col items-end gap-1">
            <input ref={fileRef} type="file" accept="video/*" capture="environment" className="hidden" onChange={onFile} />
            <button className="btn-primary" disabled={!!stage} onClick={() => fileRef.current?.click()}>🎥 Record or upload video</button>
            {isMonday() && <span className="text-xs font-semibold text-amber-700">It's Monday: walkthrough day</span>}
          </div>
        )}
      </div>

      {stage && (
        <div className="card px-4 py-3 flex items-center gap-3 text-sm text-gray-700">
          <span className="w-4 h-4 rounded-full border-2 border-[#D14614] border-t-transparent animate-spin" />{stage}
        </div>
      )}
      {error && <div className="card px-4 py-3 text-sm bg-red-50 border-red-200 text-red-700">{error}</div>}
      {flash && <div className="card px-4 py-3 text-sm bg-green-50 border-green-200 text-green-800">{flash} {flash.includes('approval') && <Link className="font-semibold underline" to="/samples/orders">Review them</Link>}</div>}

      {current?.status === 'failed' && (
        <div className="card px-4 py-3 text-sm bg-red-50 border-red-200 text-red-700">This walkthrough couldn't be checked: {current.error}</div>
      )}

      {current?.status === 'ready' && res && (
        <div className="space-y-4">
          <div className="card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {current.user_name} · {when(current.created_at)} · {current.frame_count} frames{current.video_name ? ` from ${current.video_name}` : ''}
                </div>
                <div className="text-lg font-bold text-gray-900 mt-1">
                  {short.length ? `${res.items.filter(i => i.status === 'missing').length} missing, ${res.items.filter(i => i.status === 'low').length} below baseline` : 'Everything on the baseline was there'}
                </div>
                {res.summary && <p className="text-sm text-gray-700 mt-1 max-w-3xl">{res.summary}</p>}
              </div>
              {canUpload && (
                <div className="flex gap-2">
                  {!current.demo && <button className="btn-neutral" disabled={busy || current.counts_applied} onClick={applyCounts}>{current.counts_applied ? '✓ Counts updated' : 'Update registry counts'}</button>}
                  {short.length > 0 && <button className="btn-primary" disabled={busy} onClick={draftReorders}>{current.reorders_drafted ? 'Draft reorders again' : `Draft reorders for ${short.length}`}</button>}
                </div>
              )}
            </div>
            {current.demo === 1 && (
              <p className="mt-3 text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded px-3 py-2">
                Demo result: Claude isn't connected on this server yet (no ANTHROPIC_API_KEY), so these counts were copied from the registry instead of read from the video.
              </p>
            )}
          </div>

          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-500 border-b border-gray-100">
                  <th className="text-left px-4 py-2 font-medium">Sample</th>
                  <th className="text-left px-4 py-2 font-medium">Kept in</th>
                  <th className="text-right px-4 py-2 font-medium">Claude counted</th>
                  <th className="text-right px-4 py-2 font-medium">Registry said</th>
                  <th className="text-right px-4 py-2 font-medium">Baseline</th>
                  <th className="text-left px-4 py-2 font-medium">Status</th>
                  <th className="text-left px-4 py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody>
                {groups.flatMap(([, list]) => list).map(i => (
                  <tr key={i.item_id} className="border-b border-gray-50 last:border-0">
                    <td className="px-4 py-2">
                      <div className="font-medium text-gray-900">{i.name}</div>
                      <div className="text-xs text-gray-500">{i.manufacturer_name}</div>
                    </td>
                    <td className="px-4 py-2 text-gray-600">{locationLabel(i.location).label}</td>
                    <td className="px-4 py-2 text-right font-semibold">{i.estimated_count}</td>
                    <td className="px-4 py-2 text-right text-gray-500">{i.registry_qty}</td>
                    <td className="px-4 py-2 text-right">{i.par_qty}</td>
                    <td className="px-4 py-2"><Pill cls={STATUS[i.status].cls}>{STATUS[i.status].label}</Pill></td>
                    <td className="px-4 py-2 text-xs"><span className={CONFIDENCE[i.confidence]}>{i.confidence} confidence</span>{i.note ? ` · ${i.note}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {res.unlisted?.length > 0 && (
            <div className="card p-4 text-sm">
              <div className="font-semibold text-gray-800 mb-1">Also seen, not on the baseline</div>
              <ul className="list-disc ml-5 text-gray-700">{res.unlisted.map((u, i) => <li key={i}>{u}</li>)}</ul>
            </div>
          )}
        </div>
      )}

      {!current && !stage && (
        <div className="card p-8 text-center text-gray-500 text-sm">No walkthroughs yet. Record the first one on Monday.</div>
      )}

      {walks.length > 1 && (
        <div className="card">
          <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50"><h3 className="font-semibold text-gray-800 text-sm">Past walkthroughs</h3></div>
          {walks.map(w => (
            <button key={w.id} onClick={() => setCurrent(w)}
              className={`w-full text-left px-4 py-2 border-b border-gray-50 last:border-0 text-sm flex justify-between hover:bg-blue-50/40 ${current?.id === w.id ? 'bg-blue-50/60' : ''}`}>
              <span>{when(w.created_at)} · {w.user_name}</span>
              <span className="text-gray-500">
                {w.status === 'ready' ? `${w.result.items.filter(i => i.status !== 'ok').length} short${w.demo ? ' (demo)' : ''}` : w.status === 'failed' ? 'Failed' : 'Checking…'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

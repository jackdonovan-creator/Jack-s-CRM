import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { locationLabel, ORDER_STATUS, Pill, Stat, when, plural } from '../components/samples/shared';

export default function SampleSummary() {
  const [s, setS] = useState(null);
  useEffect(() => { api.getSampleSummary().then(setS); }, []);
  if (!s) return <div className="p-8 text-center text-gray-500">Loading…</div>;
  const t = s.totals;
  const lw = s.last_walkthrough;

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Samples summary</h1>
          <p className="text-sm text-gray-500">What's in house, what's on the way, and what's below the baseline we always keep.</p>
        </div>
        <div className="text-sm text-gray-600">
          Last warehouse walkthrough: {lw ? <Link to="/samples/walkthrough" className="text-[#3B8060] hover:underline">{when(lw.created_at)} by {lw.user_name}</Link> : <span className="text-amber-700 font-semibold">none yet</span>}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="In house" value={t.units_in_house} sub={`${t.items} products`} />
        <Stat label="Baseline stocked" value={`${t.baseline_ok} of ${t.baseline_items}`} tone={t.below_baseline ? 'amber' : 'green'} />
        <Stat label="Below baseline" value={t.below_baseline} sub={`${t.out_of_stock} out completely`} tone={t.below_baseline ? 'red' : 'green'} />
        <Stat label="On order" value={t.on_order_units} sub={`${t.on_order_orders} order${t.on_order_orders === 1 ? '' : 's'} sent to reps`} tone="blue" />
        <Stat label="Waiting for approval" value={t.requested_units} sub={`${t.requested_orders} request${t.requested_orders === 1 ? '' : 's'}`} tone={t.requested_orders ? 'amber' : undefined} />
      </div>

      <div className="grid md:grid-cols-3 gap-3">
        {s.by_location.map(l => {
          const meta = locationLabel(l.location);
          const okPct = l.baseline_items ? Math.round(100 * (l.baseline_items - l.below_baseline) / l.baseline_items) : 100;
          return (
            <div key={l.location} className="card p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-gray-900">{meta.icon} {meta.label}</h3>
                <span className="text-sm text-gray-500">{l.units} units · {l.items} products</span>
              </div>
              <div className="mt-3 h-2 rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${okPct}%`, background: okPct === 100 ? '#2E844A' : okPct >= 75 ? '#A96404' : '#BA0517' }} />
              </div>
              <div className="text-xs text-gray-600 mt-1.5">
                {l.baseline_items - l.below_baseline} of {l.baseline_items} baseline items stocked
                {l.below_baseline > 0 && <span className="text-red-700 font-semibold"> · {l.below_baseline} short{l.out_of_stock ? `, ${l.out_of_stock} out` : ''}</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div className="card overflow-x-auto">
        <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50"><h3 className="font-semibold text-gray-800 text-sm">Below baseline</h3></div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-gray-500 border-b border-gray-100">
              <th className="text-left px-4 py-2 font-medium">Sample</th>
              <th className="text-left px-4 py-2 font-medium">Kept in</th>
              <th className="text-right px-4 py-2 font-medium">In house</th>
              <th className="text-right px-4 py-2 font-medium">Baseline</th>
              <th className="text-right px-4 py-2 font-medium">Requested / on order</th>
              <th className="text-right px-4 py-2 font-medium">Still to order</th>
            </tr>
          </thead>
          <tbody>
            {s.below_baseline.map(i => (
              <tr key={i.id} className="border-b border-gray-50 last:border-0">
                <td className="px-4 py-2">
                  <div className="font-medium text-gray-900">{i.name}</div>
                  <div className="text-xs text-gray-500">{i.manufacturer_name}</div>
                </td>
                <td className="px-4 py-2 text-gray-600">{locationLabel(i.location).label}</td>
                <td className={`px-4 py-2 text-right font-semibold ${i.qty_on_hand === 0 ? 'text-red-700' : 'text-amber-700'}`}>{i.qty_on_hand}</td>
                <td className="px-4 py-2 text-right">{i.par_qty}</td>
                <td className="px-4 py-2 text-right text-blue-700">{i.on_order || '—'}</td>
                <td className="px-4 py-2 text-right">{i.reorder_qty ? <span className="font-semibold text-red-700">{i.reorder_qty}</span> : <span className="text-green-700">Covered</span>}</td>
              </tr>
            ))}
            {!s.below_baseline.length && <tr><td colSpan={6} className="px-4 py-6 text-center text-green-700">Everything is at baseline.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="grid md:grid-cols-2 gap-3">
        <div className="card">
          <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50"><h3 className="font-semibold text-gray-800 text-sm">Open orders</h3></div>
          {s.open_orders.map(o => (
            <div key={o.id} className="px-4 py-2.5 border-b border-gray-50 last:border-0 text-sm">
              <div className="flex items-center gap-2"><span className="font-medium text-gray-900">{o.manufacturer_name}</span><Pill cls={ORDER_STATUS[o.status].cls}>{ORDER_STATUS[o.status].label}</Pill></div>
              <div className="text-gray-600">{o.lines.map(l => `${l.qty} × ${l.name}`).join(', ')}</div>
              <div className="text-xs text-gray-500">{o.requested_by_name}{o.account_name ? ` for ${o.account_name}` : ''} · {when(o.sent_at || o.created_at)}</div>
            </div>
          ))}
          {!s.open_orders.length && <div className="px-4 py-6 text-center text-sm text-gray-500">No open orders.</div>}
        </div>
        <div className="card">
          <div className="px-4 py-2.5 border-b border-gray-100 bg-gray-50"><h3 className="font-semibold text-gray-800 text-sm">Pulled for calls, last 30 days</h3></div>
          {s.recent_pulls.map(p => (
            <div key={p.id} className="px-4 py-2 border-b border-gray-50 last:border-0 text-sm flex justify-between gap-3">
              <span><span className="text-gray-900">{plural(-p.change)} {p.item_name}</span>{p.account_name && <span className="text-gray-500"> for {p.account_name}</span>}</span>
              <span className="text-xs text-gray-500 whitespace-nowrap">{p.user_name} · {when(p.created_at)}</span>
            </div>
          ))}
          {!s.recent_pulls.length && <div className="px-4 py-6 text-center text-sm text-gray-500">No samples pulled.</div>}
        </div>
      </div>
    </div>
  );
}

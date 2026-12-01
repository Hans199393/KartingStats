import { motion } from 'framer-motion';
import { SERIES_META, fmtDate, headToHead, useData, type Driver } from '../data';
import { DriverSearch, EloCompareChart, PageTitle, PosBadge } from '../ui';

interface Metric {
  label: string;
  get: (d: Driver) => number | null;
  fmt?: (v: number) => string;
  lowerBetter?: boolean;
}

const METRICS: Metric[] = [
  { label: 'Ranking Elo', get: (d) => d.elo, fmt: (v) => Math.round(v).toString() },
  { label: 'Szczyt Elo', get: (d) => d.elo_peak, fmt: (v) => Math.round(v).toString() },
  { label: 'Wyścigi', get: (d) => d.stats.races },
  { label: 'Wygrane', get: (d) => d.stats.wins },
  { label: '% wygranych', get: (d) => (d.stats.races ? (d.stats.wins / d.stats.races) * 100 : 0), fmt: (v) => `${v.toFixed(1)}%` },
  { label: 'Podia', get: (d) => d.stats.podiums },
  { label: '% podiów', get: (d) => (d.stats.races ? (d.stats.podiums / d.stats.races) * 100 : 0), fmt: (v) => `${v.toFixed(1)}%` },
  { label: 'Top 5', get: (d) => d.stats.top5 },
  { label: 'Top 10', get: (d) => d.stats.top10 },
  { label: 'Średnie miejsce', get: (d) => d.stats.avg_pos, fmt: (v) => v.toFixed(2), lowerBetter: true },
  { label: 'Tytuły', get: (d) => d.stats.titles },
  { label: 'Podia w klasyfikacjach', get: (d) => d.stats.season_podiums },
  { label: 'Pole position', get: (d) => d.stats.poles },
  { label: 'Najszybsze okrążenia', get: (d) => d.stats.best_laps },
];

function Row({ m, a, b }: { m: Metric; a: Driver; b: Driver }) {
  const va = m.get(a);
  const vb = m.get(b);
  const fmt = m.fmt ?? ((v: number) => String(v));
  const better = va === null || vb === null || va === vb ? 0 : (va > vb ? 1 : -1) * (m.lowerBetter ? -1 : 1);
  const total = (va ?? 0) + (vb ?? 0);
  const share = total > 0 ? ((m.lowerBetter ? vb ?? 0 : va ?? 0) / total) * 100 : 50;
  return (
    <div className="px-4 py-2.5">
      <div className="flex items-center justify-between text-sm">
        <span className={`w-24 font-extrabold tabular-nums ${better === 1 ? 'text-emerald-300' : 'text-slate-300'}`}>{va === null ? '—' : fmt(va)}</span>
        <span className="label text-center">{m.label}</span>
        <span className={`w-24 text-right font-extrabold tabular-nums ${better === -1 ? 'text-emerald-300' : 'text-slate-300'}`}>{vb === null ? '—' : fmt(vb)}</span>
      </div>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-white/5">
        <motion.div initial={{ width: 0 }} animate={{ width: `${share}%` }} transition={{ duration: 0.8 }} className="bg-violet-400" />
        <div className="flex-1 bg-sky-400" />
      </div>
    </div>
  );
}

export default function Compare({ aId, bId }: { aId?: string; bId?: string }) {
  const { byId, raceIndex, eventById } = useData();
  const a = aId ? byId.get(aId) : undefined;
  const b = bId ? byId.get(bId) : undefined;
  const go = (x?: string, y?: string) => (location.hash = `#/compare/${x ?? ''}/${y ?? ''}`.replace(/\/+$/, ''));

  const h = a && b ? headToHead(raceIndex, a, b) : null;
  const perSeries =
    a && b
      ? Object.keys(SERIES_META)
          .map((s) => ({ s, h: headToHead(raceIndex, a, b, (rid) => eventById.get(rid.split('|')[0])?.series === s) }))
          .filter((x) => x.h.shared > 0)
      : [];
  const shared =
    a && b
      ? a.results
          .filter((r) => raceIndex.get(r.r)?.has(b.id))
          .map((r) => ({ r, other: raceIndex.get(r.r)!.get(b.id)! }))
          .sort((x, y) => (y.r.d ?? '').localeCompare(x.r.d ?? ''))
      : [];

  return (
    <div>
      <PageTitle title="Porównanie kierowców" sub="Statystyki obok siebie, bilans bezpośredni we wspólnych wyścigach oraz porównanie rozwoju Elo." />
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        {[
          { cur: a, set: (d: Driver) => go(d.id, bId), color: 'text-violet-300', label: 'Kierowca A' },
          { cur: b, set: (d: Driver) => go(aId, d.id), color: 'text-sky-300', label: 'Kierowca B' },
        ].map((slot) => (
          <div key={slot.label} className="card p-4">
            <div className="label mb-2">{slot.label}</div>
            {slot.cur ? (
              <div className="mb-3 flex items-center justify-between">
                <a href={`#/driver/${slot.cur.id}`} className={`text-2xl font-black ${slot.color}`}>{slot.cur.name}</a>
                <span className="text-sm text-slate-400">Elo {slot.cur.elo ? Math.round(slot.cur.elo) : '—'}</span>
              </div>
            ) : null}
            <DriverSearch onPick={slot.set} placeholder={slot.cur ? 'Zmień kierowcę...' : 'Wybierz kierowcę...'} />
          </div>
        ))}
      </div>

      {a && b && h && (
        <div className="space-y-6">
          <div className="card p-6">
            <div className="label mb-4 text-center">Bilans bezpośredni ({h.shared} wspólnych wyścigów)</div>
            <div className="flex items-center justify-center gap-6 sm:gap-12">
              <div className="text-center">
                <div className="text-5xl font-black tabular-nums text-violet-300">{h.ahead}</div>
                <div className="text-xs text-slate-400">{a.name} przed</div>
              </div>
              <div className="text-center text-slate-500">
                <div className="text-2xl font-bold tabular-nums">{h.tied}</div>
                <div className="text-xs">remisy</div>
              </div>
              <div className="text-center">
                <div className="text-5xl font-black tabular-nums text-sky-300">{h.behind}</div>
                <div className="text-xs text-slate-400">{b.name} przed</div>
              </div>
            </div>
            {perSeries.length > 0 && (
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {perSeries.map((x) => (
                  <div key={x.s} className="rounded-xl bg-white/5 p-3 text-center" style={{ borderTop: `2px solid ${SERIES_META[x.s].color}` }}>
                    <div className="text-xs font-semibold" style={{ color: SERIES_META[x.s].color }}>{SERIES_META[x.s].label}</div>
                    <div className="mt-1 text-lg font-extrabold tabular-nums text-white">
                      <span className="text-violet-300">{x.h.ahead}</span> : <span className="text-sky-300">{x.h.behind}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{x.h.shared} wspólnych</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="flex justify-between border-b border-white/10 px-4 py-3 text-sm font-bold">
                <span className="text-violet-300">{a.name}</span>
                <span className="text-sky-300">{b.name}</span>
              </div>
              {METRICS.map((m) => (
                <Row key={m.label} m={m} a={a} b={b} />
              ))}
            </div>
            <div className="card p-5">
              <div className="label mb-2">Rozwój Elo</div>
              <EloCompareChart a={a} b={b} />
              <div className="mt-2 flex gap-4 text-xs">
                <span className="text-violet-300">● {a.name}</span>
                <span className="text-sky-300">● {b.name}</span>
              </div>
            </div>
          </div>

          <div className="card overflow-x-auto">
            <div className="label border-b border-white/10 px-4 py-3">Wspólne wyścigi</div>
            <table className="w-full min-w-[520px]">
              <thead>
                <tr>
                  <th className="th">Wyścig</th>
                  <th className="th">Data</th>
                  <th className="th text-center text-violet-300">{a.name}</th>
                  <th className="th text-center text-sky-300">{b.name}</th>
                </tr>
              </thead>
              <tbody>
                {shared.slice(0, 150).map(({ r, other }) => (
                  <tr key={r.r} className="border-t border-white/5">
                    <td className="td text-slate-200">
                      {eventById.get(r.e)?.name} <span className="text-slate-500">· {r.h ?? r.n}</span>
                    </td>
                    <td className="td text-slate-400">{fmtDate(r.d, eventById.get(r.e)?.approx_dates)}</td>
                    <td className="td text-center"><PosBadge p={r.p} approx={!!r.a} size="sm" /></td>
                    <td className="td text-center"><PosBadge p={other.p} approx={!!other.a} size="sm" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {shared.length > 150 && <div className="p-3 text-xs text-slate-500">Pokazano 150 najnowszych z {shared.length}.</div>}
          </div>
        </div>
      )}
      {(!a || !b) && <div className="card grid h-40 place-items-center text-slate-400">Wybierz dwóch kierowców, aby zobaczyć porównanie.</div>}
    </div>
  );
}

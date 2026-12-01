import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { SERIES_META, fmtDate, useData, type KEvent } from '../data';
import { DriverLink, PageTitle, PosBadge, SeriesChip } from '../ui';

const PODIUM = [
  { pos: 2, h: 'h-20', tone: 'from-slate-300/20 to-slate-300/5', ring: 'ring-slate-300/40', text: 'text-slate-200' },
  { pos: 1, h: 'h-28', tone: 'from-amber-400/30 to-amber-400/5', ring: 'ring-amber-300/60', text: 'text-amber-300' },
  { pos: 3, h: 'h-16', tone: 'from-orange-500/25 to-orange-500/5', ring: 'ring-orange-400/50', text: 'text-orange-300' },
];

function EventPodium({ ev }: { ev: KEvent }) {
  const { byId } = useData();
  const [expanded, setExpanded] = useState(false);
  const classes = [...new Set(ev.standings.map((s) => s.cls))];
  const [cls, setCls] = useState('OPEN');
  const open = ev.standings.filter((s) => s.cls === 'OPEN');
  const full = ev.standings.filter((s) => s.cls === cls).sort((a, b) => a.pos - b.pos);
  const others = ['MASTERS', 'JUNIOR']
    .map((cls) => ({ cls, w: ev.standings.find((s) => s.cls === cls && s.pos === 1) }))
    .filter((x) => x.w);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card flex flex-col p-5" style={{ borderTop: `3px solid ${SERIES_META[ev.series].color}` }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <a href={`#/events/${ev.id}`} className="text-lg font-extrabold leading-tight text-white transition hover:text-violet-300">
            {ev.name}
          </a>
          <div className="mt-0.5 text-xs text-slate-400">{fmtDate(ev.date_start, ev.approx_dates)}</div>
        </div>
        <SeriesChip series={ev.series} />
      </div>

      <div className="mt-5 grid flex-1 grid-cols-3 items-end gap-2">
        {PODIUM.map((slot) => {
          const s = open.find((x) => x.pos === slot.pos);
          const d = s ? byId.get(s.d) : undefined;
          return (
            <div key={slot.pos} className="flex flex-col items-center text-center">
              {d && s ? (
                <>
                  <DriverLink d={d} className="mb-0.5 line-clamp-2 text-sm leading-tight" />
                  <div className="mb-2 text-[11px] tabular-nums text-slate-500">{s.total != null ? `${s.total} pkt` : ' '}</div>
                </>
              ) : (
                <div className="mb-2 h-8" />
              )}
              <div className={`flex w-full items-start justify-center rounded-t-xl bg-gradient-to-b pt-2 ring-1 ${slot.tone} ${slot.ring} ${slot.h}`}>
                <PosBadge p={slot.pos} size="md" />
              </div>
            </div>
          );
        })}
      </div>

      {others.length > 0 && (
        <div className="mt-4 space-y-1 border-t border-white/10 pt-3 text-xs">
          {others.map(({ cls, w }) => {
            const d = byId.get(w!.d);
            return (
              <div key={cls} className="flex items-center justify-between gap-2">
                <span className="font-bold uppercase tracking-wide text-slate-500">{cls === 'MASTERS' ? 'Masters' : 'Junior'}</span>
                {d && <DriverLink d={d} className="text-xs" />}
              </div>
            );
          })}
        </div>
      )}

      <button onClick={() => setExpanded((v) => !v)} className="mt-4 rounded-lg bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10">
        {expanded ? 'Zwiń klasyfikację ▴' : `Pokaż całą klasyfikację (${open.length}) ▾`}
      </button>
      {expanded && (
        <div className="mt-3 overflow-hidden rounded-lg border border-white/10">
          {classes.length > 1 && (
            <div className="flex gap-1 border-b border-white/10 p-2">
              {classes.map((c) => (
                <button key={c} onClick={() => setCls(c)} className={`rounded-full px-3 py-1 text-[11px] font-bold ${cls === c ? 'bg-violet-500 text-white' : 'bg-white/5 text-slate-300'}`}>
                  {c}
                </button>
              ))}
            </div>
          )}
          <div className="max-h-80 overflow-y-auto">
            {full.map((s) => {
              const d = byId.get(s.d);
              if (!d) return null;
              return (
                <div key={s.d + s.pos} className="flex items-center gap-3 border-b border-white/5 px-3 py-1.5 last:border-0">
                  <PosBadge p={s.pos} size="sm" />
                  <DriverLink d={d} className="flex-1 text-sm" />
                  <span className="text-xs tabular-nums text-slate-400">{s.total ?? '—'} pkt</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </motion.div>
  );
}

export default function Winners() {
  const { data, byId } = useData();
  const [series, setSeries] = useState('ALL');
  const [showAllHall, setShowAllHall] = useState(false);

  const events = useMemo(
    () =>
      (data?.events ?? [])
        .filter((e) => series === 'ALL' || e.series === series)
        .sort((a, b) => (b.date_start ?? '').localeCompare(a.date_start ?? '')),
    [data, series],
  );

  const hall = useMemo(() => {
    const m = new Map<string, [number, number, number]>();
    for (const e of events) {
      for (const s of e.standings) {
        if (s.cls !== 'OPEN' || s.pos > 3) continue;
        const row = m.get(s.d) ?? [0, 0, 0];
        row[s.pos - 1]++;
        m.set(s.d, row);
      }
    }
    return [...m.entries()].sort((a, b) => b[1][0] - a[1][0] || b[1][1] - a[1][1] || b[1][2] - a[1][2]);
  }, [events]);
  const hallShown = showAllHall ? hall : hall.slice(0, 10);

  if (!data) return null;

  return (
    <div>
      <PageTitle title="Zwycięzcy i podia" sub="Podium każdej ligi i turnieju (klasyfikacja generalna OPEN) oraz tabela medalowa. Zwycięzcy Masters i Junior są pod podium." />
      <div className="mb-6 flex flex-wrap gap-1.5">
        {['ALL', ...Object.keys(SERIES_META)].map((s) => (
          <button
            key={s}
            onClick={() => setSeries(s)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${series === s ? 'bg-violet-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}
          >
            {s === 'ALL' ? 'Wszystko' : SERIES_META[s].label}
          </button>
        ))}
      </div>

      <section className="mb-8">
        <h3 className="mb-3 text-xl font-bold text-white">Tabela medalowa</h3>
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[420px]">
            <thead className="border-b border-white/10">
              <tr>
                <th className="th w-12">#</th>
                <th className="th">Kierowca</th>
                <th className="th text-center">
                  <PosBadge p={1} size="sm" />
                </th>
                <th className="th text-center">
                  <PosBadge p={2} size="sm" />
                </th>
                <th className="th text-center">
                  <PosBadge p={3} size="sm" />
                </th>
                <th className="th text-right">Razem</th>
              </tr>
            </thead>
            <tbody>
              {hallShown.map(([id, [g, s, b]], i) => {
                const d = byId.get(id);
                if (!d) return null;
                return (
                  <tr key={id} className="border-b border-white/5 transition hover:bg-white/[0.05]">
                    <td className="td font-bold text-slate-500">{i + 1}</td>
                    <td className="td">
                      <DriverLink d={d} />
                    </td>
                    <td className="td text-center font-bold tabular-nums text-amber-300">{g || '—'}</td>
                    <td className="td text-center font-bold tabular-nums text-slate-200">{s || '—'}</td>
                    <td className="td text-center font-bold tabular-nums text-orange-300">{b || '—'}</td>
                    <td className="td text-right tabular-nums text-slate-300">{g + s + b}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {hall.length > 10 && (
            <button onClick={() => setShowAllHall((v) => !v)} className="w-full border-t border-white/10 py-3 text-sm font-semibold text-violet-300 transition hover:bg-white/[0.05]">
              {showAllHall ? 'Zwiń tabelę ▴' : `Pokaż całą tabelę (${hall.length}) ▾`}
            </button>
          )}
        </div>
      </section>

      <section>
        <h3 className="mb-3 text-xl font-bold text-white">Podia imprez ({events.length})</h3>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {events.map((e) => (
            <EventPodium key={e.id} ev={e} />
          ))}
        </div>
      </section>
    </div>
  );
}

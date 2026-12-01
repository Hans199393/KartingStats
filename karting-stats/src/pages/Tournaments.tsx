import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { SERIES_META, fmtDate, posText, useData, type KEvent } from '../data';
import { DriverLink, PageTitle, PosBadge, SeriesChip } from '../ui';

function EventDetail({ ev }: { ev: KEvent }) {
  const { byId } = useData();
  const classes = [...new Set(ev.standings.map((s) => s.cls))];
  const [cls, setCls] = useState('OPEN');
  const [round, setRound] = useState<string | null>(null);
  const standings = ev.standings.filter((s) => s.cls === (classes.includes(cls) ? cls : 'OPEN'));
  const activeRound = ev.rounds.find((r) => r.rid === round);

  return (
    <motion.div key={ev.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <div className="card p-6" style={{ borderTop: `3px solid ${SERIES_META[ev.series].color}` }}>
        <SeriesChip series={ev.series} />
        <h3 className="mt-2 text-3xl font-black tracking-tight text-white">{ev.name}</h3>
        <div className="mt-1 text-sm text-slate-400">
          {fmtDate(ev.date_start, ev.approx_dates)} – {fmtDate(ev.date_end, ev.approx_dates)} · {ev.rounds.length} {ev.series === 'PCC' || ev.series === 'RTT' ? 'biegów' : 'rund'}
          {ev.approx_dates && <span className="ml-2 text-amber-300/80">(daty przybliżone, bo plik ich nie podaje)</span>}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="label">Klasyfikacja końcowa</div>
            {classes.length > 1 && (
              <div className="flex gap-1">
                {classes.map((c) => (
                  <button key={c} onClick={() => setCls(c)} className={`rounded-full px-3 py-1 text-[11px] font-bold ${cls === c ? 'bg-violet-500 text-white' : 'bg-white/5 text-slate-300'}`}>
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="max-h-[560px] overflow-y-auto">
            {standings.map((s) => {
              const d = byId.get(s.d);
              if (!d) return null;
              return (
                <div key={s.d + s.pos} className="flex items-center gap-3 border-b border-white/5 px-4 py-2">
                  <PosBadge p={s.pos} size="sm" />
                  <DriverLink d={d} className="flex-1 text-sm" />
                  <span className="text-sm tabular-nums text-slate-300">{s.total ?? '—'} pkt</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-white/10 px-4 py-3">
            <div className="label">{ev.series === 'PCC' || ev.series === 'RTT' ? 'Biegi (serie, półfinały, finał)' : 'Rundy'}: kliknij, aby zobaczyć wyniki</div>
          </div>
          <div className="flex flex-wrap gap-1.5 border-b border-white/10 p-3">
            {ev.rounds.map((r) => (
              <button key={r.rid} onClick={() => setRound(r.rid)} className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${round === r.rid ? 'bg-violet-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>
                {r.heat ?? r.name.replace('Runda ', 'R')}
              </button>
            ))}
          </div>
          <div className="max-h-[480px] overflow-y-auto">
            {!activeRound && <div className="p-6 text-sm text-slate-400">Wybierz rundę, aby zobaczyć miejsca kierowców, a potem otwórz jej szczegóły z rozpisanym Elo.</div>}
            {activeRound && (
              <div>
                <div className="flex items-center justify-between gap-3 px-4 py-2 text-xs text-slate-400">
                  <span>{activeRound.name} · {fmtDate(activeRound.date, ev.approx_dates)} · {activeRound.results.length} startujących</span>
                  <a href={`#/race/${encodeURIComponent(activeRound.rid)}`} className="shrink-0 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-violet-400">
                    Szczegóły wyścigu i Elo →
                  </a>
                </div>
                {activeRound.results.map((x) => {
                  const d = byId.get(x.d);
                  if (!d) return null;
                  return (
                    <div key={x.d} className="flex items-center gap-3 border-t border-white/5 px-4 py-1.5">
                      <PosBadge p={x.p} approx={!!x.a} size="sm" />
                      <DriverLink d={d} className="flex-1 text-sm" />
                      <span className="text-xs tabular-nums text-slate-500">{x.pt != null ? `${x.pt} pkt` : posText(x.p, x.a)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function Tournaments({ eventId }: { eventId?: string }) {
  const { data, eventById } = useData();
  const selected = eventId ? eventById.get(eventId) : undefined;
  const groups = useMemo(() => {
    const g = new Map<string, KEvent[]>();
    for (const e of data?.events ?? []) g.set(e.series, [...(g.get(e.series) ?? []), e]);
    for (const list of g.values()) list.sort((a, b) => (a.date_start ?? '').localeCompare(b.date_start ?? ''));
    return g;
  }, [data]);
  if (!data) return null;

  return (
    <div>
      <PageTitle title="Turnieje i ligi" sub="Każda impreza z klasyfikacją końcową i wynikami każdej rundy, sesji lub biegu." />
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <aside className="space-y-4">
          {Object.keys(SERIES_META).filter((s) => groups.has(s)).map((s) => (
            <div key={s} className="card p-3">
              <div className="mb-2 flex items-center gap-2 px-1">
                <span className="h-2 w-2 rounded-full" style={{ background: SERIES_META[s].color }} />
                <span className="label">{SERIES_META[s].label}</span>
              </div>
              {groups.get(s)!.map((e) => (
                <a key={e.id} href={`#/events/${e.id}`} className={`block rounded-lg px-3 py-2 text-sm font-semibold transition ${eventId === e.id ? 'bg-violet-500/25 text-white' : 'text-slate-300 hover:bg-white/[0.06]'}`}>
                  {e.name.replace('Pomorska Liga Kartingowa - ', '').replace('Północna Liga Kartingowa', 'PLK')}
                </a>
              ))}
            </div>
          ))}
        </aside>
        <div>{selected ? <EventDetail ev={selected} /> : <div className="card grid h-64 place-items-center text-slate-400">Wybierz turniej lub sezon z listy.</div>}</div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SERIES_META, fmtDate, headToHead, posText, useData, type Result } from '../data';
import { DriverSearch, EloChart, PageTitle, PosBadge, SeriesChip, StatCard } from '../ui';

const medal = (p: number) => (p === 1 ? 'text-amber-300' : p === 2 ? 'text-slate-200' : p === 3 ? 'text-orange-300' : 'text-slate-300');

export default function DriverProfile({ id }: { id: string }) {
  const { data, byId, eventById, raceIndex } = useData();
  const driver = byId.get(id);
  const [open, setOpen] = useState<string | null>(null);

  const rivals = useMemo(() => {
    if (!driver || !data) return [];
    const counts = new Map<string, number>();
    for (const r of driver.results) {
      const field = raceIndex.get(r.r);
      if (!field) continue;
      for (const did of field.keys()) if (did !== driver.id) counts.set(did, (counts.get(did) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([did]) => {
        const other = byId.get(did)!;
        return { other, h: headToHead(raceIndex, driver, other) };
      });
  }, [driver, data, raceIndex, byId]);

  if (!driver || !data) {
    return (
      <div className="card p-8 text-center text-slate-300">
        Nie znaleziono kierowcy. <a href="#/ranking" className="text-violet-300 underline">Wróć do rankingu</a>
      </div>
    );
  }

  const s = driver.stats;
  const eloAfter = new Map(driver.elo_hist.map((h) => [`${h[2]}|${h[3]}`, h[1]]));
  const dist = [...Array.from({ length: 20 }, (_, i) => String(i + 1)), '21+'].map((k) => ({ pos: k, n: driver.dist[k] ?? 0 }));
  const byEvent = new Map<string, Result[]>();
  for (const r of driver.results) byEvent.set(r.e, [...(byEvent.get(r.e) ?? []), r]);
  const eventOrder = [...byEvent.keys()].sort((a, b) => (eventById.get(b)?.date_start ?? '').localeCompare(eventById.get(a)?.date_start ?? ''));
  const standings = [...driver.standings].sort((a, b) => (eventById.get(b.e)?.date_start ?? '').localeCompare(eventById.get(a.e)?.date_start ?? ''));
  const winPct = s.races ? (s.wins / s.races) * 100 : 0;

  return (
    <div className="space-y-6">
      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card relative overflow-hidden p-6 sm:p-8">
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-violet-500/25 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div>
            <div className="label">Profil kierowcy</div>
            <h1 className="mt-1 text-4xl font-black tracking-tight text-white sm:text-5xl">{driver.name}</h1>
            <div className="mt-2 text-sm text-slate-400">
              {fmtDate(s.first_date)} – {fmtDate(s.last_date)} · {s.events} turniejów i sezonów
            </div>
            {driver.variants.length > 1 && <div className="mt-1 text-xs text-slate-500">Zapisy w plikach: {driver.variants.join(' · ')}</div>}
            <div className="mt-4 flex gap-3">
              <a href={`#/compare/${driver.id}`} className="rounded-xl bg-violet-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-violet-400">
                Porównaj z kimś
              </a>
            </div>
          </div>
          <div className="flex gap-8">
            <div>
              <div className="label">Elo</div>
              <div className="text-5xl font-black tabular-nums text-amber-300">{driver.elo ? Math.round(driver.elo) : '—'}</div>
              <div className="text-xs text-slate-400">szczyt {driver.elo_peak ? Math.round(driver.elo_peak) : '—'}</div>
            </div>
            <div>
              <div className="label">Miejsce w rankingu</div>
              <div className="text-5xl font-black tabular-nums text-white">{driver.elo_rank ? `#${driver.elo_rank}` : '—'}</div>
              <div className="text-xs text-slate-400">{driver.elo_rank ? 'wśród klasyfikowanych (10+ wyścigów)' : 'poniżej 10 wyścigów'}</div>
            </div>
          </div>
        </div>
      </motion.section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <StatCard label="Wyścigi" value={s.races} accent="#38bdf8" />
        <StatCard label="Wygrane" value={s.wins} sub={`${winPct.toFixed(1)}% wyścigów`} accent="#f5c542" delay={0.03} />
        <StatCard label="Podia" value={s.podiums} sub={`${s.races ? ((s.podiums / s.races) * 100).toFixed(0) : 0}%`} accent="#fb923c" delay={0.06} />
        <StatCard label="Top 5 / Top 10" value={`${s.top5} / ${s.top10}`} accent="#a78bfa" delay={0.09} />
        <StatCard label="Średnie miejsce" value={s.avg_pos} decimals={2} sub={`najlepsze: ${s.best}`} accent="#34d399" delay={0.12} />
        <StatCard label="Tytuły" value={s.titles} sub={`${s.season_podiums} podiów w klasyfikacji`} accent="#fb7185" delay={0.15} />
        <StatCard label="Pole position" value={s.poles} sub="gdzie dane o kwalifikacjach" accent="#22d3ee" delay={0.18} />
        <StatCard label="Najszybsze okrążenia" value={s.best_laps} sub="gdzie dane o BL" accent="#e879f9" delay={0.21} />
        <StatCard label="LPR" value={driver.lpr} decimals={0} sub={driver.lpr_rank ? `#${driver.lpr_rank} w rankingu LPR` : 'brak generalki'} accent="#38bdf8" delay={0.27} />
        <StatCard label="Średnio pokonuje" value={s.avg_field_pct !== null ? `${(100 - s.avg_field_pct).toFixed(0)}%` : null} sub="stawki w wyścigu" accent="#facc15" delay={0.24} />
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="card p-5">
          <div className="label mb-2">Rozwój rankingu Elo</div>
          <EloChart driver={driver} />
        </div>
        <div className="card p-5">
          <div className="label mb-2">Rozkład miejsc (każdy wyścig)</div>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={dist} margin={{ left: -24, right: 4, top: 8 }}>
              <XAxis dataKey="pos" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
              <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,0.06)' }} contentStyle={{ background: '#12121f', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 12, color: '#fff' }} formatter={(v) => [`${v} wyścigów`, 'Liczba']} labelFormatter={(l) => `Miejsce ${l}`} />
              <Bar dataKey="n" radius={[4, 4, 0, 0]} isAnimationActive animationDuration={900}>
                {dist.map((d) => (
                  <Cell key={d.pos} fill={d.pos === '1' ? '#f5c542' : d.pos === '2' ? '#cbd5e1' : d.pos === '3' ? '#e08a4b' : '#6366f1'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section>
        <h3 className="mb-3 text-xl font-bold text-white">Statystyki według serii</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Object.entries(driver.by_series).map(([k, v]) => (
            <div key={k} className="card p-4" style={{ borderTop: `3px solid ${SERIES_META[k].color}` }}>
              <SeriesChip series={k} />
              <div className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
                <span className="text-slate-400">Wyścigi</span>
                <span className="text-right font-bold text-white">{v.races}</span>
                <span className="text-slate-400">Wygrane</span>
                <span className="text-right font-bold text-amber-300">{v.wins}</span>
                <span className="text-slate-400">Podia</span>
                <span className="text-right font-bold text-white">{v.podiums}</span>
                <span className="text-slate-400">Śr. miejsce</span>
                <span className="text-right font-bold text-white">{v.avg_pos.toFixed(2)}</span>
                <span className="text-slate-400">Najlepsze</span>
                <span className="text-right font-bold text-white">{v.best}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h3 className="mb-3 text-lg font-bold text-white">Osiągnięcia: klasyfikacje końcowe</h3>
          <div className="space-y-1.5">
            {standings.map((st) => {
              const ev = eventById.get(st.e)!;
              return (
                <a key={st.e + st.cls} href={`#/events/${st.e}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition hover:bg-white/[0.06]">
                  <PosBadge p={st.pos} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-sm font-semibold ${medal(st.pos)}`}>{ev.name}{st.cls !== 'OPEN' ? ` (${st.cls})` : ''}</div>
                    <div className="text-[11px] text-slate-500">{st.total ?? '—'} pkt · miejsce {st.pos} z {st.of}</div>
                  </div>
                  <SeriesChip series={ev.series} />
                </a>
              );
            })}
            {standings.length === 0 && <div className="text-sm text-slate-400">Brak klasyfikacji.</div>}
          </div>
        </div>
        <div className="card p-5">
          <h3 className="mb-3 text-lg font-bold text-white">Najczęstsi rywale (bilans bezpośredni)</h3>
          <div className="space-y-1.5">
            {rivals.map(({ other, h }) => {
              const pct = h.shared ? (h.ahead / h.shared) * 100 : 0;
              return (
                <a key={other.id} href={`#/compare/${driver.id}/${other.id}`} className="block rounded-lg px-2 py-1.5 transition hover:bg-white/[0.06]">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold text-white">{other.name}</span>
                    <span className="text-xs text-slate-400">
                      <span className="font-bold text-emerald-300">{h.ahead}</span> – <span className="font-bold text-rose-300">{h.behind}</span> ({h.shared} wspólnych)
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-rose-500/40">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8 }} className="h-full rounded-full bg-emerald-400" />
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      </section>

      <section>
        <h3 className="mb-3 text-xl font-bold text-white">Wszystkie wyścigi ({s.races})</h3>
        <div className="space-y-2">
          {eventOrder.map((eid) => {
            const ev = eventById.get(eid)!;
            const rows = byEvent.get(eid)!;
            const best = Math.min(...rows.map((r) => r.p));
            const isOpen = open === eid;
            return (
              <div key={eid} className="card overflow-hidden">
                <button onClick={() => setOpen(isOpen ? null : eid)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/[0.05]">
                  <SeriesChip series={ev.series} />
                  <span className="flex-1 font-semibold text-white">{ev.name}</span>
                  <span className="hidden text-xs text-slate-400 sm:block">{rows.length} wyścigów · najlepsze: {best}</span>
                  <span className="text-slate-400">{isOpen ? '▴' : '▾'}</span>
                </button>
                {isOpen && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-x-auto border-t border-white/10">
                    <table className="w-full min-w-[560px]">
                      <thead>
                        <tr>
                          <th className="th">Runda / sesja</th>
                          <th className="th">Data</th>
                          <th className="th text-center">Miejsce</th>
                          <th className="th text-right">Stawka</th>
                          <th className="th text-right">Punkty</th>
                          <th className="th text-right">Elo po</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.r} className="border-t border-white/5">
                            <td className="td text-slate-200">
                              <a href={`#/race/${encodeURIComponent(r.r)}`} className="text-violet-300 hover:underline" title="Szczegóły wyścigu i Elo">{r.n}</a>
                              {r.h ? <span className="ml-2 text-xs text-slate-500">{r.h}</span> : null}
                              {r.q ? <span className="ml-2 rounded bg-cyan-400/15 px-1.5 text-[10px] font-bold text-cyan-300">POLE</span> : null}
                              {r.bl ? <span className="ml-1 rounded bg-fuchsia-400/15 px-1.5 text-[10px] font-bold text-fuchsia-300">BL</span> : null}
                            </td>
                            <td className="td text-slate-400">{fmtDate(r.d, ev.approx_dates)}</td>
                            <td className="td text-center">
                              <PosBadge p={r.p} approx={!!r.a} size="sm" />
                            </td>
                            <td className="td text-right tabular-nums text-slate-400">{posText(r.p, r.a)} / {r.f}</td>
                            <td className="td text-right tabular-nums text-slate-300">{r.pt ?? '—'}</td>
                            <td className="td text-right tabular-nums text-violet-300">{eloAfter.get(`${r.e}|${r.n}`)?.toFixed(0) ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </motion.div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="card p-5">
        <PageTitle title="Chcesz sprawdzić innego kierowcę?" />
        <div className="max-w-sm">
          <DriverSearch onPick={(d) => (location.hash = `#/driver/${d.id}`)} />
        </div>
      </section>
    </div>
  );
}

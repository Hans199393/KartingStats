import { useState } from 'react';
import { motion } from 'framer-motion';
import { Area, AreaChart, ResponsiveContainer } from 'recharts';
import { SERIES_META, fmtDate, useData, type Driver } from '../data';
import { CountUp, DriverLink, PosBadge, SeriesChip, StatCard } from '../ui';

function RankColumn({ title, sub, list, val, detail, color }: { title: string; sub: string; list: Driver[]; val: (d: Driver) => string; detail: (d: Driver) => string; color: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, 10);
  return (
    <div>
      <div className="mb-4 flex items-end justify-between">
        <h3 className="text-xl font-bold text-white">
          {title} <span className="ml-1 text-xs font-medium text-slate-500">{sub}</span>
        </h3>
        <a href="#/ranking" className="text-sm font-semibold text-violet-300 hover:text-violet-200">
          Pełny ranking
        </a>
      </div>
      <div className="card overflow-hidden">
        <div className={all ? 'max-h-[640px] overflow-y-auto' : ''}>
          {shown.map((d, i) => (
            <motion.a
              key={d.id}
              href={`#/driver/${d.id}`}
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(i, 10) * 0.05 }}
              className="flex items-center gap-4 border-b border-white/5 px-4 py-3 transition last:border-0 hover:bg-white/[0.06]"
            >
              <PosBadge p={i + 1} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold text-white">{d.name}</div>
                <div className="text-xs text-slate-400">{detail(d)}</div>
              </div>
              <div className={`w-16 text-right text-xl font-extrabold tabular-nums ${color}`}>{val(d)}</div>
            </motion.a>
          ))}
        </div>
        {list.length > 10 && (
          <button onClick={() => setAll((v) => !v)} className="w-full border-t border-white/10 py-3 text-sm font-semibold text-violet-300 transition hover:bg-white/[0.05]">
            {all ? 'Zwiń tabelę ▴' : `Rozwiń całą tabelę (${list.length}) ▾`}
          </button>
        )}
      </div>
    </div>
  );
}

function Leaderboard({ title, rows, unit, accent }: { title: string; rows: { d: Driver; v: number }[]; unit: string; accent: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 5);
  const max = Math.max(...rows.map((r) => r.v), 1);
  return (
    <div className="card p-5">
      <div className="label mb-3">{title}</div>
      <div className={`space-y-2.5 ${all ? 'max-h-[420px] overflow-y-auto pr-1' : ''}`}>
        {shown.map((r, i) => (
          <div key={r.d.id}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="flex items-center gap-2">
                <span className="w-4 text-xs font-bold text-slate-500">{i + 1}</span>
                <DriverLink d={r.d} />
              </span>
              <span className="font-bold tabular-nums text-white">
                {r.v} <span className="text-[11px] font-medium text-slate-500">{unit}</span>
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/5">
              <motion.div initial={{ width: 0 }} animate={{ width: `${(r.v / max) * 100}%` }} transition={{ duration: 0.9, delay: 0.1 * Math.min(i, 5) }} className="h-full rounded-full" style={{ background: accent }} />
            </div>
          </div>
        ))}
      </div>
      {rows.length > 5 && (
        <button onClick={() => setAll((v) => !v)} className="mt-3 w-full rounded-lg bg-white/5 py-2 text-xs font-semibold text-violet-300 transition hover:bg-white/10">
          {all ? 'Zwiń ▴' : `Rozwiń całą tabelę (${rows.length}) ▾`}
        </button>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { data, ranked } = useData();
  if (!data) return null;
  const drivers = data.drivers;
  const totalResults = drivers.reduce((s, d) => s + d.stats.races, 0);
  const races = new Set(data.events.flatMap((e) => e.rounds.map((r) => r.rid))).size;
  const top = (f: (d: Driver) => number) =>
    drivers
      .map((d) => ({ d, v: f(d) }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v);
  const leader = ranked[0];
  const lprRanked = [...drivers].filter((d) => d.lpr_rank !== null).sort((a, b) => (a.lpr_rank ?? 0) - (b.lpr_rank ?? 0));
  const spark = leader.elo_hist.map((h) => ({ elo: h[1] }));
  const events = [...data.events].sort((a, b) => (b.date_start ?? '').localeCompare(a.date_start ?? ''));

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-violet-600/25 via-transparent to-sky-500/15 p-8 sm:p-12">
        <motion.div animate={{ x: [0, 40, 0], y: [0, -20, 0] }} transition={{ repeat: Infinity, duration: 14 }} className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-violet-500/30 blur-3xl" />
        <motion.div animate={{ x: [0, -30, 0], y: [0, 20, 0] }} transition={{ repeat: Infinity, duration: 11 }} className="absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative grid gap-8 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div>
            <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="text-4xl font-black leading-tight tracking-tight text-white sm:text-6xl">
              Statystyki <span className="bg-gradient-to-r from-violet-300 via-fuchsia-300 to-sky-300 bg-clip-text text-transparent">kartingowe</span>
            </motion.h1>
            <p className="mt-4 max-w-xl text-slate-300">
              Każdy wyścig, każde miejsce, każdy sezon: PCC, RTT, Pomorska i Północna Liga oraz Baltic Cup. Ranking Elo śledzi formę kierowców w czasie.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#/ranking" className="rounded-xl bg-violet-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-500/30 transition hover:bg-violet-400">
                Ranking Elo
              </a>
              <a href="#/compare" className="rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-white/10">
                Porównaj kierowców
              </a>
            </div>
          </div>
          <motion.a href={`#/driver/${leader.id}`} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.2 }} className="card card-hover block p-5">
            <div className="label">Lider rankingu Elo</div>
            <div className="mt-1 flex items-end justify-between">
              <div className="text-2xl font-extrabold text-white">{leader.name}</div>
              <div className="text-right">
                <div className="text-3xl font-black tabular-nums text-amber-300">
                  <CountUp value={leader.elo ?? 0} />
                </div>
                <div className="text-[11px] text-slate-400">Elo</div>
              </div>
            </div>
            <div className="mt-2 h-20">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={spark}>
                  <defs>
                    <linearGradient id="spark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f5c542" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="#f5c542" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Area dataKey="elo" type="monotone" stroke="#f5c542" strokeWidth={2} fill="url(#spark)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-1 flex gap-4 text-xs text-slate-400">
              <span>{leader.stats.wins} wygranych</span>
              <span>{leader.stats.titles} tytułów</span>
              <span>{leader.stats.races} wyścigów</span>
            </div>
          </motion.a>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Kierowców" value={drivers.length} accent="#a78bfa" />
        <StatCard label="Wyścigów (rund / biegów)" value={races} accent="#38bdf8" delay={0.05} />
        <StatCard label="Wyników kierowców" value={totalResults} accent="#34d399" delay={0.1} />
        <StatCard label="Turniejów i sezonów" value={data.events.length} accent="#f5c542" delay={0.15} />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <RankColumn
          title="Top 10 Elo (RPR)"
          sub="Race Power Ranking"
          list={ranked}
          val={(d) => String(Math.round(d.elo ?? 0))}
          detail={(d) => `${d.stats.races} wyścigów · ${d.stats.wins} wygranych · ${d.stats.podiums} podiów`}
          color="text-violet-300"
        />
        <RankColumn
          title="Top 10 LPR"
          sub="League Power Ranking"
          list={lprRanked}
          val={(d) => String(d.lpr ?? 0)}
          detail={(d) => {
            const gen = d.standings.filter((s) => s.cls === 'OPEN');
            return `${gen.length} generalek · ${gen.filter((s) => s.pos === 1).length} tytułów · ${gen.filter((s) => s.pos <= 3).length} podiów`;
          }}
          color="text-sky-300"
        />
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Leaderboard title="Najwięcej wygranych" rows={top((d) => d.stats.wins)} unit="wygr." accent="linear-gradient(90deg,#f5c542,#fb923c)" />
        <Leaderboard title="Najwięcej podiów" rows={top((d) => d.stats.podiums)} unit="podiów" accent="linear-gradient(90deg,#a78bfa,#38bdf8)" />
        <Leaderboard title="Najwięcej wyścigów" rows={top((d) => d.stats.races)} unit="wyśc." accent="linear-gradient(90deg,#34d399,#38bdf8)" />
        <Leaderboard title="Tytuły mistrzowskie" rows={top((d) => d.stats.titles)} unit="tyt." accent="linear-gradient(90deg,#fb7185,#f5c542)" />
      </section>

      <section>
        <h3 className="mb-4 text-xl font-bold text-white">Turnieje i sezony</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((e, i) => {
            const winner = e.standings.find((s) => s.cls === 'OPEN' && s.pos === 1);
            const w = winner && data.drivers.find((d) => d.id === winner.d);
            return (
              <motion.a key={e.id} href={`#/events/${e.id}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03 * i }} className="card card-hover block p-4" style={{ borderLeft: `3px solid ${SERIES_META[e.series].color}` }}>
                <SeriesChip series={e.series} />
                <div className="mt-2 font-bold text-white">{e.name}</div>
                <div className="mt-0.5 text-xs text-slate-400">
                  {fmtDate(e.date_start, e.approx_dates)} · {e.rounds.length} {e.series === 'PCC' || e.series === 'RTT' ? 'biegów' : 'rund'}
                </div>
                {w && <div className="mt-2 text-sm text-amber-300">Zwycięzca: {w.name}</div>}
              </motion.a>
            );
          })}
        </div>
      </section>
    </div>
  );
}

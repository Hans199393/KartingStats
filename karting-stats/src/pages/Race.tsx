import { Fragment, useState } from 'react';
import { motion } from 'framer-motion';
import { SERIES_META, fmtDate, posText, useData, type EloDetail, type EventRound } from '../data';
import { DriverLink, PageTitle, PosBadge, SeriesChip } from '../ui';

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const fmtK = (v: number) => String(Number(v.toFixed(2))).replace('.', ',');

function EloBreakdown({ round, x, el, field }: { round: EventRound; x: EventRound['results'][number]; el: EloDetail; field: number }) {
  const { byId } = useData();
  const rivals = round.results.filter((r) => r.d !== x.d && r.el);
  const avgRival = rivals.length ? rivals.reduce((s, r) => s + r.el!.eb, 0) / rivals.length : 0;
  const delta = el.ea - el.eb;
  const duels = rivals
    .map((r) => ({
      r,
      chance: 1 / (1 + 10 ** ((r.el!.eb - el.eb) / 400)),
      score: x.p < r.p ? 1 : x.p === r.p ? 0.5 : 0,
    }))
    .sort((a, b) => a.r.p - b.r.p);
  const items: [string, string][] = [
    ['Miejsce', `${posText(x.p, x.a)} z ${field}`],
    ['Elo przed wyścigiem', el.eb.toFixed(1)],
    ['Średnie Elo rywali', avgRival.toFixed(1)],
    ['Wynik oczekiwany', pct(el.ex)],
    ['Wynik faktyczny', pct(el.ac)],
    ['K', `${round.k} (seria) × ${fmtK(round.mult)} (etap)${el.new ? ' × 1,5 (< 10 startów)' : ''} = ${fmtK(el.k)}`],
    ['Zmiana', `${fmtK(el.k)} × (${el.ac.toFixed(3)} − ${el.ex.toFixed(3)}) = ${delta >= 0 ? '+' : ''}${delta.toFixed(1)}`],
    ['Elo po wyścigu', el.ea.toFixed(1)],
  ];
  return (
    <div className="grid gap-x-8 gap-y-1.5 bg-white/[0.03] px-6 py-4 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 border-b border-white/5 pb-1">
          <span className="text-slate-400">{label}</span>
          <span className="text-right font-semibold tabular-nums text-slate-100">{value}</span>
        </div>
      ))}
      <p className="text-xs text-slate-500 sm:col-span-2">
        Wynik oczekiwany to średnia szans z pojedynków z każdym rywalem (wg różnicy Elo), a faktyczny to odsetek pokonanych (remis = 0,5).
      </p>
      <div className="mt-2 sm:col-span-2">
        <div className="label mb-1.5">Pojedynki z rywalami ({duels.length})</div>
        <div className="max-h-72 overflow-y-auto rounded-lg border border-white/10">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-[#0d0d1a]">
              <tr className="text-left text-slate-400">
                <th className="px-3 py-1.5 font-semibold">Rywal</th>
                <th className="px-3 py-1.5 text-right font-semibold">Miejsce</th>
                <th className="px-3 py-1.5 text-right font-semibold">Elo przed</th>
                <th className="px-3 py-1.5 text-right font-semibold">Szansa</th>
                <th className="px-3 py-1.5 text-right font-semibold">Wynik</th>
                <th className="px-3 py-1.5 text-right font-semibold">Różnica</th>
              </tr>
            </thead>
            <tbody>
              {duels.map(({ r, chance, score }) => {
                const rd = byId.get(r.d);
                const diff = score - chance;
                return (
                  <tr key={r.d} className="border-t border-white/5">
                    <td className="px-3 py-1">{rd ? <DriverLink d={rd} className="text-xs" /> : r.d}</td>
                    <td className="px-3 py-1 text-right tabular-nums text-slate-300">{posText(r.p, r.a)}</td>
                    <td className="px-3 py-1 text-right tabular-nums text-slate-300">{r.el!.eb.toFixed(0)}</td>
                    <td className="px-3 py-1 text-right tabular-nums text-slate-300">{(chance * 100).toFixed(0)}%</td>
                    <td className={`px-3 py-1 text-right font-semibold ${score === 1 ? 'text-emerald-300' : score === 0 ? 'text-rose-300' : 'text-slate-300'}`}>
                      {score === 1 ? 'wygrana' : score === 0 ? 'przegrana' : 'remis'}
                    </td>
                    <td className={`px-3 py-1 text-right tabular-nums ${diff >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {diff >= 0 ? '+' : ''}{(diff * 100).toFixed(0)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function Race({ rid }: { rid: string }) {
  const { eventById, byId } = useData();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const ev = eventById.get(rid.split('|')[0]);
  const idx = ev ? ev.rounds.findIndex((r) => r.rid === rid) : -1;
  const round = ev && idx >= 0 ? ev.rounds[idx] : undefined;

  if (!ev || !round) {
    return (
      <div className="card grid h-40 place-items-center text-slate-400">
        Nie znaleziono wyścigu. <a href="#/events" className="text-violet-300 hover:underline">Wróć do turniejów i lig</a>
      </div>
    );
  }

  const prev = idx > 0 ? ev.rounds[idx - 1] : null;
  const next = idx < ev.rounds.length - 1 ? ev.rounds[idx + 1] : null;
  const label = (r: typeof round) => r.heat ?? r.name;
  const results = [...round.results].sort((a, b) => a.p - b.p);
  const expandable = results.filter((x) => x.el).map((x) => x.d);
  const allOpen = expandable.length > 0 && expandable.every((id) => open.has(id));

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
      <a href={`#/events/${ev.id}`} className="text-sm text-slate-400 transition hover:text-white">← {ev.name}</a>
      <div className="card p-6" style={{ borderTop: `3px solid ${SERIES_META[ev.series].color}` }}>
        <SeriesChip series={ev.series} />
        <PageTitle title={round.heat ?? round.name} sub={`${ev.name} · ${round.name} · ${fmtDate(round.date, ev.approx_dates)} · ${results.length} startujących`} />
        <div className="mt-2 flex flex-wrap gap-2">
          {prev && (
            <a href={`#/race/${encodeURIComponent(prev.rid)}`} className="rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10">
              ← {label(prev)}
            </a>
          )}
          {next && (
            <a href={`#/race/${encodeURIComponent(next.rid)}`} className="rounded-lg bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10">
              {label(next)} →
            </a>
          )}
          {expandable.length > 0 && (
            <button
              onClick={() => setOpen(allOpen ? new Set() : new Set(expandable))}
              className="ml-auto rounded-lg bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/30"
            >
              {allOpen ? 'Zwiń wszystkie' : 'Rozwiń wszystkie szczegóły Elo'}
            </button>
          )}
        </div>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[560px]">
          <thead className="border-b border-white/10">
            <tr>
              <th className="th w-16">Miejsce</th>
              <th className="th">Kierowca</th>
              <th className="th text-right">Punkty</th>
              <th className="th text-right">Elo po</th>
              <th className="th text-right">Zmiana Elo</th>
              <th className="th w-10" />
            </tr>
          </thead>
          <tbody>
            {results.map((x) => {
              const d = byId.get(x.d);
              if (!d) return null;
              const el = x.el;
              const delta = el ? el.ea - el.eb : null;
              const isOpen = open.has(x.d);
              return (
                <Fragment key={x.d}>
                  <tr
                    className={`border-b border-white/5 transition hover:bg-white/[0.05] ${el ? 'cursor-pointer' : ''}`}
                    onClick={el ? () => toggle(x.d) : undefined}
                  >
                    <td className="td">
                      <PosBadge p={x.p} approx={!!x.a} size="sm" />
                    </td>
                    <td className="td">
                      <DriverLink d={d} className="text-sm" />
                    </td>
                    <td className="td text-right tabular-nums text-slate-300">{x.pt != null ? x.pt : posText(x.p, x.a)}</td>
                    <td className="td text-right tabular-nums text-violet-300">{el ? Math.round(el.ea) : '—'}</td>
                    <td className={`td text-right tabular-nums ${delta == null ? 'text-slate-500' : delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {delta != null ? `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}` : '—'}
                    </td>
                    <td className="td text-center text-slate-400">{el ? (isOpen ? '▴' : '▾') : ''}</td>
                  </tr>
                  {isOpen && el && (
                    <tr className="border-b border-white/5">
                      <td colSpan={6} className="p-0">
                        <EloBreakdown round={round} x={x} el={el} field={results.length} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}

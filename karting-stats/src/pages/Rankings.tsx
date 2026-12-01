import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { SERIES_META, norm, summarize, useData, type Driver } from '../data';
import { DriverLink, PageTitle } from '../ui';

type SortKey = 'elo' | 'lpr' | 'wins' | 'podiums' | 'races' | 'avg' | 'titles' | 'winpct';

interface Row {
  d: Driver;
  races: number;
  wins: number;
  podiums: number;
  avg: number | null;
  titles: number;
  elo: number | null;
  lpr: number | null;
  settled: boolean;
}

const COLS: { key: SortKey; label: string }[] = [
  { key: 'elo', label: 'Elo (RPR)' },
  { key: 'lpr', label: 'LPR' },
  { key: 'races', label: 'Wyścigi' },
  { key: 'wins', label: 'Wygrane' },
  { key: 'winpct', label: '% wygr.' },
  { key: 'podiums', label: 'Podia' },
  { key: 'avg', label: 'Śr. miejsce' },
  { key: 'titles', label: 'Tytuły' },
];

export default function Rankings() {
  const { data } = useData();
  const [series, setSeries] = useState<string>('ALL');
  const [minRaces, setMinRaces] = useState(1);
  const [sort, setSort] = useState<SortKey>('elo');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(100);

  const rows = useMemo(() => {
    if (!data) return [];
    const evSeries = new Map(data.events.map((e) => [e.id, e.series]));
    const out: Row[] = [];
    for (const d of data.drivers) {
      const res = series === 'ALL' ? d.results : d.results.filter((r) => evSeries.get(r.e) === series);
      if (res.length < minRaces) continue;
      const s = summarize(res);
      const titles = d.standings.filter((st) => st.pos === 1 && st.cls === 'OPEN' && (series === 'ALL' || evSeries.get(st.e) === series)).length;
      const bs = series === 'ALL' ? null : d.by_series[series];
      out.push({
        d, races: s.races, wins: s.wins, podiums: s.podiums, avg: s.avg, titles,
        elo: bs ? bs.elo : d.elo,
        lpr: bs ? bs.lpr : d.lpr,
        settled: (bs ? bs.elo_games : d.stats.races) >= 10,
      });
    }
    const val = (r: Row) => {
      switch (sort) {
        case 'elo':
          return r.elo ?? 0;
        case 'lpr':
          return r.lpr ?? 0;
        case 'avg':
          return -(r.avg ?? 99);
        case 'winpct':
          return r.races ? r.wins / r.races : 0;
        default:
          return r[sort];
      }
    };
    const provisional = (r: Row) => (sort === 'elo' && !r.settled ? 1 : 0);
    out.sort((a, b) => provisional(a) - provisional(b) || val(b) - val(a) || b.races - a.races);
    return out;
  }, [data, series, minRaces, sort]);

  const shown = q.trim() ? rows.filter((r) => norm(r.d.name).includes(norm(q.trim()))) : rows;

  return (
    <div>
      <PageTitle title="Ranking kierowców" sub="Elo (RPR, Race Power Ranking) porównuje wyniki w każdym wyścigu i uwzględnia siłę stawki oraz wagę imprezy: PCC > RTT > ligi.       LPR (League Power Ranking) liczy się wyłącznie z klasyfikacji generalnych (nie z pojedynczych wyścigów) – to suma punktów za miejsce w generalce. Punkty spadają stromo (1. = 100, każde kolejne miejsce to 80% poprzedniego), za podium jest premia (+40, +20, +10), a całość mnoży się przez liczebność stawki (więcej uczestników = więcej punktów, od ×0,6 do ×1,6) i wagę imprezy (PCC ×3, RTT ×2, ligi ×1). Kliknij nagłówek kolumny, by sortować." />      <div className="card mb-5 flex flex-wrap items-center gap-4 p-4">
        <div className="min-w-48 flex-1">
          <input className="input" placeholder="Filtruj po nazwisku..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-1.5">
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
        <label className="flex items-center gap-3 text-xs text-slate-400">
          Min. wyścigów: <span className="w-6 text-center font-bold text-white">{minRaces}</span>
          <input type="range" min={1} max={60} value={minRaces} onChange={(e) => { setMinRaces(Number(e.target.value)); setLimit(100); }} className="accent-violet-500" />
        </label>
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px]">
          <thead className="border-b border-white/10">
            <tr>
              <th className="th w-12">#</th>
              <th className="th">Kierowca</th>
              {COLS.map((c) => (
                <th key={c.key} className={`th cursor-pointer select-none text-right transition hover:text-white ${sort === c.key ? 'text-violet-300' : ''}`} onClick={() => setSort(c.key)}>
                  {c.label}
                  {sort === c.key ? ' ▾' : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, limit).map((r, i) => (
              <motion.tr key={r.d.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 20) * 0.02 }} className="border-b border-white/5 transition hover:bg-white/[0.05]">
                <td className="td font-bold text-slate-500">{i + 1}</td>
                <td className="td">
                  <DriverLink d={r.d} />
                </td>
                <td className={`td text-right text-lg font-extrabold tabular-nums ${r.settled ? 'text-violet-300' : 'text-slate-500'}`} title={r.settled ? undefined : 'Elo wstępne: poniżej 10 wyścigów'}>
                  {r.elo ? `${r.settled ? '' : '~'}${Math.round(r.elo)}` : '—'}
                </td>
                <td className="td text-right text-lg font-extrabold tabular-nums text-sky-300">
                  {r.lpr != null ? r.lpr : '—'}
                </td>
                <td className="td text-right tabular-nums">{r.races}</td>
                <td className="td text-right font-semibold tabular-nums text-amber-300">{r.wins}</td>
                <td className="td text-right tabular-nums text-slate-300">{r.races ? ((r.wins / r.races) * 100).toFixed(0) : 0}%</td>
                <td className="td text-right tabular-nums">{r.podiums}</td>
                <td className="td text-right tabular-nums">{r.avg?.toFixed(2)}</td>
                <td className="td text-right tabular-nums">{r.titles || '—'}</td>
              </motion.tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && <div className="p-8 text-center text-slate-400">Brak kierowców spełniających kryteria.</div>}
      </div>
      {shown.length > limit && (
        <div className="mt-4 text-center">
          <button onClick={() => setLimit((l) => l + 200)} className="rounded-xl bg-white/10 px-5 py-2 text-sm font-bold text-white transition hover:bg-white/20">
            Pokaż więcej
          </button>
        </div>
      )}
      <p className="mt-3 text-xs text-slate-500">
        Pokazano {Math.min(shown.length, limit)} z {shown.length} kierowców. Elo z „~" jest wstępne (poniżej 10 wyścigów). Miejsca oznaczone „+" (np. 21+) to start bez punktów w plikach, w których podano tylko punkty.
      </p>
    </div>
  );
}

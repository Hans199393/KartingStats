import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { SERIES_META, norm, summarize, useData, type Driver } from '../data';
import { DriverLink, PageTitle } from '../ui';

type Mode = 'elo' | 'lpr';
type EloKey = 'elo' | 'races' | 'wins' | 'winpct' | 'podiums' | 'avg';
type LprKey = 'lpr' | 'gens' | 'titles' | 'gpodiums' | 'top10' | 'best' | 'gavg';

interface Row {
  d: Driver;
  // wyścigi (Elo)
  races: number;
  wins: number;
  podiums: number;
  avg: number | null;
  elo: number | null;
  settled: boolean;
  // klasyfikacje generalne OPEN (LPR)
  lpr: number | null;
  gens: number;
  titles: number;
  gpodiums: number;
  top10: number;
  best: number | null;
  gavg: number | null;
}

const ELO_COLS: { key: EloKey; label: string }[] = [
  { key: 'elo', label: 'Elo (RPR)' },
  { key: 'races', label: 'Wyścigi' },
  { key: 'wins', label: 'Wygrane' },
  { key: 'winpct', label: '% wygr.' },
  { key: 'podiums', label: 'Podia' },
  { key: 'avg', label: 'Śr. miejsce' },
];

const LPR_COLS: { key: LprKey; label: string }[] = [
  { key: 'lpr', label: 'LPR' },
  { key: 'gens', label: 'Generalki' },
  { key: 'titles', label: 'Tytuły' },
  { key: 'gpodiums', label: 'Podia' },
  { key: 'top10', label: 'Top 10' },
  { key: 'best', label: 'Najlepsze' },
  { key: 'gavg', label: 'Śr. miejsce' },
];

export default function Rankings() {
  const { data } = useData();
  const [mode, setMode] = useState<Mode>('elo');
  const [series, setSeries] = useState<string>('ALL');
  const [minRaces, setMinRaces] = useState(1);
  const [minGens, setMinGens] = useState(1);
  const [sort, setSort] = useState<EloKey | LprKey>('elo');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(100);

  const switchMode = (m: Mode) => {
    setMode(m);
    setSort(m === 'elo' ? 'elo' : 'lpr');
    setLimit(100);
  };

  const rows = useMemo(() => {
    if (!data) return [];
    const evSeries = new Map(data.events.map((e) => [e.id, e.series]));
    const inSeries = (e: string) => series === 'ALL' || evSeries.get(e) === series;
    const out: Row[] = [];
    for (const d of data.drivers) {
      const res = series === 'ALL' ? d.results : d.results.filter((r) => evSeries.get(r.e) === series);
      const gen = d.standings.filter((st) => st.cls === 'OPEN' && inSeries(st.e));
      if (mode === 'elo' ? res.length < minRaces : gen.length < minGens) continue;
      const s = summarize(res);
      const bs = series === 'ALL' ? null : d.by_series[series];
      out.push({
        d,
        races: s.races,
        wins: s.wins,
        podiums: s.podiums,
        avg: s.avg,
        elo: bs ? bs.elo : d.elo,
        settled: (bs ? bs.elo_games : d.stats.races) >= 10,
        lpr: bs ? bs.lpr : d.lpr,
        gens: gen.length,
        titles: gen.filter((g) => g.pos === 1).length,
        gpodiums: gen.filter((g) => g.pos <= 3).length,
        top10: gen.filter((g) => g.pos <= 10).length,
        best: gen.length ? Math.min(...gen.map((g) => g.pos)) : null,
        gavg: gen.length ? gen.reduce((sum, g) => sum + g.pos, 0) / gen.length : null,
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
        case 'gavg':
          return -(r.gavg ?? 99);
        case 'best':
          return -(r.best ?? 99999);
        case 'winpct':
          return r.races ? r.wins / r.races : 0;
        default:
          return r[sort];
      }
    };
    const provisional = (r: Row) => (mode === 'elo' && sort === 'elo' && !r.settled ? 1 : 0);
    out.sort((a, b) => provisional(a) - provisional(b) || val(b) - val(a) || (mode === 'elo' ? b.races - a.races : b.gens - a.gens));
    return out;
  }, [data, series, minRaces, minGens, sort, mode]);

  const shown = q.trim() ? rows.filter((r) => norm(r.d.name).includes(norm(q.trim()))) : rows;
  const cols = mode === 'elo' ? ELO_COLS : LPR_COLS;

  return (
    <div>
      <PageTitle
        title="Ranking kierowców"
        sub={
          mode === 'elo'
            ? 'Elo (RPR, Race Power Ranking) porównuje wyniki w każdym wyścigu i uwzględnia siłę stawki oraz wagę imprezy: PCC > RTT > ligi. Statystyki obok (wyścigi, wygrane, podia) dotyczą pojedynczych wyścigów. Kliknij nagłówek kolumny, by sortować.'
            : 'LPR (League Power Ranking) liczy się wyłącznie z klasyfikacji generalnych (OPEN), a nie z pojedynczych wyścigów. Punkty spadają stromo (1. = 100, każde kolejne miejsce to 80% poprzedniego), za podium jest premia (+40, +20, +10), a całość mnoży się przez liczebność stawki (od ×0,6 do ×1,6) i wagę imprezy (PCC ×3, RTT ×2, ligi ×1). Statystyki obok dotyczą miejsc w generalkach. Kliknij nagłówek kolumny, by sortować.'
        }
      />
      <div className="mb-4 inline-flex rounded-xl bg-white/5 p-1">
        {([
          ['elo', 'Elo: wyścigi'],
          ['lpr', 'LPR: klasyfikacje generalne'],
        ] as const).map(([m, label]) => (
          <button
            key={m}
            onClick={() => switchMode(m)}
            className={`rounded-lg px-4 py-2 text-sm font-bold transition ${mode === m ? 'bg-violet-500 text-white' : 'text-slate-300 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="card mb-5 flex flex-wrap items-center gap-4 p-4">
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
        {mode === 'elo' ? (
          <label className="flex items-center gap-3 text-xs text-slate-400">
            Min. wyścigów: <span className="w-6 text-center font-bold text-white">{minRaces}</span>
            <input type="range" min={1} max={60} value={minRaces} onChange={(e) => { setMinRaces(Number(e.target.value)); setLimit(100); }} className="accent-violet-500" />
          </label>
        ) : (
          <label className="flex items-center gap-3 text-xs text-slate-400">
            Min. generalek: <span className="w-6 text-center font-bold text-white">{minGens}</span>
            <input type="range" min={1} max={15} value={minGens} onChange={(e) => { setMinGens(Number(e.target.value)); setLimit(100); }} className="accent-violet-500" />
          </label>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[680px]">
          <thead className="border-b border-white/10">
            <tr>
              <th className="th w-12">#</th>
              <th className="th">Kierowca</th>
              {cols.map((c) => (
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
                {mode === 'elo' ? (
                  <>
                    <td className={`td text-right text-lg font-extrabold tabular-nums ${r.settled ? 'text-violet-300' : 'text-slate-500'}`} title={r.settled ? undefined : 'Elo wstępne: poniżej 10 wyścigów'}>
                      {r.elo ? `${r.settled ? '' : '~'}${Math.round(r.elo)}` : '—'}
                    </td>
                    <td className="td text-right tabular-nums">{r.races}</td>
                    <td className="td text-right font-semibold tabular-nums text-amber-300">{r.wins}</td>
                    <td className="td text-right tabular-nums text-slate-300">{r.races ? ((r.wins / r.races) * 100).toFixed(0) : 0}%</td>
                    <td className="td text-right tabular-nums">{r.podiums}</td>
                    <td className="td text-right tabular-nums">{r.avg?.toFixed(2)}</td>
                  </>
                ) : (
                  <>
                    <td className="td text-right text-lg font-extrabold tabular-nums text-sky-300">{r.lpr ?? '—'}</td>
                    <td className="td text-right tabular-nums">{r.gens}</td>
                    <td className="td text-right font-semibold tabular-nums text-amber-300">{r.titles || '—'}</td>
                    <td className="td text-right tabular-nums">{r.gpodiums || '—'}</td>
                    <td className="td text-right tabular-nums">{r.top10 || '—'}</td>
                    <td className="td text-right tabular-nums">{r.best ?? '—'}</td>
                    <td className="td text-right tabular-nums">{r.gavg?.toFixed(1) ?? '—'}</td>
                  </>
                )}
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
        Pokazano {Math.min(shown.length, limit)} z {shown.length} kierowców.{' '}
        {mode === 'elo'
          ? 'Elo z „~" jest wstępne (poniżej 10 wyścigów). Miejsca oznaczone „+" (np. 21+) to start bez punktów w plikach, w których podano tylko punkty.'
          : 'Generalki to klasyfikacje końcowe OPEN lig i turniejów; Masters i Junior nie są tu liczone.'}
      </p>
    </div>
  );
}

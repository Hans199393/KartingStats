import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface Result {
  e: string; // event id
  r: string; // race id
  n: string; // nazwa rundy / sesji
  d: string | null;
  p: number; // miejsce
  f: number; // liczba startujących w tym wyścigu
  pt: number | null;
  a: 0 | 1; // 1 = miejsce przybliżone (plik podaje tylko punkty, a kierowca ich nie zdobył)
  h: string | null; // bieg (PCC / RTT)
  q: 0 | 1;
  bl: 0 | 1;
}

export interface Standing {
  e: string;
  cls: string;
  pos: number;
  total: number | null;
  of: number;
}

export interface SeriesStat {
  races: number;
  wins: number;
  podiums: number;
  best: number;
  avg_pos: number;
  elo: number | null;
  elo_games: number;
  lpr: number | null;
}

export interface Driver {
  id: string;
  name: string;
  variants: string[];
  results: Result[];
  standings: Standing[];
  elo_hist: [string | null, number, string, string][];
  stats: {
    races: number;
    wins: number;
    podiums: number;
    top5: number;
    top10: number;
    avg_pos: number | null;
    avg_field_pct: number | null;
    best: number | null;
    poles: number;
    best_laps: number;
    events: number;
    titles: number;
    class_titles: number;
    season_podiums: number;
    first_date: string | null;
    last_date: string | null;
  };
  by_series: Record<string, SeriesStat>;
  dist: Record<string, number>;
  elo: number | null;
  elo_peak: number | null;
  elo_games: number;
  elo_rank: number | null;
  lpr: number | null;
  lpr_rank: number | null;
}

export interface EloDetail {
  eb: number; // Elo przed wyścigiem
  ea: number; // Elo po wyścigu
  ex: number; // średni wynik oczekiwany
  ac: number; // średni wynik faktyczny
  k: number; // efektywne K
  new: boolean; // mnożnik x1,5 dla pierwszych 10 startów
}

export interface EventRound {
  rid: string;
  name: string;
  date: string | null;
  heat: string | null;
  stage: string | null;
  k: number;
  mult: number;
  results: { d: string; p: number; pt: number | null; a: 0 | 1; el?: EloDetail }[];
}

export interface KEvent {
  id: string;
  series: string;
  series_name: string;
  name: string;
  rule: { kind: 'best' | 'drop'; n: number; counted: number } | null;
  approx_dates: boolean;
  date_start: string | null;
  date_end: string | null;
  standings: { pos: number; d: string; total: number | null; cls: string }[];
  rounds: EventRound[];
}

export interface Data {
  generated: string;
  events: KEvent[];
  drivers: Driver[];
}

export const SERIES_META: Record<string, { label: string; color: string; tier: string }> = {
  PCC: { label: 'PCC', color: '#f5c542', tier: 'Turniej główny' },
  RTT: { label: 'RTT', color: '#c084fc', tier: 'Turniej' },
  PLG: { label: 'Pomorska Liga', color: '#38bdf8', tier: 'Liga' },
  PLW: { label: 'Północna Liga', color: '#34d399', tier: 'Liga' },
  BC: { label: 'Baltic Cup', color: '#fb7185', tier: 'Liga' },
};

export const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L')
    .toLowerCase();

export function fmtDate(d: string | null, approx = false) {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return approx ? `ok. ${m}.${y}` : `${day}.${m}.${y}`;
}

export const posText = (p: number, approx: number | boolean) => (approx ? `${p}+` : `${p}`);

export function summarize(results: { p: number }[]) {
  const n = results.length;
  const sum = results.reduce((s, r) => s + r.p, 0);
  return {
    races: n,
    wins: results.filter((r) => r.p === 1).length,
    podiums: results.filter((r) => r.p <= 3).length,
    top5: results.filter((r) => r.p <= 5).length,
    top10: results.filter((r) => r.p <= 10).length,
    avg: n ? sum / n : null,
    best: n ? Math.min(...results.map((r) => r.p)) : null,
  };
}

interface Ctx {
  data: Data | null;
  error: string | null;
  byId: Map<string, Driver>;
  eventById: Map<string, KEvent>;
  ranked: Driver[];
  raceIndex: Map<string, Map<string, { p: number; a: 0 | 1 }>>;
}

const DataContext = createContext<Ctx>({ data: null, error: null, byId: new Map(), eventById: new Map(), ranked: [], raceIndex: new Map() });

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}driver_stats.json`, { cache: 'no-cache' })
      .then((r) => r.json())
      .then(setData)
      .catch((e) => setError(String(e)));
  }, []);

  const value = useMemo<Ctx>(() => {
    const drivers = data?.drivers ?? [];
    const raceIndex = new Map<string, Map<string, { p: number; a: 0 | 1 }>>();
    for (const e of data?.events ?? [])
      for (const r of e.rounds) raceIndex.set(r.rid, new Map(r.results.map((x) => [x.d, { p: x.p, a: x.a }])));
    return {
      data,
      error,
      byId: new Map(drivers.map((d) => [d.id, d])),
      eventById: new Map((data?.events ?? []).map((e) => [e.id, e])),
      ranked: drivers.filter((d) => d.elo_rank !== null).sort((a, b) => (a.elo_rank ?? 0) - (b.elo_rank ?? 0)),
      raceIndex,
    };
  }, [data, error]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export interface H2H {
  shared: number;
  ahead: number; // a przed b
  behind: number;
  tied: number;
}

export function headToHead(raceIndex: Ctx['raceIndex'], a: Driver, b: Driver, filter?: (rid: string) => boolean): H2H {
  const out: H2H = { shared: 0, ahead: 0, behind: 0, tied: 0 };
  for (const r of a.results) {
    if (filter && !filter(r.r)) continue;
    const other = raceIndex.get(r.r)?.get(b.id);
    if (!other) continue;
    out.shared++;
    if (r.p < other.p) out.ahead++;
    else if (r.p > other.p) out.behind++;
    else out.tied++;
  }
  return out;
}

// eslint-disable-next-line react-refresh/only-export-components
export const useData = () => useContext(DataContext);

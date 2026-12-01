import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { animate, motion } from 'framer-motion';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SERIES_META, fmtDate, norm, posText, useData, type Driver, type KEvent } from './data';

export function CountUp({ value, decimals = 0, className }: { value: number; decimals?: number; className?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const controls = animate(0, value, { duration: 1.1, ease: 'easeOut', onUpdate: (v) => setShown(v) });
    return () => controls.stop();
  }, [value]);
  return <span className={className}>{shown.toFixed(decimals)}</span>;
}

export function PosBadge({ p, approx = false, size = 'md' }: { p: number; approx?: boolean; size?: 'sm' | 'md' | 'lg' }) {
  const tone =
    p === 1
      ? 'bg-amber-400/20 text-amber-300 ring-amber-300/50'
      : p === 2
        ? 'bg-slate-300/15 text-slate-200 ring-slate-300/40'
        : p === 3
          ? 'bg-orange-500/20 text-orange-300 ring-orange-400/50'
          : p <= 10
            ? 'bg-sky-400/10 text-sky-300 ring-sky-300/30'
            : 'bg-white/5 text-slate-400 ring-white/10';
  const dim = size === 'lg' ? 'h-11 min-w-11 text-lg' : size === 'sm' ? 'h-6 min-w-6 text-[11px]' : 'h-8 min-w-8 text-sm';
  return (
    <span className={`inline-flex items-center justify-center rounded-lg px-1.5 font-bold tabular-nums ring-1 ${tone} ${dim}`}>
      {approx ? `${p}+` : p}
    </span>
  );
}

export function SeriesChip({ series }: { series: string }) {
  const m = SERIES_META[series];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
      style={{ background: `${m.color}1f`, color: m.color, boxShadow: `inset 0 0 0 1px ${m.color}55` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
      {m.label}
    </span>
  );
}

export function StatCard({
  label,
  value,
  sub,
  decimals = 0,
  accent = '#a78bfa',
  delay = 0,
}: {
  label: string;
  value: number | string | null;
  sub?: ReactNode;
  decimals?: number;
  accent?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
      className="card relative overflow-hidden p-4"
    >
      <div className="absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-25 blur-2xl" style={{ background: accent }} />
      <div className="label">{label}</div>
      <div className="mt-1 text-3xl font-extrabold tabular-nums text-white">
        {typeof value === 'number' ? <CountUp value={value} decimals={decimals} /> : (value ?? '—')}
      </div>
      {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
    </motion.div>
  );
}

export function StandingRow({ ev, s, cls = 'OPEN' }: { ev: KEvent; s: { pos: number; d: string; total: number | null }; cls?: string }) {
  const { byId } = useData();
  const [open, setOpen] = useState(false);
  const d = byId.get(s.d);
  if (!d) return null;
  const rule = cls === 'OPEN' ? ev.rule : null;
  const all = ev.rounds.map((r) => ({ r, x: r.results.find((q) => q.d === s.d) }));
  const played = all.filter((t) => t.x);
  // do generalki liczą się tylko najlepsze starty (BEST "N" / bez N najgorszych)
  const counted = new Set(
    rule
      ? [...played].sort((a, b) => (b.x!.pt ?? 0) - (a.x!.pt ?? 0)).slice(0, rule.counted).map((t) => t.r.rid)
      : played.map((t) => t.r.rid),
  );
  const rounds = rule ? all : played;
  const sumAll = played.reduce((sum, t) => sum + (t.x!.pt ?? 0), 0);
  const sumCounted = played.filter((t) => counted.has(t.r.rid)).reduce((sum, t) => sum + (t.x!.pt ?? 0), 0);
  const expandable = cls === 'OPEN';
  return (
    <div className="border-b border-white/5 last:border-0">
      <div className={`flex items-center gap-3 px-4 py-2 transition hover:bg-white/[0.05] ${expandable ? 'cursor-pointer' : ''}`} onClick={expandable ? () => setOpen((v) => !v) : undefined}>
        <PosBadge p={s.pos} size="sm" />
        <span onClick={(e) => e.stopPropagation()} className="flex-1">
          <DriverLink d={d} className="text-sm" />
        </span>
        <span className="text-sm tabular-nums text-slate-300">{s.total ?? '—'} pkt</span>
        <span className="w-4 text-center text-slate-400">{expandable ? (open ? '▴' : '▾') : ''}</span>
      </div>
      {open && expandable && (
        <div className="bg-white/[0.03] px-4 pb-3 pt-1">
          {rounds.length === 0 ? (
            <div className="py-2 text-xs text-slate-500">Brak wyników w poszczególnych rundach.</div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500">
                  <th className="py-1 font-semibold">Runda</th>
                  <th className="py-1 font-semibold">Data</th>
                  <th className="py-1 text-center font-semibold">Miejsce</th>
                  <th className="py-1 text-right font-semibold">Punkty</th>
                  {rule && <th className="py-1 text-right font-semibold">Liczy się</th>}
                </tr>
              </thead>
              <tbody>
                {rounds.map(({ r, x }) => {
                  const counts = counted.has(r.rid);
                  return (
                    <tr key={r.rid} className={`border-t border-white/5 ${rule && !counts ? 'opacity-50' : ''}`}>
                      <td className="py-1">
                        <a href={`#/race/${encodeURIComponent(r.rid)}`} className="text-violet-300 hover:underline">
                          {r.heat ?? r.name}
                        </a>
                      </td>
                      <td className="py-1 text-slate-500">{fmtDate(r.date, ev.approx_dates)}</td>
                      <td className="py-1 text-center">{x ? <PosBadge p={x.p} approx={!!x.a} size="sm" /> : <span className="text-slate-500">—</span>}</td>
                      <td className={`py-1 text-right tabular-nums text-slate-300 ${rule && x && !counts ? 'line-through' : ''}`}>
                        {x ? (x.pt != null ? x.pt : posText(x.p, x.a)) : 'nie startował'}
                      </td>
                      {rule && <td className={`py-1 text-right font-bold ${counts ? 'text-emerald-300' : 'text-slate-500'}`}>{x ? (counts ? '✓' : 'nie') : ''}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <div className="mt-1 text-[11px] text-slate-500">
            {rule && (
              <div>
                {rule.kind === 'best'
                  ? `Do generalki liczy się ${rule.n} najlepszych startów.`
                  : `Do generalki liczy się ${rule.counted} z ${ev.rounds.length} rund (odrzucone ${rule.n} najgorsze wyniki).`}{' '}
                Suma wszystkich startów: {Math.round(sumAll * 10) / 10} pkt, z czego liczy się {Math.round(sumCounted * 10) / 10}.
              </div>
            )}
            Razem w klasyfikacji: {s.total ?? '—'} pkt
          </div>
        </div>
      )}
    </div>
  );
}

export function DriverLink({ d, className = '' }: { d: Pick<Driver, 'id' | 'name'>; className?: string }) {
  return (
    <a href={`#/driver/${d.id}`} className={`font-semibold text-white transition hover:text-violet-300 ${className}`}>
      {d.name}
    </a>
  );
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
      <h2 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{title}</h2>
      {sub && <p className="mt-1 max-w-3xl text-sm text-slate-400">{sub}</p>}
    </motion.div>
  );
}

export function DriverSearch({
  onPick,
  placeholder = 'Szukaj kierowcy...',
  exclude,
}: {
  onPick: (d: Driver) => void;
  placeholder?: string;
  exclude?: string;
}) {
  const { data } = useData();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const results = useMemo(() => {
    const n = norm(q.trim());
    if (!n || !data) return [];
    return data.drivers
      .filter((d) => d.id !== exclude && d.variants.concat(d.name).some((v) => norm(v).includes(n)))
      .sort((a, b) => b.stats.races - a.stats.races)
      .slice(0, 8);
  }, [q, data, exclude]);

  const pick = (d: Driver) => {
    onPick(d);
    setQ('');
    setOpen(false);
  };

  return (
    <div ref={box} className="relative w-full">
      <input
        className="input"
        value={q}
        placeholder={placeholder}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0]) pick(results[0]);
        }}
      />
      {open && results.length > 0 && (
        <div className="absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-xl border border-white/15 bg-[#12121f]/95 shadow-2xl backdrop-blur-xl">
          {results.map((d) => (
            <button
              key={d.id}
              onClick={() => pick(d)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition hover:bg-white/10"
            >
              <span className="font-semibold text-white">{d.name}</span>
              <span className="text-xs text-slate-400">
                {d.stats.races} wyśc. {d.elo ? `· Elo ${Math.round(d.elo)}` : ''}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const tick = { fill: '#94a3b8', fontSize: 11 };
const fmtTs = (t: number) => {
  const d = new Date(t);
  return `${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};

// tiki co pół roku, żeby etykiety osi czasu się nie dublowały
function halfYearTicks(times: number[]) {
  if (!times.length) return [];
  const min = Math.min(...times);
  const max = Math.max(...times);
  const out: number[] = [];
  for (let y = new Date(min).getFullYear(); y <= new Date(max).getFullYear(); y++)
    for (const m of [0, 6]) {
      const t = new Date(y, m, 1).getTime();
      if (t >= min && t <= max) out.push(t);
    }
  return out;
}

export function EloChart({ driver, height = 260 }: { driver: Driver; height?: number }) {
  const data = driver.elo_hist
    .filter((h) => h[0])
    .map((h) => ({ t: new Date(h[0] as string).getTime(), elo: h[1], label: h[3], event: h[2] }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
        <defs>
          <linearGradient id="eloFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.55} />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
        <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} ticks={halfYearTicks(data.map((x) => x.t))}         tickFormatter={fmtTs} tick={tick} axisLine={false} tickLine={false} />
                <YAxis domain={['dataMin - 40', 'dataMax + 40']} tick={tick} axisLine={false} tickLine={false} tickFormatter={(v) => String(Math.round(v))} />
                <Tooltip
                  contentStyle={{ background: '#12121f', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 12, color: '#fff' }}
                  labelFormatter={(t) => new Date(Number(t)).toLocaleDateString('pl-PL')}
                  formatter={(v, _n, item) => [`${v}`, `Elo · ${(item.payload as { label: string }).label}`]}
        />
        <Area type="monotone" dataKey="elo" stroke="#a78bfa" strokeWidth={2.5} fill="url(#eloFill)" isAnimationActive animationDuration={1200} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function EloCompareChart({ a, b, height = 280 }: { a: Driver; b: Driver; height?: number }) {
  const rows = new Map<number, { t: number; a?: number; b?: number }>();
  const put = (d: Driver, k: 'a' | 'b') => {
    for (const h of d.elo_hist) {
      if (!h[0]) continue;
      const t = new Date(h[0]).getTime();
      const row = rows.get(t) ?? { t };
      row[k] = h[1];
      rows.set(t, row);
    }
  };
  put(a, 'a');
  put(b, 'b');
  const data = [...rows.values()].sort((x, y) => x.t - y.t);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 10, right: 12, left: -10, bottom: 0 }}>
        <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
        <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} ticks={halfYearTicks(data.map((x) => x.t))} tickFormatter={fmtTs} tick={tick} axisLine={false} tickLine={false} />
        <YAxis domain={['dataMin - 40', 'dataMax + 40']} tick={tick} axisLine={false} tickLine={false} tickFormatter={(v) => String(Math.round(v))} />
        <Tooltip
          contentStyle={{ background: '#12121f', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 12, color: '#fff' }}
          labelFormatter={(t) => new Date(Number(t)).toLocaleDateString('pl-PL')}
        />
        <Line type="monotone" dataKey="a" name={a.name} stroke="#a78bfa" strokeWidth={2.5} dot={false} connectNulls />
        <Line type="monotone" dataKey="b" name={b.name} stroke="#38bdf8" strokeWidth={2.5} dot={false} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

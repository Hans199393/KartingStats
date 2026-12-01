import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { DataProvider, useData } from './data';
import { DriverSearch } from './ui';
import Dashboard from './pages/Dashboard';
import Rankings from './pages/Rankings';
import DriverProfile from './pages/DriverProfile';
import Tournaments from './pages/Tournaments';
import Compare from './pages/Compare';
import Race from './pages/Race';
import Winners from './pages/Winners';

type Route = { page: 'home' | 'ranking' | 'driver' | 'events' | 'compare' | 'race' | 'winners'; a?: string; b?: string };

function parse(hash: string): Route {
  const [, page, a, b] = hash.replace(/^#/, '').split('/');
  if (page === 'ranking') return { page: 'ranking' };
  if (page === 'winners') return { page: 'winners' };
  if (page === 'driver' && a) return { page: 'driver', a };
  if (page === 'events') return { page: 'events', a };
  if (page === 'race' && a) return { page: 'race', a: decodeURIComponent(a) };
  if (page === 'compare') return { page: 'compare', a, b };
  return { page: 'home' };
}

function useRoute() {
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

const NAV: { label: string; href: string; page: Route['page'] }[] = [
  { label: 'Start', href: '#/', page: 'home' },
  { label: 'Ranking Elo', href: '#/ranking', page: 'ranking' },
  { label: 'Turnieje i ligi', href: '#/events', page: 'events' },
  { label: 'Zwycięzcy', href: '#/winners', page: 'winners' },
  { label: 'Porównaj', href: '#/compare', page: 'compare' },
];

function Shell() {
  const route = useRoute();
  const { data, error } = useData();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#07070f]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3">
          <a href="#/" className="flex items-center gap-2.5">
            <motion.span
              initial={{ rotate: -90, scale: 0.6 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 160 }}
              className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-sky-400 text-lg font-black text-white shadow-lg shadow-violet-500/30"
            >
              K
            </motion.span>
            <span className="text-lg font-extrabold tracking-tight text-white">
              Karting<span className="text-violet-400">Stats</span>
            </span>
          </a>
          <nav className="flex gap-1">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                className={`relative rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  route.page === n.page || (n.page === 'events' && route.page === 'race') ? 'text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {(route.page === n.page || (n.page === 'events' && route.page === 'race')) && (
                  <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-lg bg-white/10" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
                )}
                <span className="relative">{n.label}</span>
              </a>
            ))}
          </nav>
          <div className="ml-auto w-full sm:w-72">
            <DriverSearch onPick={(d) => (location.hash = `#/driver/${d.id}`)} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8">
        {error && <div className="card p-6 text-red-300">Nie udało się wczytać danych: {error}</div>}
        {!data && !error && (
          <div className="grid h-72 place-items-center">
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }} className="h-10 w-10 rounded-full border-4 border-violet-500/30 border-t-violet-400" />
          </div>
        )}
        {data && (
          <AnimatePresence mode="wait">
            <motion.div
              key={route.page + (route.a ?? '') + (route.b ?? '')}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              {route.page === 'home' && <Dashboard />}
              {route.page === 'ranking' && <Rankings />}
              {route.page === 'driver' && <DriverProfile id={route.a!} />}
              {route.page === 'events' && <Tournaments eventId={route.a} />}
              {route.page === 'compare' && <Compare aId={route.a} bId={route.b} />}
              {route.page === 'race' && <Race rid={route.a!} />}
              {route.page === 'winners' && <Winners />}
            </motion.div>
          </AnimatePresence>
        )}
      </main>
      <footer className="mx-auto max-w-7xl px-4 pb-10 text-xs text-slate-500">
        Dane z klasyfikacji generalnych lig i turniejów. Ranking Elo: PCC &gt; RTT &gt; ligi.
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <DataProvider>
      <Shell />
    </DataProvider>
  );
}

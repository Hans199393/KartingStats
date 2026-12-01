#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
KartingStats - ekstraktor v2.

Każdy plik ma własny handler. Wszystkie trafiają do jednego formatu "race":
    race = {event, rid, name, date, stage, entries: [{name, order, pos, pts, approx, pole, bl}]}
pos   = miejsce w danym wyścigu (rundzie/sesji/biegu)
approx = True gdy plik podaje tylko punkty, a kierowca nie zdobył punktów (miejsce >= pos, dokładne nieznane)
"""
import sys, re, json, math, unicodedata, datetime as dt
from collections import defaultdict
from pathlib import Path
import openpyxl

sys.stdout.reconfigure(encoding='utf-8')
BASE = Path(__file__).parent

# ---------------------------------------------------------------- konfiguracja
SERIES = {
    'PCC': 'PCC',
    'RTT': 'RTT',
    'PLG': 'Pomorska Liga Kartingowa (Gdańsk)',
    'PLW': 'Północna Liga Kartingowa (Włocławek)',
    'BC': 'Baltic Cup',
}
# K bazowe do Elo: PCC > RTT > reszta
SERIES_K = {'PCC': 48, 'RTT': 36, 'PLG': 24, 'PLW': 24, 'BC': 24}
STAGE_MULT = {'S': 1.0, 'SF': 1.25, 'F': 1.5}
# LPR: waga imprezy (PCC najważniejsze, potem RTT, ligi)
LPR_WEIGHT = {'PCC': 3, 'RTT': 2}
LPR_BONUS = {1: 40, 2: 20, 3: 10}
# Do generalki liczą się tylko najlepsze starty: ('best', N) = N najlepszych rund, ('drop', N) = bez N najgorszych (Baltic Cup)
COUNT_RULES = {
    'plg-s1': ('best', 5), 'plg-s2': ('best', 5), 'plg-s3': ('best', 5), 'plg-s4': ('best', 5),
    'plg-lato25': ('best', 2), 'plg-s5': ('best', 5), 'plg-s6': ('best', 5), 'plg-s7': ('best', 5),
    'plg-lato26': ('best', 2),
}
# Ręczne poprawki miejsc w rundach liczonych z samych punktów (remisy punktowe, bonus za best lap zaburza kolejność)
ROUND_FIXES = {
    # Wiktor: 7. miejsce (22 pkt) + 1 pkt za best lap = 23, Kłos 6. miejsce (23 pkt)
    'plg-s1|R1': {'Wiktor Wota': {'pos': 7, 'bl': True}, 'Michał Kłos': {'pos': 6}},
}


def lpr_points(pos, field):
    """Punkty za miejsce w generalce: stromy spadek (każde miejsce = 80% poprzedniego), premia za podium
    i mnożnik liczby uczestników (miejsce w dużej stawce jest warte więcej)."""
    base = 100 * 0.8 ** (pos - 1) + LPR_BONUS.get(pos, 0)
    return base * min(1.6, max(0.6, math.sqrt(field / 40)))


# Daty przybliżone (pliki nie podają dat) - można poprawić ręcznie
PCC_DATE = dt.date(2024, 9, 15)
RTT_DATE = dt.date(2024, 10, 27)
GDANSK_START = {
    1: dt.date(2023, 9, 4), 2: dt.date(2024, 2, 26), 3: dt.date(2024, 10, 7),
    4: dt.date(2025, 3, 3), 'lato25': dt.date(2025, 7, 21), 5: dt.date(2025, 9, 1),
    6: dt.date(2026, 2, 2), 'lato26': dt.date(2026, 6, 29),
}

DIMINUTIVES = {
    'tomek': 'tomasz', 'kuba': 'jakub', 'bartek': 'bartosz', 'maciek': 'maciej', 'jarek': 'jaroslaw',
    'piotrek': 'piotr', 'krzysiek': 'krzysztof', 'grzes': 'grzegorz', 'radek': 'radoslaw',
    'franek': 'franciszek', 'olek': 'aleksander', 'mati': 'mateusz', 'wojtek': 'wojciech',
    'michal': 'michal', 'darek': 'dariusz', 'staszek': 'stanislaw', 'andrzejek': 'andrzej',
}
# literówki w plikach źródłowych (to ten sam kierowca)
WORD_ALIAS = {
    'bednaraski': 'bednarski', 'kazamiakin': 'kazhamiakin', 'boroweic': 'borowiec',
    'przestrzeleski': 'przestrzelski', 'jedraszka': 'jedryszka', 'krzyszyof': 'krzysztof',
    'przemek': 'przemyslaw',
}
PL_MONTHS = {'sty': 1, 'lut': 2, 'mar': 3, 'kwi': 4, 'maj': 5, 'cze': 6, 'lip': 7, 'sie': 8,
             'wrz': 9, 'paz': 10, 'paź': 10, 'lis': 11, 'gru': 12}


def strip_diacritics(s):
    s = s.replace('ł', 'l').replace('Ł', 'L')
    return ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c))


def num(v):
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    return None


def is_absent_marker(v):
    return v is None or (isinstance(v, str) and v.strip().lower() in ('x', '-', ''))


def parse_pl_date(v, default_year):
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    if not v:
        return None
    m = re.search(r'(\d{1,2})\s+([^\W\d_]+)\s*(\d{4})?', str(v), re.U)
    if not m:
        return None
    mon = PL_MONTHS.get(strip_diacritics(m.group(2).lower())[:3]) or PL_MONTHS.get(m.group(2).lower()[:3])
    if not mon:
        return None
    return dt.date(int(m.group(3)) if m.group(3) else default_year, mon, int(m.group(1)))


def rank_points(points):
    """points: {driver: pts}  ->  {driver: (pos, approx)}. Zera = ukończył bez punktów (pozycja dolna, przybliżona)."""
    scored = {d: p for d, p in points.items() if p and p > 0}
    out = {}
    for d, p in scored.items():
        out[d] = (1 + sum(1 for q in scored.values() if q > p + 1e-9), False)
    for d, p in points.items():
        if d not in scored:
            out[d] = (len(scored) + 1, True)
    return out


# ---------------------------------------------------------------- tożsamości kierowców
class Identity:
    def __init__(self):
        self.groups = {}  # key -> {'variants': Counter-like dict (name, order)->count}

    @staticmethod
    def clean(name):
        # oznaczenie kategorii (M)/(J) bywa na początku lub na końcu nazwiska
        s = re.sub(r'^\(\w\)\s*|\s*\(\w\)$', '', str(name).strip())
        return re.sub(r'\s+', ' ', s).strip()

    @staticmethod
    def key(name):
        clean = Identity.clean(name)
        words = re.split(r'\s+', strip_diacritics(clean).strip().lower())
        words = [WORD_ALIAS.get(DIMINUTIVES.get(w, w), DIMINUTIVES.get(w, w)) for w in words if w]
        return frozenset(words)

    def register(self, name, order):
        k = self.key(name)
        g = self.groups.setdefault(k, {})
        g[(str(name).strip(), order)] = g.get((str(name).strip(), order), 0) + 1
        return k

    @staticmethod
    def pretty(raw):
        raw = Identity.clean(raw)
        if raw.isupper() or raw.islower():
            raw = raw.title()
        return raw

    def display(self, k):
        g = self.groups[k]
        ns = [(c, len(n), n) for (n, o), c in g.items() if o == 'ns']
        if ns:
            ns.sort(reverse=True)
            return self.pretty(ns[0][2])
        sn = sorted(((c, len(n), n) for (n, o), c in g.items()), reverse=True)[0][2]
        parts = self.pretty(sn).split(' ')
        if len(parts) >= 2:
            return ' '.join([parts[-1]] + parts[:-1])
        return self.pretty(sn)


# ---------------------------------------------------------------- ekstraktor
class Extractor:
    def __init__(self):
        self.ident = Identity()
        self.events = []
        self.races = []
        self.warnings = []

    # -- helpery
    def add_event(self, eid, series, name, date_hint, approx_dates=False, season=None):
        ev = {'id': eid, 'series': series, 'series_name': SERIES[series], 'name': name,
              'approx_dates': approx_dates, 'season': season, 'rounds': [], 'standings': []}
        self.events.append(ev)
        return ev

    def add_race(self, ev, rid, name, date, entries, stage=None, heat=None, kind='round'):
        entries = [e for e in entries if e['name']]
        if not entries:
            return
        for e in entries:
            e['key'] = self.ident.register(e['name'], e['order'])
        race = {'event': ev['id'], 'series': ev['series'], 'rid': rid, 'name': name,
                'date': date.isoformat() if date else None, 'stage': stage, 'heat': heat,
                'kind': kind, 'entries': entries, 'idx': len(self.races)}
        self.races.append(race)
        ev['rounds'].append(race)

    def standing(self, ev, pos, name, order, total, cls='OPEN'):
        if not name:
            return
        k = self.ident.register(name, order)
        ev['standings'].append({'pos': int(pos), 'key': k, 'total': total, 'cls': cls})

    def points_round(self, ev, rid, name, date, pts_by_name, order, include_zero, extras=None):
        """Konwersja punktów na miejsca. pts_by_name: {name: pts}."""
        pts = {n: p for n, p in pts_by_name.items() if p is not None and (include_zero or p > 0)}
        if not pts or not any(p > 0 for p in pts.values()):
            return  # runda nierozegrana
        ranks = rank_points(pts)
        entries = []
        for n, p in pts.items():
            pos, approx = ranks[n]
            e = {'name': n, 'order': order, 'pos': pos, 'pts': p, 'approx': approx}
            if extras and n in extras:
                e.update(extras[n])
            entries.append(e)
        entries.sort(key=lambda e: e['pos'])
        fixes = {Identity.key(n): f for n, f in ROUND_FIXES.get(rid, {}).items()}
        if fixes:
            for e in entries:
                e.update(fixes.get(Identity.key(e['name']), {}))
            entries.sort(key=lambda e: e['pos'])
        self.add_race(ev, rid, name, date, entries)

    def load(self, fname):
        p = BASE / fname
        if not p.exists():
            self.warnings.append(f'Brak pliku {fname}')
            return None
        return openpyxl.load_workbook(p, data_only=True)

    # ------------------------------------------------------------ PCC / RTT
    def extract_heats(self, fname, eid, series, name, date, general_cols):
        wb = self.load(fname)
        ws = wb['FULL SCOREBOARD']
        ev = self.add_event(eid, series, name, date)
        header_re = re.compile(r'heat (\d+)\)', re.I)
        blocks = []
        for row in ws.iter_rows():
            for c in row:
                if isinstance(c.value, str) and header_re.search(c.value) and 'RACE' in c.value.upper():
                    blocks.append((c.row, c.column, c.value))
        for r0, c0, title in blocks:
            heat_no = int(header_re.search(title).group(1))
            m_s = re.match(r'\s*Runda\s+\d+\s*/\s*Series\s+(\d+)', title, re.I)
            m_sf = re.match(r'\s*SF\s+([A-Z])', title, re.I)
            if m_s:
                stage, heat_label = 'S' + m_s.group(1), f'S{m_s.group(1)} bieg {heat_no}'
                st_kind = 'S'
            elif m_sf:
                stage, heat_label = 'SF', f'Półfinał {m_sf.group(1).upper()}'
                st_kind = 'SF'
            else:
                stage, heat_label = 'F', 'Finał'
                st_kind = 'F'
            entries = []
            r = r0 + 1
            while True:
                nm = ws.cell(r, c0).value
                pos = num(ws.cell(r, c0 + 1).value)
                if not nm or pos is None:
                    break
                entries.append({'name': str(nm).strip(), 'order': 'ns', 'pos': int(pos),
                                'pts': num(ws.cell(r, c0 + 4).value),
                                'approx': False,
                                'pole': num(ws.cell(r, c0 + 2).value) == 1.0,
                                'bl': num(ws.cell(r, c0 + 3).value) == 1.0})
                r += 1
            entries.sort(key=lambda e: e['pos'])
            self.add_race(ev, f'{eid}|{stage}|{heat_no}', stage, date, entries, stage=stage,
                          heat=heat_label, kind='heat')
            ev['rounds'][-1]['mult'] = STAGE_MULT[st_kind]
        ws = wb['GENERAL STANDING']
        name_col, pts_col = general_cols
        last = 0
        for r in range(8, ws.max_row + 1):
            pos = num(ws.cell(r, 1).value)
            nm = ws.cell(r, name_col).value
            if pos is None or not nm:
                continue
            if pos <= last:
                break  # kolejne tabele w arkuszu (inne zestawienia) - bierzemy tylko pierwszą
            last = pos
            self.standing(ev, pos, nm, 'ns', num(ws.cell(r, pts_col).value))
        return ev

    # ------------------------------------------------------------ PLK Gdańsk (tylko punkty za rundę)
    def extract_gdansk(self, fname, season, eid, name):
        wb = self.load(fname)
        if not wb:
            return
        ev = self.add_event(eid, 'PLG', name, None, approx_dates=True, season=season)
        ws = wb[wb.sheetnames[0]]
        cols = [c for c in range(3, ws.max_column + 1) if 'runda' in str(ws.cell(1, c).value or '').lower()]
        start = GDANSK_START[season]
        for i, c in enumerate(cols):
            pts = {}
            for r in range(2, ws.max_row + 1):
                nm = ws.cell(r, 2).value
                if not nm:
                    continue
                v = ws.cell(r, c).value
                if is_absent_marker(v):
                    continue  # x = nie startował
                pv = num(v)
                if pv is not None:
                    pts[str(nm).strip()] = pv
            self.points_round(ev, f'{eid}|R{i + 1}', f'Runda {i + 1}', start + dt.timedelta(days=14 * i),
                              pts, 'ns', include_zero=True)
        # klasyfikacje końcowe (BEST) per kategoria
        for cls in ('OPEN', 'MASTERS', 'JUNIOR'):
            cand = [s for s in wb.sheetnames if s.startswith(cls) and 'BEST' in s]
            if not cand and cls == 'OPEN':
                cand = [s for s in wb.sheetnames if 'BEST' in s and 'MASTERS' not in s and 'JUNIOR' not in s]
            if not cand:
                continue
            w = wb[cand[0]]
            hdr = [str(w.cell(1, c).value or '') for c in range(1, w.max_column + 1)]
            best_col = next((i + 1 for i, h in enumerate(hdr) if 'BEST' in h), None)
            for r in range(2, w.max_row + 1):
                pos, nm = num(w.cell(r, 1).value), w.cell(r, 2).value
                tot = num(w.cell(r, best_col).value) if best_col else None
                if pos is None or not nm or not tot:
                    continue
                self.standing(ev, pos, nm, 'ns', tot, cls)

    # ------------------------------------------------------------ Pomorska Liga (VI, VII, Lato 2026) - tu są dokładne miejsca
    def extract_pomorska(self, fname):
        wb = self.load(fname)
        if not wb:
            return
        specs = [
            ('VI Sezon Klasyfikacja szczegóło', 'VI Sezon (Skrócona + Sortowana)', 'plg-s6', 'Pomorska Liga Kartingowa - VI Sezon', 6, 2026),
            ('VII Sezon - Klasyfikacja szczeg', 'VII Sezon - Klasyfikacja', 'plg-s7', 'Pomorska Liga Kartingowa - VII Sezon', 7, 2026),
            ('LATO 2026 - Klasyfikacja szczeg', 'LATO 2026 - Klasyfikacja', 'plg-lato26', 'Pomorska Liga Kartingowa - Lato 2026', 'lato26', 2026),
        ]
        for det, main, eid, name, season, year in specs:
            sn = next((s for s in wb.sheetnames if s.startswith(det)), None)
            if not sn:
                self.warnings.append(f'Brak arkusza {det}')
                continue
            ws = wb[sn]
            has_dates = False
            rounds = []
            for c in range(3, ws.max_column + 1):
                h = str(ws.cell(2, c).value or '')
                if re.match(r'\d+\.\s*Runda', h):
                    m = re.search(r'\((\d{1,2})\.(\d{1,2})\)', h)
                    d = dt.date(year, int(m.group(2)), int(m.group(1))) if m else None
                    has_dates = has_dates or bool(m)
                    rounds.append((c, h, d))
            ev = self.add_event(eid, 'PLG', name, None, approx_dates=not has_dates, season=season)
            end = next((r for r in range(3, ws.max_row + 1) if str(ws.cell(r, 1).value or '').strip() == 'MASTERS'), ws.max_row + 1)
            for i, (c, h, d) in enumerate(rounds):
                d = d or (GDANSK_START[season] + dt.timedelta(days=14 * i))
                entries = []
                for r in range(4, end):
                    nm = ws.cell(r, 2).value
                    if not nm:
                        continue
                    pos = num(ws.cell(r, c).value)
                    if pos is None:
                        continue  # x = nie startował
                    entries.append({'name': str(nm).strip(), 'order': 'ns', 'pos': int(pos), 'pts': num(ws.cell(r, c + 3).value),
                                    'approx': False, 'pole': ws.cell(r, c + 1).value is True, 'bl': ws.cell(r, c + 2).value is True})
                entries.sort(key=lambda e: e['pos'])
                self.add_race(ev, f'{eid}|R{i + 1}', f'Runda {i + 1}', d, entries)
            # klasyfikacje końcowe z arkusza głównego (kolejne bloki OPEN/MASTERS/JUNIOR)
            wm = wb[next(s for s in wb.sheetnames if s.startswith(main))]
            for c0 in range(1, wm.max_column + 1):
                cls = str(wm.cell(1, c0).value or '').strip()
                if cls not in ('OPEN', 'MASTERS', 'JUNIOR'):
                    continue
                best_col = None
                for cc in range(c0, min(c0 + 14, wm.max_column + 1)):
                    if 'BEST' in str(wm.cell(2, cc).value or '').upper():
                        best_col = cc
                        break
                for r in range(3, wm.max_row + 1):
                    pos, nm = num(wm.cell(r, c0).value), wm.cell(r, c0 + 1).value
                    if pos is None or not nm:
                        break
                    # BEST "N" = suma N najlepszych startów; -1 = kierowca niesklasyfikowany (za mało startów)
                    tot = num(wm.cell(r, best_col).value) if best_col else None
                    if tot and tot > 0:
                        self.standing(ev, pos, nm, 'ns', tot, cls)

    # ------------------------------------------------------------ Baltic Cup 2021/2022: dokładne miejsca z arkuszy rund (finały A/B/C/D)
    def extract_baltic_sheets(self, fname, year, eid):
        wb = self.load(fname)
        if not wb:
            return
        ev = self.add_event(eid, 'BC', f'Baltic Cup {year}', None, season=year)
        gen = wb['Klasyfikacja generalna']
        hdr_row = next(r for r in range(1, 30) if str(gen.cell(r, 1).value or '').lower().startswith('lp') and 'imi' in str(gen.cell(r, 2).value or '').lower())
        gen_cols = []
        for c in range(6, gen.max_column + 1):
            h = gen.cell(hdr_row, c).value
            if h is None or 'ile rund' in str(h).lower():
                break
            gen_cols.append((c, str(h)))
        gen_pts = defaultdict(dict)  # round_no -> identity key -> pts
        ident_name = {}
        for r in range(hdr_row + 1, gen.max_row + 1):
            nm = gen.cell(r, 2).value
            if not nm:
                break
            ident_name[Identity.key(nm)] = str(nm).strip()
            for i, (c, h) in enumerate(gen_cols):
                gen_pts[i + 1][Identity.key(nm)] = num(gen.cell(r, c).value)
            self.standing(ev, num(gen.cell(r, 1).value), nm, 'sn',
                          num(gen.cell(r, 4).value) or num(gen.cell(r, 3).value))

        def col_sig(h):
            m = re.match(r'\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})\s*\[(\w+)', h)
            y = int(m.group(3))
            return (dt.date(y + (2000 if y < 100 else 0), int(m.group(2)), int(m.group(1))), m.group(4).upper())

        # arkusz rundy -> numer kolumny w klasyfikacji (po dacie i wariancie NORMAL/REWERS z tytułu arkusza)
        sheets = []
        for s in wb.sheetnames:
            m = re.match(r'Runda\s+(\d+)\s*-\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})', s)
            if not m:
                continue
            y = int(m.group(4))
            title = str(wb[s].cell(2, 3).value or '').upper()
            variant = 'REWERS' if 'REWERS' in title else 'NORMAL'
            sheets.append((int(m.group(1)), s, dt.date(y + (2000 if y < 100 else 0), int(m.group(3)), int(m.group(2))), variant))
        sheets.sort()
        sheet_for_col = {}
        by_sig = defaultdict(list)
        for i, (c, h) in enumerate(gen_cols):
            by_sig[col_sig(h)].append(i + 1)
        for sig, cols_ in by_sig.items():
            cand = [sh for sh in sheets if (sh[2], sh[3]) == sig]
            for col_no, sh in zip(sorted(cols_), cand):
                sheet_for_col[col_no] = sh
        for rn in range(1, len(gen_cols) + 1):
            hname = gen_cols[rn - 1][1]
            if rn in sheet_for_col:
                sheet_no, s, d, _ = sheet_for_col[rn]
                ws = wb[s]
                hdr = next(r for r in range(1, 10) if str(ws.cell(r, 3).value or '').lower().startswith('pozycja'))
                entries = []
                grp = defaultdict(list)
                order_groups = []
                cur = None
                for r in range(hdr + 1, ws.max_row + 1):
                    g = ws.cell(r, 2).value
                    pos, nm = num(ws.cell(r, 3).value), ws.cell(r, 4).value
                    if g and str(g).strip() and len(str(g).strip()) == 1:
                        cur = str(g).strip()
                        order_groups.append(cur)
                    if pos is None or not nm or cur is None:
                        continue
                    if str(ws.cell(r, 5).value or '').strip().upper() == 'DNS':
                        continue  # nie wystartował
                    grp[cur].append((int(pos), str(nm).strip()))
                # grupy to drabinka awansów (zwycięzca B jedzie też w A) - kierowca liczy się raz, w najwyższej grupie
                overall, placed = 0, set()
                for g in order_groups:
                    for pos, nm in sorted(grp[g]):
                        k = Identity.key(nm)
                        if k in placed:
                            continue
                        placed.add(k)
                        overall += 1
                        entries.append({'name': nm, 'order': 'sn', 'pos': overall, 'pts': gen_pts[rn].get(k),
                                        'approx': False, 'group': g, 'gpos': pos})
                # kierowcy z punktami w generalce, których brak w arkuszu rundy - miejsce przybliżone (za sklasyfikowanymi)
                missing = sorted(((p, k) for k, p in gen_pts[rn].items() if p and k not in placed), key=lambda t: -t[0])
                for p, k in missing:
                    overall += 1
                    entries.append({'name': ident_name[k], 'order': 'sn', 'pos': overall, 'pts': p, 'approx': True})
                self.add_race(ev, f'{eid}|R{rn}', f'Runda {sheet_no}', d, entries)
            else:
                # brak arkusza rundy - tylko punkty z klasyfikacji generalnej
                d = None
                m = re.match(r'\s*(\d{1,2})\.(\d{1,2})\.(\d{2,4})', hname)
                if m:
                    y = int(m.group(3))
                    y += 2000 if y < 100 else 0
                    d = dt.date(y, int(m.group(2)), int(m.group(1)))
                pts = {ident_name[k]: p for k, p in gen_pts[rn].items() if p}
                self.points_round(ev, f'{eid}|R{rn}', f'Runda {rn}', d, pts, 'sn', include_zero=False)
                self.warnings.append(f'{eid} runda {rn}: brak arkusza - miejsca z punktów (bonus za BL może zaburzyć kolejność)')

    # ------------------------------------------------------------ Baltic Cup 2023: tylko punkty
    def extract_baltic_2023(self, fname, eid):
        wb = self.load(fname)
        if not wb:
            return
        ev = self.add_event(eid, 'BC', 'Baltic Cup 2023', None, season=2023)
        ws = wb['Klasyfikacja generalna']
        hdr = next(r for r in range(1, 30) if str(ws.cell(r, 1).value or '').lower().startswith('lp'))
        cols = []
        for c in range(6, ws.max_column + 1):
            h = ws.cell(hdr, c).value
            if h is None or 'ile rund' in str(h).lower():
                break
            cols.append((c, str(h)))
        for i, (c, h) in enumerate(cols):
            m = re.search(r'\[(\d{1,2})\.(\d{1,2})\.(\d{2})\]', h)
            d = dt.date(2000 + int(m.group(3)), int(m.group(2)), int(m.group(1))) if m else None
            pts = {}
            for r in range(hdr + 1, ws.max_row + 1):
                nm = ws.cell(r, 2).value
                if not nm:
                    break
                p = num(ws.cell(r, c).value)
                if p:
                    pts[str(nm).strip()] = p
            self.points_round(ev, f'{eid}|R{i + 1}', f'Runda {i + 1} ({h.split("[")[0].strip().title()})', d, pts, 'ns', include_zero=False)
        for r in range(hdr + 1, ws.max_row + 1):
            nm = ws.cell(r, 2).value
            if not nm:
                break
            self.standing(ev, num(ws.cell(r, 1).value), nm, 'ns', num(ws.cell(r, 4).value) or num(ws.cell(r, 3).value))
        self.warnings.append('baltic-2023: miejsca z punktów (bonus za BL może zaburzyć kolejność)')

    # ------------------------------------------------------------ Północna Liga (Włocławek) - tabele ligowe
    def extract_plw(self, fname, sheets, eid, name, year, order, sum_label_skip=('suma',)):
        wb = self.load(fname)
        if not wb:
            return
        ev = self.add_event(eid, 'PLW', name, None, season=year)
        round_no = 0
        final_ws = None
        for sn in sheets:
            ws = wb[sn]
            hdr = next(r for r in range(1, 6) if str(ws.cell(r, 1).value or '').strip().upper() == 'MIEJSCE')
            cols = []  # (col, label, qcol, blcol)
            for c in range(3, ws.max_column + 1):
                h = str(ws.cell(hdr, c).value or '').strip()
                if re.match(r'^\d+\s+RUNDA', h, re.I):
                    q = bl = None
                    for cc in (c + 1, c + 2):
                        hv = str(ws.cell(hdr, cc).value or '').strip().upper()
                        if hv == 'Q':
                            q = cc
                        elif hv == 'BL':
                            bl = cc
                    cols.append((c, re.sub(r'\s+', ' ', h), q, bl))
            data_rows = [r for r in range(hdr + 2, ws.max_row + 1) if ws.cell(r, 2).value and ws.cell(r, 1).value is not None]
            for c, label, q, bl in cols:
                rn = int(re.match(r'^(\d+)', label).group(1))
                d = parse_pl_date(ws.cell(hdr + 1, c).value, year)
                pts, extras = {}, {}
                qvals = {}
                for r in data_rows:
                    nm = str(ws.cell(r, 2).value).strip()
                    p = num(ws.cell(r, c).value)
                    if not p:  # 0 lub puste = nie jechał
                        continue
                    pts[nm] = p
                    qv = num(ws.cell(r, q).value) if q else None
                    qvals[nm] = qv
                    extras[nm] = {'bl': bool(num(ws.cell(r, bl).value)) if bl else False}
                if qvals and any(qvals.values()):
                    qmax = max(v for v in qvals.values() if v)
                    for nm, v in qvals.items():
                        extras[nm]['pole'] = bool(v) and v == qmax
                self.points_round(ev, f'{eid}|R{rn}', f'Runda {label.title() if False else label}', d, pts, order, include_zero=False, extras=extras)
            final_ws = (ws, hdr)
        ws, hdr = final_ws
        sum_col = next((c for c in range(ws.max_column, 2, -1) if str(ws.cell(hdr, c).value or '').strip().lower().startswith('suma') and 'pół' not in str(ws.cell(hdr, c).value).lower()), None)
        for r in range(hdr + 2, ws.max_row + 1):
            pos, nm = num(ws.cell(r, 1).value), ws.cell(r, 2).value
            if pos is None or not nm:
                continue
            tot = num(ws.cell(r, sum_col).value) if sum_col else None
            self.standing(ev, pos, nm, order, tot)

    # ------------------------------------------------------------ uruchomienie
    def run(self):
        self.extract_heats('PCC 2024.xlsx', 'pcc-2024', 'PCC', 'PCC 2024', PCC_DATE, (3, 9))
        self.extract_heats('RTT 2024 - 27.10.2024 - Gdańsk.xlsx', 'rtt-2024', 'RTT', 'RTT 2024 (Gdańsk)', RTT_DATE, (2, 7))

        self.extract_baltic_sheets('Klasyfikacja Generalna - KartCenter Baltic Cup 2021.xlsx', 2021, 'bc-2021')
        self.extract_baltic_sheets('Klasyfikacja Generalna - KartCenter Baltic Cup 2022.xlsx', 2022, 'bc-2022')
        self.extract_baltic_2023('Klasyfikacja Generalna - KartCenter Baltic Cup 2023.xlsx', 'bc-2023')

        self.extract_plw('PLK 2021 TABELA LIGOWA.xlsx', ['Tabela Ligowa'], 'plw-2021', 'Północna Liga Kartingowa 2021', 2021, 'ns')
        self.extract_plw('_PLK 2022 TABELA LIGOWA.xlsx', ['PLK Kwiecień 2022'], 'plw-2022-04', 'Północna Liga Kartingowa - Kwiecień 2022', 2022, 'ns')
        self.extract_plw('_PLK 2022 TABELA LIGOWA.xlsx', ['PLK Październik 2022'], 'plw-2022-10', 'Północna Liga Kartingowa - Październik 2022', 2022, 'sn')
        self.extract_plw('PLK 2023 TABELA LIGOWA.xlsx', ['PLK 2023 12', 'PLK 2023 22'], 'plw-2023', 'Północna Liga Kartingowa 2023', 2023, 'ns')

        gd = [(1, 'I SEZON PLK (GDAŃSK) - KLASYFIKACJA GENERALNA.xlsx', 'plg-s1', 'Pomorska Liga Kartingowa - I Sezon'),
              (2, 'II SEZON PLK (GDAŃSK) - KLASYFIKACJA GENERALNA.xlsx', 'plg-s2', 'Pomorska Liga Kartingowa - II Sezon'),
              (3, 'III SEZON PLK (GDAŃSK) - KLASYFIKACJA GENERALNA.xlsx', 'plg-s3', 'Pomorska Liga Kartingowa - III Sezon'),
              (4, 'IV SEZON PLK (GDAŃSK) - KLASYFIKACJA GENERALNA.xlsx', 'plg-s4', 'Pomorska Liga Kartingowa - IV Sezon'),
              ('lato25', 'LATO 2025 - PLK (GDAŃSK) - KLASYFIKACJA GENERALNA.xlsx', 'plg-lato25', 'Pomorska Liga Kartingowa - Lato 2025'),
              (5, 'V SEZON PLK (GDAŃSK) - KLASYFIKACJA GENERALNA.xlsx', 'plg-s5', 'Pomorska Liga Kartingowa - V Sezon')]
        for season, f, eid, name in gd:
            self.extract_gdansk(f, season, eid, name)
        self.extract_pomorska('Pomorska Liga Kartingowa (E1GOKART Gdańsk) - KLASYFIKACJA GENERALNA.xlsx')


# ---------------------------------------------------------------- budowa danych wynikowych
def build(ex):
    ident = ex.ident
    ids = {}
    used = set()

    def driver_id(key):
        if key in ids:
            return ids[key]
        base = re.sub(r'[^a-z0-9]+', '-', strip_diacritics(ident.display(key)).lower()).strip('-') or 'kierowca'
        slug, n = base, 2
        while slug in used:
            slug = f'{base}-{n}'
            n += 1
        used.add(slug)
        ids[key] = slug
        return slug

    # chronologia
    def sort_key(r):
        return (r['date'] or '9999', r['idx'])
    races = sorted(ex.races, key=sort_key)

    drivers = {}

    def get(key):
        did = driver_id(key)
        if did not in drivers:
            drivers[did] = {'id': did, 'name': ident.display(key), 'variants': sorted({n for (n, o) in ident.groups[key]}),
                            'results': [], 'standings': [], 'elo_hist': []}
        return drivers[did]

    elo, games = defaultdict(lambda: 1500.0), defaultdict(int)
    peak = {}
    ev_by_id = {e['id']: e for e in ex.events}

    for race in races:
        ents = race['entries']
        n = len(ents)
        for e in ents:
            d = get(e['key'])
            d['results'].append({
                'e': race['event'], 'r': race['rid'], 'n': race['name'], 'd': race['date'], 'p': e['pos'], 'f': n,
                'pt': e.get('pts'), 'a': 1 if e.get('approx') else 0, 'h': race.get('heat'),
                'q': 1 if e.get('pole') else 0, 'bl': 1 if e.get('bl') else 0,
            })
        if n >= 2:
            k_base = SERIES_K[race['series']] * race.get('mult', 1.0)
            delta = {}
            for i, a in enumerate(ents):
                ra = elo[a['key']]
                tot = 0.0
                exp_sum = act_sum = 0.0
                for j, b in enumerate(ents):
                    if i == j:
                        continue
                    rb = elo[b['key']]
                    exp = 1 / (1 + 10 ** ((rb - ra) / 400))
                    s = 1.0 if a['pos'] < b['pos'] else (0.5 if a['pos'] == b['pos'] else 0.0)
                    tot += s - exp
                    exp_sum += exp
                    act_sum += s
                k = k_base * (1.5 if games[a['key']] < 10 else 1.0)
                delta[a['key']] = k * tot / (n - 1)
                a['elo_info'] = {'eb': round(ra, 1), 'ex': round(exp_sum / (n - 1), 3), 'ac': round(act_sum / (n - 1), 3),
                                 'k': k, 'new': games[a['key']] < 10}
            for key, dl in delta.items():
                elo[key] += dl
                games[key] += 1
                peak[key] = max(peak.get(key, 1500.0), elo[key])
                get(key)['elo_hist'].append([race['date'], round(elo[key], 1), race['event'], race['name']])
        for e in ents:
            e['elo_after'] = round(elo[e['key']], 1)

    # Elo liczone osobno dla każdej serii (do filtrowania rankingu po lidze/turnieju)
    series_elo = {}
    for ser in SERIES:
        s_elo, s_games = defaultdict(lambda: 1500.0), defaultdict(int)
        for race in races:
            if race['series'] != ser:
                continue
            ents = race['entries']
            n = len(ents)
            if n < 2:
                continue
            k_base = SERIES_K[ser] * race.get('mult', 1.0)
            delta = {}
            for i, a in enumerate(ents):
                ra = s_elo[a['key']]
                tot = 0.0
                for j, b in enumerate(ents):
                    if i == j:
                        continue
                    exp = 1 / (1 + 10 ** ((s_elo[b['key']] - ra) / 400))
                    s = 1.0 if a['pos'] < b['pos'] else (0.5 if a['pos'] == b['pos'] else 0.0)
                    tot += s - exp
                k = k_base * (1.5 if s_games[a['key']] < 10 else 1.0)
                delta[a['key']] = k * tot / (n - 1)
            for key, dl in delta.items():
                s_elo[key] += dl
                s_games[key] += 1
        series_elo[ser] = (s_elo, s_games)

    # klasyfikacje końcowe
    for ev in ex.events:
        for s in ev['standings']:
            d = get(s['key'])
            d['standings'].append({'e': ev['id'], 'cls': s['cls'], 'pos': s['pos'], 'total': s['total'],
                                   'of': sum(1 for x in ev['standings'] if x['cls'] == s['cls'])})

    # statystyki
    for did, d in drivers.items():
        key = next(k for k, v in ids.items() if v == did)
        res = d['results']
        pos = [r['p'] for r in res]
        nr = len(res)
        exact = [r['p'] for r in res if not r['a']]
        d['stats'] = {
            'races': nr,
            'wins': sum(1 for p in pos if p == 1),
            'podiums': sum(1 for p in pos if p <= 3),
            'top5': sum(1 for p in pos if p <= 5),
            'top10': sum(1 for p in pos if p <= 10),
            'avg_pos': round(sum(pos) / nr, 2) if nr else None,
            'avg_field_pct': round(sum(r['p'] / r['f'] for r in res) / nr * 100, 1) if nr else None,
            'best': min(pos) if pos else None,
            'poles': sum(r['q'] for r in res),
            'best_laps': sum(r['bl'] for r in res),
            'events': len({r['e'] for r in res}),
            'titles': sum(1 for s in d['standings'] if s['pos'] == 1 and s['cls'] == 'OPEN'),
            'class_titles': sum(1 for s in d['standings'] if s['pos'] == 1 and s['cls'] != 'OPEN'),
            'season_podiums': sum(1 for s in d['standings'] if s['pos'] <= 3 and s['cls'] == 'OPEN'),
            'first_date': min((r['d'] for r in res if r['d']), default=None),
            'last_date': max((r['d'] for r in res if r['d']), default=None),
        }
        by_series = {}
        for r in res:
            s = ev_by_id[r['e']]['series']
            b = by_series.setdefault(s, {'races': 0, 'wins': 0, 'podiums': 0, 'sum': 0, 'best': 99999})
            b['races'] += 1
            b['wins'] += r['p'] == 1
            b['podiums'] += r['p'] <= 3
            b['sum'] += r['p']
            b['best'] = min(b['best'], r['p'])
        for s, b in by_series.items():
            b['avg_pos'] = round(b.pop('sum') / b['races'], 2)
            s_elo, s_games = series_elo[s]
            b['elo'] = round(s_elo[key], 1) if s_games[key] else None
            b['elo_games'] = s_games[key]
            s_gen = [st for st in d['standings'] if st['cls'] == 'OPEN' and ev_by_id[st['e']]['series'] == s]
            b['lpr'] = round(sum(lpr_points(st['pos'], st['of']) * LPR_WEIGHT.get(s, 1) for st in s_gen)) if s_gen else None
        d['by_series'] = by_series
        dist = defaultdict(int)
        for r in res:
            dist[str(r['p']) if r['p'] <= 20 else '21+'] += 1
        d['dist'] = dict(dist)
        d['elo'] = round(elo[key], 1) if games[key] else None
        d['elo_peak'] = round(peak.get(key, 1500.0), 1) if games[key] else None
        d['elo_games'] = games[key]
        # LPR (League Power Ranking): suma punktów za miejsce w klasyfikacjach generalnych (OPEN) x waga imprezy
        gen = [s for s in d['standings'] if s['cls'] == 'OPEN']
        d['lpr'] = round(sum(lpr_points(s['pos'], s['of']) * LPR_WEIGHT.get(ev_by_id[s['e']]['series'], 1) for s in gen)) if gen else None

    # rankingi (min. 10 wyścigów = klasyfikowany)
    ranked = sorted([d for d in drivers.values() if d['elo'] is not None and d['stats']['races'] >= 10], key=lambda x: -x['elo'])
    for i, d in enumerate(ranked):
        d['elo_rank'] = i + 1
    lpr_ranked = sorted([d for d in drivers.values() if d['lpr'] is not None], key=lambda x: -x['lpr'])
    for i, d in enumerate(lpr_ranked):
        d['lpr_rank'] = i + 1
    for d in drivers.values():
        d.setdefault('elo_rank', None)
        d.setdefault('lpr_rank', None)
        d['results'].sort(key=lambda r: (r['d'] or '9999'))

    events = []
    for ev in ex.events:
        dates = [r['date'] for r in ev['rounds'] if r['date']]
        rule = None
        if ev['id'] in COUNT_RULES:
            kind, n = COUNT_RULES[ev['id']]
            rule = {'kind': kind, 'n': n, 'counted': n if kind == 'best' else len(ev['rounds']) - n}
        events.append({
            'id': ev['id'], 'series': ev['series'], 'series_name': ev['series_name'], 'name': ev['name'], 'rule': rule,
            'approx_dates': ev['approx_dates'], 'date_start': min(dates) if dates else None, 'date_end': max(dates) if dates else None,
            'standings': [{'pos': s['pos'], 'd': driver_id(s['key']), 'total': s['total'], 'cls': s['cls']} for s in sorted(ev['standings'], key=lambda s: (s['cls'], s['pos']))],
            'rounds': [{'rid': r['rid'], 'name': r['name'], 'date': r['date'], 'heat': r.get('heat'), 'stage': r.get('stage'),
                        'k': SERIES_K[ev['series']], 'mult': r.get('mult', 1.0),
                        'results': [{'d': driver_id(e['key']), 'p': e['pos'], 'pt': e.get('pts'), 'a': 1 if e.get('approx') else 0,
                                     **({'el': {**e['elo_info'], 'ea': e['elo_after']}} if 'elo_info' in e else {})} for e in r['entries']]}
                       for r in ev['rounds']],
        })
    return {'generated': dt.datetime.now().isoformat(timespec='seconds'), 'series': SERIES, 'events': events,
            'drivers': sorted(drivers.values(), key=lambda d: (-(d['elo'] or 0), d['name']))}


if __name__ == '__main__':
    ex = Extractor()
    ex.run()
    out = build(ex)
    target = BASE / 'driver_stats.json'
    target.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    (BASE / 'karting-stats' / 'public').mkdir(exist_ok=True)
    (BASE / 'karting-stats' / 'public' / 'driver_stats.json').write_text(target.read_text(encoding='utf-8'), encoding='utf-8')
    print('Zdarzenia:', len(out['events']), '| kierowcy:', len(out['drivers']), '| wyścigi:', len(ex.races),
          '| wyniki:', sum(len(d['results']) for d in out['drivers']))
    for e in out['events']:
        print(f"  {e['id']:12} rundy={len(e['rounds']):3} wyniki={sum(len(r['results']) for r in e['rounds']):5} klasyf={len(e['standings']):4} {e['date_start']}..{e['date_end']}")
    for w in ex.warnings:
        print('UWAGA:', w)

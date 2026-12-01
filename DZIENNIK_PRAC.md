# KartingStats – dziennik prac (dla przyszłego asystenta)

Plik opisuje, co zbudowano, po co, jak to działa i jakimi narzędziami pracujemy. Czytaj go przed zmianami w projekcie.
Ostatnia aktualizacja: 2026-12-01.

## 1. Cel projektu
Strona ze statystykami kartingowymi (PCC, RTT, Pomorska Liga Gdańsk, Północna Liga Włocławek, Baltic Cup) budowana z arkuszy Excel.
Pokazuje rankingi kierowców (Elo i LPR), turnieje i ligi, zwycięzców, porównania kierowców i szczegóły pojedynczych wyścigów.
Strona: https://hans199393.github.io/KartingStats/  |  Repo: https://github.com/Hans199393/KartingStats (gałąź `main`).

## 2. Architektura i przepływ danych
```
pliki *.xlsx (G:\Gokarty)  ->  extract_v2.py  ->  driver_stats.json  ->  karting-stats/public/driver_stats.json  ->  aplikacja React  ->  GitHub Pages
```
- **`extract_v2.py`** – jedyny aktywny ekstraktor (reszta skryptów `*.py` w katalogu to stare, nieużywane próby/analizy). Czyta arkusze, scala tożsamości kierowców (aliasy, zdrobnienia, literówki), liczy Elo, LPR i statystyki, zapisuje `driver_stats.json` i kopiuje go do `karting-stats/public/`.
- **`karting-stats/`** – aplikacja Vite + React 19 + TypeScript + Tailwind 4 + framer-motion + recharts. Routing przez hash (`#/...`), bez backendu; dane ładowane z `driver_stats.json`.
- **Wdrożenie:** `.github/workflows/deploy.yml` – każdy push na `main` buduje (`npm ci`, `npm run build` w `karting-stats`) i publikuje na GitHub Pages (ok. 40–55 s). Sprawdzanie: `gh run list --repo Hans199393/KartingStats --limit 1`.
- **`.gitignore`** ignoruje wszystko poza białą listą (`extract_v2.py`, `*.xlsx`, `.github/`, `karting-stats/`, `README.md`, `DZIENNIK_PRAC.md`). Nowy plik poza tą listą trzeba najpierw dopisać do `.gitignore`. Plik `driver_stats.json` w katalogu głównym NIE jest w repo – w repo jest tylko kopia w `karting-stats/public/`.

## 3. Jak pracować (komendy)
```powershell
cd G:\Gokarty
python extract_v2.py                         # przelicza dane -> driver_stats.json (+ kopia w public/)
cd karting-stats
npm run dev                                  # podgląd lokalny, zwykle http://localhost:5173
npx tsc -b                                   # sprawdzenie typów
npm run build                                # tsc -b + vite build (to samo robi CI)
cd ..; git add extract_v2.py karting-stats/public/driver_stats.json karting-stats/src
git commit -m "..." -m "Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>"
git push origin main
```
Po każdej zmianie w `extract_v2.py` trzeba uruchomić ekstraktor i zacommitować nowe `karting-stats/public/driver_stats.json`.

## 4. Zasady biznesowe (WAŻNE – ustalone z użytkownikiem)
### Klasyfikacje: OPEN vs Masters/Junior
- OPEN = generalna klasyfikacja, tam „liczy się najbardziej”. Masters (40+) i Junior to **osobne klasyfikacje końcowe z tych samych wyścigów** – ten sam kierowca nie może być liczony dwa razy za ten sam wyścig.
- Wyniki wyścigów istnieją tylko raz na kierowcę (`results`). Masters/Junior występują wyłącznie jako wpisy `standings` z `cls` = `MASTERS`/`JUNIOR`.
- Elo, wygrane, podia, LPR, tytuły i „zwycięzca turnieju” liczą **tylko OPEN**. Tytuły Masters/Junior to osobno `class_titles`.

### Generalka: tylko N najlepszych startów
- Gdy w arkuszu jest „BEST "N"”, do generalki liczą się tylko punkty z N najlepszych startów. Stałe w `COUNT_RULES` (`extract_v2.py`):
  - Pomorska Liga: sezony I–VII = best 5; Lato 2025 i Lato 2026 = best 2.
  - Baltic Cup: „Suma – N najgorszych wyników”: 2021 odrzuca 2 (10 z 12 rund), 2022 odrzuca 3 (12 z 15), 2023 odrzuca 2 (8 z 10).
- Wynik jest eksportowany jako `event.rule = {kind, n, counted}`. UI (komponent `StandingRow`) zaznacza, które rundy się liczą (✓), a które nie (przekreślone), i podaje sumę wszystkich startów vs liczącą się.
- W arkuszach Pomorskiej Ligi `-1` w kolumnie BEST oznacza kierowcę **niesklasyfikowanego** (za mało startów) – takich kierowców pomijamy w generalce (jak w VII i Lato 2026). Wymaga to rozpoznawania nagłówka niezależnie od wielkości liter (`Best "5"` w VI Sezonie).

### Elo (RPR – Race Power Ranking)
- Liczone chronologicznie, osobno dla **każdego wyścigu (rundy/biegu)**, start 1500.
- Pojedynek z każdym rywalem: wynik oczekiwany `1 / (1 + 10^((Elo_rywala − Elo_własne)/400))`, wynik faktyczny 1 / 0,5 / 0 (lepsze miejsce / remis / gorsze).
- Zmiana Elo = `K × (średni wynik faktyczny − średni oczekiwany)`.
- `K` = bazowe wg serii (`SERIES_K`: PCC 48, RTT 36, ligi i BC 24) × mnożnik etapu (`STAGE_MULT`: S 1,0, półfinał 1,25, finał 1,5) × 1,5 przez pierwsze 10 startów kierowcy.
- Elo nie jest zerosumowe i nie wygasa (nowi kierowcy zaczynają od 1500 i zwykle odchodzą poniżej – stąd średnio rośnie Elo regularnych). Użytkownik o to pytał; propozycje poprawy (obniżenie mnożnika dla nowych, normalizacja, spadek za nieaktywność) czekają na jego decyzję.
- Kierowca jest „sklasyfikowany” w Elo od 10 wyścigów; poniżej pokazujemy Elo ze znakiem „~” i sortujemy na końcu.
- **Elo per seria:** przy filtrowaniu rankingu po lidze/turnieju Elo jest liczone od nowa tylko z wyścigów tej serii (`by_series[seria].elo`, `elo_games`).
- Do każdego wyniku w rundzie eksportujemy szczegóły (`results[].el` = `{eb, ea, ex, ac, k, new}`), a do rundy `k` i `mult` – na tej podstawie strona wyścigu pokazuje rozpisaną matematykę i listę pojedynków.

### LPR (League Power Ranking)
- Liczony **wyłącznie z klasyfikacji generalnych OPEN**, jako **suma** (nie średnia) punktów z generalek.
- Punkty za generalkę: `100 × 0,8^(miejsce−1)` + premia za podium (+40 / +20 / +10), × mnożnik liczebności stawki `clamp(√(uczestnicy/40), 0,6, 1,6)`, × waga imprezy (`LPR_WEIGHT`: PCC ×3, RTT ×2, ligi ×1). Zaokrąglane do całości.
- Dlaczego tak: stary system (suma/średnia z płaskich progów) premiował samą liczbę startów i traktował 10. miejsce z 18 jak 10. ze 112; użytkownik chciał mocniej nagradzać zwycięstwa/podia i uwzględniać wielkość stawki (np. Dołżycki z wygraną i trzema 2. miejscami miał być wyżej niż Kłos z samymi miejscami 7–14).
- LPR per seria: `by_series[seria].lpr` (te same wzory, tylko generalki tej serii). Ranking LPR nie ma progu minimalnej liczby wyścigów (`lpr_rank` dla każdego z generalką).
- Na stronie rankingów LPR i Elo to **dwa osobne widoki** z własnymi statystykami (LPR: generalki, tytuły, podia, top 10, najlepsze miejsce, średnie miejsce w generalce; Elo: wyścigi, wygrane, % wygranych, podia, średnie miejsce).

## 5. Strony aplikacji (`karting-stats/src`)
| Hash | Plik | Opis |
|---|---|---|
| `#/` | `pages/Dashboard.tsx` | Start: lider, Top 10 Elo i LPR (rozwijane do pełnej tabeli), rankingi „najwięcej…” (rozwijane), lista imprez |
| `#/ranking` | `pages/Rankings.tsx` | Rankingi: przełącznik Elo (wyścigi) / LPR (generalki), filtr serii, minimum startów/generalek, sortowanie |
| `#/events[/id]` | `pages/Tournaments.tsx` | Turnieje i ligi: klasyfikacja końcowa (rozwijane szczegóły rund), podgląd rundy, przycisk do strony wyścigu |
| `#/race/<rid>` | `pages/Race.tsx` | Pojedynczy wyścig: wyniki, Elo po/zmiana, po rozwinięciu tabela Elo i lista pojedynków z rywalami; nawigacja do poprzedniej/następnej rundy. `rid` ma postać `event|runda`, w linku przez `encodeURIComponent` |
| `#/winners` | `pages/Winners.tsx` | Zwycięzcy: podium 2-1-3 każdej imprezy (+ zwycięzcy Masters/Junior), tabela medalowa, rozwijane pełne klasyfikacje |
| `#/driver/<id>` | `pages/DriverProfile.tsx` | Profil kierowcy (statystyki, wykres Elo, klasyfikacje, rywale, wszystkie wyścigi z linkami do `#/race/...`) |
| `#/compare/a/b` | `pages/Compare.tsx` | Porównanie dwóch kierowców |

Wspólne elementy: `ui.tsx` (`PosBadge`, `SeriesChip`, `DriverLink`, `StandingRow`, wykresy), `data.tsx` (typy `Driver`, `KEvent`, `EventRound`, `EloDetail`, `useData`).

## 6. Dziennik zmian (chronologicznie, commity na `main`)
1. `e58c959` – LPR jako suma z generalek (zamiast średniej z wyścigów); Elo i LPR liczone osobno dla każdej serii przy filtrowaniu rankingu.
2. `7e3b5f9` – strona pojedynczego wyścigu `#/race/...` (+ linki z Turnieje i z profilu kierowcy), rozwijane szczegóły Elo.
3. `4f4b39d` – w szczegółach wyścigu lista pojedynków (rywal, miejsce, Elo przed, szansa, wynik, różnica) – żeby było widać skąd „wynik oczekiwany”.
4. `e3f34ff` – nowy wzór LPR (miejsce, stawka, premia za podium); zakładka „Zwycięzcy”; „rozwiń całą tabelę” w tabeli medalowej, kartach imprez i na stronie startowej.
5. `2f714cd` – Rankingi: osobne widoki Elo i LPR z własnymi statystykami; „Top 10 LPR” na starcie pokazuje statystyki generalek; zakładka nawigacji przemianowana na „Rankingi”.
6. `41137cc` – generalka liczy tylko N najlepszych startów (`COUNT_RULES`), rozwijane szczegóły rund w każdej klasyfikacji końcowej (`StandingRow`), poprawka VI Sezonu Pomorskiej Ligi (nagłówek `Best "5"` pisany małymi literami powodował liczenie pełnej sumy, np. Mielewczyk 209 → 162), uzupełnienie brakujących startów w Baltic Cup 2022 (dane z klasyfikacji generalnej bez wpisu w arkuszu rundy; miejsce przybliżone), pominięcie kierowców niesklasyfikowanych (`-1`).
7. Poprawka miejsc w I Sezonie PLK Gdańsk, Runda 1 (`ROUND_FIXES`) oraz dodanie tego dziennika do repo.

## 7. Znane ograniczenia / sprawy otwarte
- Ręczne poprawki miejsc w rundach liczonych z samych punktów (remisy, bonus za best lap) są w `ROUND_FIXES` w `extract_v2.py` (klucz = `rid` rundy, np. `plg-s1|R1`). Pierwsza poprawka: I Sezon PLK Gdańsk, Runda 1 – Wiktor Wota 7. miejsce (22 pkt + 1 za best lap = 23, BL), Michał Kłos 6. (23 pkt); wcześniej obaj byli na 6. miejscu.
- Szczegóły rund w generalce są tylko dla OPEN; Masters/Junior mają własną punktację rund, której nie ma w danych.
- Pojedyncze rozjazdy danych nieruszane: Adam Chiliński w Baltic Cup 2023 (ten sam kierowca dwa razy pod jedną nazwą), Mateusz Korwel w I Sezonie Pomorskiej Ligi (suma w arkuszu ≠ suma 5 najlepszych).
- Niesklasyfikowani (`-1`) w ligach Pomorskich są pomijani w generalkach (po naprawie VI Sezon ma 25 sklasyfikowanych zamiast 43). Jeśli użytkownik chce ich pokazywać, trzeba dodać flagę „nkl.” i wykluczyć z LPR/tytułów.
- Daty rund w Pomorskiej Lidze są przybliżone (pliki ich nie podają) – oznaczone na stronie.
- Elo: do rozważenia ewentualna korekta inflacji (patrz sekcja Elo).

## 8. Wskazówki robocze (środowisko i preferencje użytkownika)
- System: Windows, PowerShell 5.1. Nie używać `python -c "..."` z cudzysłowami ani heredoców – skrypt pythonowy wysyłać przez here-string do `python -` (`@'...'@ | python -`). Ścieżki z polskimi znakami w skryptach znajdować przez `glob`, a nie wpisywać wprost (bywa `OSError`). Konsola psuje polskie znaki przy wypisywaniu – to tylko wyświetlanie, dane są poprawne (UTF-8).
- `git push` wypisuje na stderr, co PowerShell raportuje jako błąd (`NativeCommandError`) – to normalne; sprawdzaj `git log origin/main` i `gh run list`.
- Po wdrożeniu użytkownik może widzieć starą wersję z cache: Ctrl+F5 lub okno incognito. Lokalnie po zmianie `driver_stats.json` odśwież stronę (reload), bo dane są cache'owane.
- Użytkownik pisze po polsku, woli krótkie, konkretne odpowiedzi i prosi o pytanie, gdy są wątpliwości (przy projektowaniu LPR odrzucił listę „modeli” – lepiej pytać o to, co ma się liczyć, i pokazywać przykłady z danych). **Push na GitHub wykonuj dopiero po wyraźnym poleceniu.** Commity zawierają trailer `Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>`.
- Weryfikacja: `npx tsc -b`, `npm run build`, a UI sprawdzaj w przeglądarce (dev server 5173). Dane po zmianach ekstraktora warto zweryfikować skryptem porównującym sumy z `standings` z sumą N najlepszych rund z `rounds` (ma być zgodność dla wszystkich imprez z `rule`).

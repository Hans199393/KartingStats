# KartingStats

Statystyki kierowców kartingowych: PCC 2024, RTT 2024, Pomorska Liga Kartingowa (Gdańsk), Północna Liga Kartingowa (Włocławek) i Baltic Cup. Ranking Elo śledzi formę kierowców w czasie (PCC > RTT > ligi).

## Struktura

- `*.xlsx` – źródłowe klasyfikacje generalne (każdy plik ma inny format)
- `extract_v2.py` – ekstraktor z osobnym handlerem dla każdego formatu. Zamienia punkty na miejsca tam, gdzie plik podaje tylko punkty, liczy Elo i zapisuje `driver_stats.json`
- `karting-stats/` – strona (React + Vite + Tailwind + Framer Motion + Recharts)

## Strona online

https://hans199393.github.io/KartingStats/

Wdrożenie na GitHub Pages dzieje się automatycznie po każdym pushu na `main` (`.github/workflows/deploy.yml`).

## Uruchomienie lokalne

```powershell
# (opcjonalnie) przeliczenie danych z Excela - wymaga Pythona i openpyxl
pip install openpyxl
python extract_v2.py

# strona
cd karting-stats
npm install
npm run dev
```

Gotowy `karting-stats/public/driver_stats.json` jest w repo, więc samo `npm install` i `npm run dev` wystarczą.

## Zasady danych

- Każda runda / sesja / bieg to osobny wyścig (PCC: S1, S2, S3, półfinał, finał).
- `x` w plikach = nie startował. `0` = start bez punktów, więc miejsce jest przybliżone i pokazywane jako np. `21+`.
- Daty PCC i PLK Gdańsk są przybliżone, bo pliki ich nie podają (do poprawy na górze `extract_v2.py`).
- Literówki w nazwiskach są scalane w `WORD_ALIAS` w `extract_v2.py`.
- Elo: K = 48 (PCC), 36 (RTT), 24 (ligi); półfinały x1.25, finały x1.5; ranking klasyfikuje od 10 wyścigów.

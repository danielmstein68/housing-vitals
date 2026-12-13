# Housing Vitals

A "vital signs" portal for housing: home values, rents, listings, permits, mortgage costs, occupancy and labor context, for the **US, New York State, New York City, California, San Francisco, Kentucky and Lexington**. Built for analysts: every number links to its source series and can be downloaded as CSV or JSON.

Each tile shows the latest value, its year-over-year change, a 5-year sparkline, and a signal placing the reading within the series' own 10-year history (see the in-app Methodology page).

## Layout

```
pipeline/
  config.py   geographies, indicators, and the FRED / Zillow series behind each
  build.py    fetch → summarize → write the static data API (stdlib only)
web/          Vite + React + TypeScript + Recharts front end
  public/data/  generated: catalog.json, vitals.json, series/*/*.json, csv/*.csv
.github/workflows/refresh-and-deploy.yml   nightly refresh + GitHub Pages deploy
```

## Run locally

```bash
python3 pipeline/build.py          # ~1–2 min; caches raw downloads for 12h in pipeline/.cache
cd web && npm install && npm run dev
```

Optional: set `FRED_API_KEY` (free at fred.stlouisfed.org) to use the official FRED API instead of the public CSV endpoint.

## Add an indicator or geography

Edit `pipeline/config.py`: add an entry to `INDICATORS` (or a geo to `GEOS` plus its series under each indicator), rerun `build.py`. The front end reads everything from `catalog.json`, so no UI changes are needed. A new geography also needs a color in `GEO_COLOR` (`web/src/data.ts`) and a `--series-N` variable in `styles.css`.

## Data API

| Path | Contents |
|---|---|
| `data/catalog.json` | geographies, indicators, every series with source ID, scope, coverage |
| `data/vitals.json` | `vitals[geo][indicator]` latest summary (value, y/y, percentile, signal, sparkline) |
| `data/series/{indicator}/{geo}.json` | full observation history |
| `data/csv/{indicator}__{geo}.csv` | same, as CSV |
| `data/csv/all_series_long.csv` | everything, long format |

## Known gaps / next steps

- Census ACS (income, cost burden, median gross rent at city level) needs a free `CENSUS_API_KEY`; this would add rent-to-income and price-to-income.
- No Lexington permits series on FRED; could pull directly from the Census Building Permits Survey place files.
- Zillow does not publish state-level ZORI; state rent tiles are omitted.

#!/usr/bin/env python3
"""Fetch every configured series, compute vital-sign summaries, and write the static data API.

Usage:  python3 pipeline/build.py [--out web/public/data] [--max-age-hours 12]

Standard library only. Raw downloads are cached in pipeline/.cache.
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import io
import json
import os
import statistics
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from config import GEOS, INDICATORS, SECTIONS, ZILLOW_FILES  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CACHE = Path(__file__).resolve().parent / ".cache"
UA = "housing-vitals-pipeline/0.1"


# ---------------------------------------------------------------- fetching
def _download(url: str) -> str:
    # FRED's public fredgraph endpoint rejects Python's HTTP client; curl is reliable everywhere.
    if "fredgraph" in url:
        return subprocess.run(["curl", "-sSfL", "--max-time", "120", url],
                              check=True, capture_output=True, text=True).stdout
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=300) as r:
        return r.read().decode("utf-8")


def http_get(url: str, max_age_h: float, cache_key: str | None = None) -> str:
    CACHE.mkdir(exist_ok=True)
    path = CACHE / hashlib.sha1((cache_key or url).encode()).hexdigest()
    if path.exists() and time.time() - path.stat().st_mtime < max_age_h * 3600:
        return path.read_text()
    last_err = None
    for attempt in range(4):
        try:
            body = _download(url)
            path.write_text(body)
            return body
        except Exception as e:  # network hiccup: back off and retry
            last_err = e
            time.sleep(2 ** attempt)
    if path.exists():
        print(f"  ! using stale cache for {url}: {last_err}", file=sys.stderr)
        return path.read_text()
    raise RuntimeError(f"failed to fetch {url}: {last_err}")


def fetch_fred(series_id: str, max_age_h: float) -> list[tuple[str, float]]:
    key = os.environ.get("FRED_API_KEY")
    if key:  # official API: faster and rate-limit friendly
        url = ("https://api.stlouisfed.org/fred/series/observations"
               f"?series_id={series_id}&api_key={key}&file_type=json")
        data = json.loads(http_get(url, max_age_h, cache_key=f"fredapi:{series_id}"))
        return [(o["date"], float(o["value"])) for o in data["observations"] if o["value"] not in (".", "")]
    text = http_get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}", max_age_h)
    if text.lstrip().startswith("<"):
        raise RuntimeError(f"FRED series {series_id} not found")
    rows = csv.reader(io.StringIO(text))
    next(rows)
    out = []
    for date, val in rows:
        if val not in (".", ""):
            out.append((date, float(val)))
    return out


_zillow: dict[str, dict] = {}


def fetch_zillow(dataset: str, region: str, max_age_h: float) -> list[tuple[str, float]]:
    if dataset not in _zillow:
        text = http_get(ZILLOW_FILES[dataset], max_age_h)
        reader = csv.reader(io.StringIO(text))
        header = next(reader)
        date_cols = [(i, h[:7] + "-01") for i, h in enumerate(header) if h[:2] in ("19", "20")]
        idx = {}
        for row in reader:
            rec = dict(zip(header[:8], row[:8]))
            obs = [(d, float(row[i])) for i, d in date_cols if i < len(row) and row[i]]
            idx[rec["RegionID"]] = obs
            if rec.get("RegionType") == "state":
                idx[rec["RegionName"]] = obs
        _zillow[dataset] = idx
    if region not in _zillow[dataset]:
        raise RuntimeError(f"Zillow {dataset}: region {region} not found")
    return _zillow[dataset][region]


# ---------------------------------------------------------------- analytics
def parse(d: str) -> dt.date:
    return dt.date.fromisoformat(d)


def infer_freq(obs) -> str:
    if len(obs) < 3:
        return "unknown"
    gaps = [(parse(b[0]) - parse(a[0])).days for a, b in zip(obs[-13:], obs[-12:])]
    g = statistics.median(gaps)
    return "weekly" if g < 10 else "monthly" if g < 40 else "quarterly" if g < 120 else "annual"


def value_year_ago(obs, i):
    """Observation closest to one year before obs[i] (within ±45 days), else None."""
    target = parse(obs[i][0]) - dt.timedelta(days=365)
    best = None
    for d, v in obs[: i + 1]:
        gap = abs((parse(d) - target).days)
        if gap <= 45 and (best is None or gap < best[0]):
            best = (gap, v)
    return best[1] if best else None


def delta_kind(unit: str) -> str:
    return {"pct": "pp", "days": "abs", "months": "abs"}.get(unit, "pct")


def change(cur, prev, kind):
    if prev is None:
        return None
    if kind == "pct":
        return None if prev == 0 else (cur / prev - 1) * 100
    return cur - prev


def yoy_series(obs):
    out = []
    # index by date for O(n) lookup of the year-ago point
    by_date = {parse(d): v for d, v in obs}
    dates = sorted(by_date)
    j = 0
    for d in dates:
        target = d - dt.timedelta(days=365)
        while j + 1 < len(dates) and dates[j + 1] <= target + dt.timedelta(days=45):
            j += 1
        prev_d = dates[j]
        if abs((prev_d - target).days) <= 45 and by_date[prev_d]:
            out.append((d.isoformat(), (by_date[d] / by_date[prev_d] - 1) * 100))
    return out


def monthly(obs):
    """Average sub-monthly observations to one value per month (dated the 1st)."""
    buckets: dict[str, list[float]] = {}
    for d, v in obs:
        buckets.setdefault(d[:7] + "-01", []).append(v)
    return [(k, sum(v) / len(v)) for k, v in sorted(buckets.items())]


def summarize(obs, ind):
    freq = infer_freq(obs)
    kind = delta_kind(ind["unit"])
    i = len(obs) - 1
    date, val = obs[i]
    prev_val = value_year_ago(obs, i)

    metric = yoy_series(obs) if ind["signal_on"] == "yoy" else obs
    latest_date = parse(date)
    window = [v for d, v in metric if (latest_date - parse(d)).days <= 3653]
    pctile = None
    if len(window) >= 8 and metric and metric[-1][0] == date:
        cur = metric[-1][1]
        pctile = round(100 * sum(1 for v in window if v <= cur) / len(window))

    band = None if pctile is None else "high" if pctile >= 80 else "low" if pctile <= 20 else "typical"
    hi = ind["higher_is"]
    if band is None or band == "typical" or hi == "neutral":
        tone = "neutral"
    elif (band == "high") == (hi == "pressure"):
        tone = "pressure"
    else:
        tone = "slack"

    spark_src = monthly(obs) if freq == "weekly" else obs
    spark = [[d, round(v, 4)] for d, v in spark_src if (latest_date - parse(d)).days <= 5 * 366]
    return {
        "date": date,
        "value": val,
        "freq": freq,
        "yoy": change(val, prev_val, kind),
        "yoy_kind": kind,
        "signal_metric": ind["signal_on"],
        "percentile_10y": pctile,
        "band": band,
        "tone": tone,
        "spark": spark,
    }


def payment(value, rate_pct, down=0.2, years=30):
    m = rate_pct / 1200
    n = years * 12
    p = value * (1 - down)
    return p * m / (1 - (1 + m) ** -n)


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(ROOT / "web" / "public" / "data"))
    ap.add_argument("--max-age-hours", type=float, default=float(os.environ.get("MAX_AGE_HOURS", 12)))
    args = ap.parse_args()
    out = Path(args.out)
    (out / "series").mkdir(parents=True, exist_ok=True)
    (out / "csv").mkdir(parents=True, exist_ok=True)

    store: dict[tuple[str, str], dict] = {}
    failures = []
    # Warm the Zillow files once (sequentially: they are big), then fetch FRED in parallel.
    for ind in INDICATORS:
        for spec in ind["series"].values():
            if spec[0] == "zillow":
                http_get(ZILLOW_FILES[spec[1]], args.max_age_hours)

    def load(ind, geo, spec):
        src = spec[0]
        try:
            if src == "fred":
                _, sid, scope = spec
                obs = fetch_fred(sid, args.max_age_hours)
                meta = {"source": "FRED", "source_id": sid, "scope": scope,
                        "source_url": f"https://fred.stlouisfed.org/series/{sid}"}
            else:
                _, dataset, region, scope = spec
                obs = fetch_zillow(dataset, region, args.max_age_hours)
                meta = {"source": "Zillow Research", "source_id": f"{dataset}:{region}", "scope": scope,
                        "source_url": "https://www.zillow.com/research/data/"}
            store[(ind["id"], geo)] = {"obs": obs, **meta}
            print(f"  ok  {ind['id']:<18} {geo:<4} {len(obs):>5} obs  -> {obs[-1][0]}", flush=True)
        except Exception as e:
            failures.append(f"{ind['id']}/{geo}: {e}")
            print(f"  ERR {ind['id']:<18} {geo:<4} {e}", file=sys.stderr, flush=True)

    # Zillow parsing is CPU-bound and shares an in-memory index, so do it before the pool.
    jobs = [(ind, geo, spec) for ind in INDICATORS for geo, spec in ind["series"].items()]
    for job in [j for j in jobs if j[2][0] == "zillow"]:
        load(*job)
    with ThreadPoolExecutor(max_workers=int(os.environ.get("FETCH_WORKERS", 8))) as pool:
        list(pool.map(lambda j: load(*j), [j for j in jobs if j[2][0] != "zillow"]))

    # Trailing-12-month basis (permits): sum monthly counts; average SAAR (thousands) x 1000.
    for ind in INDICATORS:
        if not ind.get("ttm"):
            continue
        for geo in ind["series"]:
            s = store.get((ind["id"], geo))
            if not s:
                continue
            o = s["obs"]
            saar = s["source_id"] == "PERMIT"
            s["obs"] = [
                (o[i][0], round(sum(v for _, v in o[i - 11:i + 1]) / 12 * 1000 if saar else sum(v for _, v in o[i - 11:i + 1]), 1))
                for i in range(11, len(o))
                if (parse(o[i][0]) - parse(o[i - 11][0])).days < 340  # 12 consecutive months
            ]

    # Derived: monthly P&I on the typical home at the month's average 30-yr rate.
    if ("mortgage_rate", "us") in store:
        rates = dict(monthly(store[("mortgage_rate", "us")]["obs"]))
        for (iid, geo), s in list(store.items()):
            if iid != "home_value":
                continue
            obs = [(d, round(payment(v, rates[d]), 2)) for d, v in s["obs"] if d in rates]
            if obs:
                store[("mortgage_payment", geo)] = {
                    "obs": obs, "source": "Derived", "scope": s["scope"],
                    "source_id": f"home_value:{geo} × MORTGAGE30US",
                    "source_url": "https://fred.stlouisfed.org/series/MORTGAGE30US",
                }

    now = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    ind_by_id = {i["id"]: i for i in INDICATORS}
    vitals: dict[str, dict] = {g["id"]: {} for g in GEOS}
    catalog_series = []
    long_rows = []
    for (iid, geo), s in sorted(store.items()):
        ind = ind_by_id[iid]
        obs = s["obs"]
        summ = summarize(obs, ind)
        meta = {k: s[k] for k in ("source", "source_id", "source_url", "scope")}
        vitals[geo][iid] = {**summ, **meta}
        entry = {"indicator": iid, "geo": geo, **meta, "freq": summ["freq"],
                 "start": obs[0][0], "end": obs[-1][0], "n": len(obs),
                 "json": f"series/{iid}/{geo}.json", "csv": f"csv/{iid}__{geo}.csv"}
        catalog_series.append(entry)
        (out / "series" / iid).mkdir(exist_ok=True)
        (out / "series" / iid / f"{geo}.json").write_text(json.dumps(
            {**entry, "unit": ind["unit"], "observations": [[d, v] for d, v in obs]}, separators=(",", ":")))
        with open(out / "csv" / f"{iid}__{geo}.csv", "w", newline="") as f:
            w = csv.writer(f)
            w.writerow(["date", "value"])
            w.writerows(obs)
        long_rows += [(iid, geo, s["source_id"], d, v) for d, v in obs]

    with open(out / "csv" / "all_series_long.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["indicator", "geo", "source_id", "date", "value"])
        w.writerows(long_rows)

    catalog = {
        "generated_at": now,
        "geos": GEOS,
        "sections": [{"id": a, "name": b} for a, b in SECTIONS],
        "indicators": [
            {k: ind[k] for k in ("id", "section", "name", "unit", "higher_is", "signal_on", "desc")}
            | {"delta_kind": delta_kind(ind["unit"]), "national_only": set(ind["series"]) == {"us"}}
            for ind in INDICATORS
        ],
        "series": catalog_series,
        "failures": failures,
    }
    (out / "catalog.json").write_text(json.dumps(catalog, indent=1))
    (out / "vitals.json").write_text(json.dumps({"generated_at": now, "vitals": vitals}, separators=(",", ":")))
    print(f"\nwrote {len(store)} series to {out}  ({len(failures)} failures)")
    return 1 if failures and not store else 0


if __name__ == "__main__":
    sys.exit(main())

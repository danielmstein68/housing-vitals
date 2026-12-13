import { useEffect, useState } from "react";

export type Geo = { id: string; name: string; level: string; parent: string | null };
export type Indicator = {
  id: string;
  section: string;
  name: string;
  unit: "usd" | "index" | "count" | "units" | "days" | "months" | "pct";
  higher_is: "pressure" | "relief" | "neutral";
  signal_on: "yoy" | "level";
  desc: string;
  delta_kind: "pct" | "pp" | "abs";
  national_only: boolean;
};
export type SeriesMeta = {
  indicator: string;
  geo: string;
  source: string;
  source_id: string;
  source_url: string;
  scope: string;
  freq: string;
  start: string;
  end: string;
  n: number;
  json: string;
  csv: string;
};
export type Catalog = {
  generated_at: string;
  geos: Geo[];
  sections: { id: string; name: string }[];
  indicators: Indicator[];
  series: SeriesMeta[];
  failures: string[];
};
export type Vital = {
  date: string;
  value: number;
  freq: string;
  yoy: number | null;
  yoy_kind: "pct" | "pp" | "abs";
  signal_metric: "yoy" | "level";
  percentile_10y: number | null;
  band: "high" | "low" | "typical" | null;
  tone: "pressure" | "slack" | "neutral";
  spark: [string, number][];
  source: string;
  source_id: string;
  source_url: string;
  scope: string;
};
export type Vitals = { generated_at: string; vitals: Record<string, Record<string, Vital>> };
export type SeriesFile = SeriesMeta & { unit: string; observations: [string, number][] };

export const DATA = "./data";

// Fixed entity → color. Color follows the geography everywhere, never its rank.
export const GEO_COLOR: Record<string, string> = {
  us: "var(--series-1)",
  ny: "var(--series-2)",
  nyc: "var(--series-3)",
  ca: "var(--series-4)",
  sf: "var(--series-5)",
  ky: "var(--series-6)",
  lex: "var(--series-7)",
};

const cache = new Map<string, Promise<unknown>>();
export function getJSON<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(`${DATA}/${path}`).then((r) => {
        if (!r.ok) throw new Error(`${path}: ${r.status}`);
        return r.json();
      }),
    );
  }
  return cache.get(path) as Promise<T>;
}

export function useJSON<T>(path: string | null): { data: T | null; error: string | null } {
  const [state, set] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    if (!path) return;
    let live = true;
    getJSON<T>(path).then(
      (data) => live && set({ data, error: null }),
      (e) => live && set({ data: null, error: String(e) }),
    );
    return () => {
      live = false;
    };
  }, [path]);
  return state;
}

// ---------------------------------------------------------------- formatting
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function fmtValue(v: number, unit: string, series?: { source_id?: string; scope?: string }): string {
  switch (unit) {
    case "usd":
      return v >= 100_000 ? "$" + compact.format(v) : usd0.format(v);
    case "pct":
      return v.toFixed(v < 10 ? 2 : 1) + "%";
    case "days":
      return Math.round(v) + " days";
    case "months":
      return v.toFixed(1) + " mo";
    case "index":
      return v.toFixed(1);
    case "units":
      // SAAR series are reported in thousands of units
      if (series?.scope?.includes("thousands")) return compact.format(v * 1000) + " SAAR";
      return compact.format(v) + "/yr";
    default:
      return v >= 10_000 ? compact.format(v) : Math.round(v).toLocaleString();
  }
}

export function fmtAxis(v: number, unit: string): string {
  // Full figures under 10,000, compact above: one style per tick.
  const n = Math.abs(v) >= 10_000 ? compact.format(v) : v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (unit === "usd") return "$" + n;
  if (unit === "pct") return n + "%";
  return n;
}

/** Calendar-aligned x ticks (UTC): yearly, every N years, or quarterly for short spans. */
export function timeTicks(t0: number, t1: number): { ticks: number[]; fmt: (t: number) => string } {
  const years = (t1 - t0) / (365.25 * 86_400_000);
  const y0 = new Date(t0).getUTCFullYear();
  const y1 = new Date(t1).getUTCFullYear();
  const ticks: number[] = [];
  if (years <= 3) {
    for (let y = y0; y <= y1; y++) for (const m of [0, 3, 6, 9]) {
      const t = Date.UTC(y, m, 1);
      if (t >= t0 && t <= t1) ticks.push(t);
    }
    return { ticks, fmt: (t) => new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) };
  }
  const step = [1, 2, 5, 10, 20].find((s) => years / s <= 12) ?? 25;
  for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) {
    const t = Date.UTC(y, 0, 1);
    if (t >= t0 && t <= t1) ticks.push(t);
  }
  return { ticks, fmt: (t) => String(new Date(t).getUTCFullYear()) };
}

export function fmtDelta(d: number | null, kind: string): string {
  if (d === null || !isFinite(d)) return "–";
  const s = d > 0 ? "+" : d < 0 ? "−" : "±";
  const a = Math.abs(d);
  if (kind === "pct") return `${s}${a.toFixed(1)}%`;
  if (kind === "pp") return `${s}${a.toFixed(2)} pp`;
  return `${s}${a.toFixed(a < 10 ? 1 : 0)}`;
}

export function fmtDate(d: string, freq: string): string {
  const [y, m] = d.split("-").map(Number);
  const mon = new Date(y, m - 1, 1).toLocaleString("en-US", { month: "short" });
  if (freq === "annual") return String(y);
  if (freq === "quarterly") return `Q${Math.floor((m - 1) / 3) + 1} ${y}`;
  if (freq === "weekly") return new Date(d + "T00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return `${mon} ${y}`;
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Direction-aware color for a change: is "up" good for this indicator? */
export function deltaTone(d: number | null, higher_is: string): "good" | "bad" | "flat" {
  if (d === null || Math.abs(d) < 1e-9 || higher_is === "neutral") return "flat";
  const goodWhenUp = higher_is === "relief";
  return d > 0 === goodWhenUp ? "good" : "bad";
}

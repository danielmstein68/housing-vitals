import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { StatusChip } from "../components/Vital";
import {
  DATA, GEO_COLOR, fmtAxis, timeTicks, fmtDate, fmtDelta, fmtValue, getJSON, ordinal,
  type Catalog, type SeriesFile, type Vitals, useJSON,
} from "../data";

type Mode = "level" | "yoy" | "index";
const RANGES: [string, number | null][] = [["2Y", 2], ["5Y", 5], ["10Y", 10], ["20Y", 20], ["Max", null]];
const DAY = 86_400_000;

function yoyTransform(obs: [string, number][], kind: string): [string, number][] {
  const t = obs.map(([d]) => Date.parse(d));
  const out: [string, number][] = [];
  let j = 0;
  for (let i = 0; i < obs.length; i++) {
    const target = t[i] - 365 * DAY;
    while (j + 1 < i && t[j + 1] <= target + 45 * DAY) j++;
    if (Math.abs(t[j] - target) <= 45 * DAY && j < i) {
      const prev = obs[j][1];
      const cur = obs[i][1];
      out.push([obs[i][0], kind === "pct" ? (cur / prev - 1) * 100 : cur - prev]);
    }
  }
  return out;
}

export default function IndicatorPage({ catalog }: { catalog: Catalog }) {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const ind = catalog.indicators.find((i) => i.id === id);
  const metas = useMemo(
    () => catalog.geos.map((g) => catalog.series.find((s) => s.indicator === id && s.geo === g.id)).filter((s) => !!s),
    [catalog, id],
  );
  const mixedUnits = new Set(metas.map((m) => m.scope.includes("thousands"))).size > 1;
  // Indices only compare as growth; counts are dominated by the US level, so index them.
  const defaultMode: Mode =
    ind?.unit === "index" || mixedUnits ? "yoy" : (ind?.unit === "count" || ind?.unit === "units") && metas.length > 1 ? "index" : "level";
  const mode = (params.get("mode") as Mode) ?? defaultMode;
  const range = params.get("range") ?? "10Y";
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [series, setSeries] = useState<Record<string, SeriesFile>>({});
  const [showTable, setShowTable] = useState(false);
  const { data: vitals } = useJSON<Vitals>("vitals.json");

  useEffect(() => {
    setSeries({});
    setHidden(new Set());
    let live = true;
    Promise.all(metas.map((m) => getJSON<SeriesFile>(m.json))).then((files) => {
      if (live) setSeries(Object.fromEntries(files.map((f) => [f.geo, f])));
    });
    return () => {
      live = false;
    };
  }, [metas]);

  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    p.set(k, v);
    setParams(p, { replace: true });
  };

  const { rows, keys, years } = useMemo(() => {
    if (!ind) return { rows: [], keys: [] as string[], years: null as number | null };
    const yrs = RANGES.find((r) => r[0] === range)?.[1] ?? null;
    const latest = Math.max(...Object.values(series).map((s) => Date.parse(s.end)), 0);
    const from = yrs ? latest - yrs * 365.25 * DAY : -Infinity;
    const byT = new Map<number, Record<string, number>>();
    const keys: string[] = [];
    for (const g of catalog.geos) {
      const s = series[g.id];
      if (!s || hidden.has(g.id)) continue;
      keys.push(g.id);
      let obs = mode === "yoy" ? yoyTransform(s.observations, ind.delta_kind) : s.observations;
      obs = obs.filter(([d]) => Date.parse(d) >= from);
      if (mode === "index" && obs.length) {
        const base = obs[0][1];
        obs = obs.map(([d, v]) => [d, (v / base) * 100]);
      }
      for (const [d, v] of obs) {
        const t = Date.parse(d);
        if (!byT.has(t)) byT.set(t, { t });
        byT.get(t)![g.id] = v;
      }
    }
    return { rows: [...byT.values()].sort((a, b) => a.t - b.t), keys, years: yrs };
  }, [series, hidden, mode, range, ind, catalog.geos]);

  if (!ind) return <p>Unknown indicator. <Link to="/">Back</Link></p>;

  const unitFor = mode === "level" ? ind.unit : mode === "index" ? "index" : ind.delta_kind === "pct" ? "pct" : ind.unit;
  const yfmt = (v: number) =>
    mode === "yoy" ? (ind.delta_kind === "pct" ? `${v}%` : ind.delta_kind === "pp" ? `${v} pp` : String(v)) : fmtAxis(v, unitFor);
  const tipfmt = (v: number) => (mode === "yoy" ? fmtDelta(v, ind.delta_kind) : mode === "index" ? v.toFixed(1) : fmtValue(v, ind.unit, metas[0]));
  const geoName = (g: string) => catalog.geos.find((x) => x.id === g)?.name ?? g;
  const xt = rows.length ? timeTicks(rows[0].t, rows[rows.length - 1].t) : { ticks: [], fmt: String };

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="small muted">
            <Link to="/">Vitals</Link> / {catalog.sections.find((s) => s.id === ind.section)?.name}
          </div>
          <h1 style={{ marginTop: 4 }}>{ind.name}</h1>
          <p className="muted">{ind.desc}</p>
        </div>
      </div>

      <div className="controls">
        <div className="seg" role="group" aria-label="Transform">
          <button aria-pressed={mode === "level"} disabled={mixedUnits} title={mixedUnits ? "Units differ across geographies (annualized vs monthly)" : ""}
            onClick={() => set("mode", "level")} style={mixedUnits ? { opacity: 0.4, cursor: "not-allowed" } : {}}>Level</button>
          <button aria-pressed={mode === "yoy"} onClick={() => set("mode", "yoy")}>Y/Y change</button>
          <button aria-pressed={mode === "index"} onClick={() => set("mode", "index")}>Indexed (start = 100)</button>
        </div>
        <div className="seg" role="group" aria-label="Range">
          {RANGES.map(([r]) => (
            <button key={r} aria-pressed={range === r} onClick={() => set("range", r)}>{r}</button>
          ))}
        </div>
      </div>
      <div className="controls" style={{ marginTop: -4 }}>
        {metas.map((m) => (
          <button key={m.geo} className="chip" aria-pressed={!hidden.has(m.geo)}
            onClick={() => setHidden((h) => { const n = new Set(h); n.has(m.geo) ? n.delete(m.geo) : n.add(m.geo); return n; })}>
            <span className="swatch" style={{ background: GEO_COLOR[m.geo] }} />
            {geoName(m.geo)}
          </button>
        ))}
        {ind.national_only && <span className="small muted">National series only.</span>}
      </div>

      <div className="panel">
        <div className="small muted">
          {mode === "level" ? "Level" : mode === "yoy" ? (ind.delta_kind === "pct" ? "Percent change from a year earlier" : "Change from a year earlier") : `Indexed to 100 at the start of the ${years ? range : "full"} window`}
        </div>
        <div className="chart-wrap">
          {Object.keys(series).length === 0 ? (
            <p className="muted">Loading series…</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 10, right: 24, bottom: 4, left: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} stroke="var(--axis)" tickLine={false}
                  ticks={xt.ticks} tickFormatter={xt.fmt} interval="preserveStartEnd" />
                <YAxis tickFormatter={yfmt} stroke="var(--axis)" axisLine={false} tickLine={false} width={64} domain={["auto", "auto"]} />
                {mode === "yoy" && <ReferenceLine y={0} stroke="var(--text-secondary)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: "No change", position: "insideTopRight", fill: "var(--text-secondary)", fontSize: 11 }} />}
                {mode === "index" && <ReferenceLine y={100} stroke="var(--text-secondary)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: "Start = 100", position: "insideTopRight", fill: "var(--text-secondary)", fontSize: 11 }} />}
                <Tooltip
                  cursor={{ stroke: "var(--axis)", strokeWidth: 1 }}
                  content={({ active, label, payload }) =>
                    active && payload?.length ? (
                      <div className="tooltip">
                        <div style={{ fontWeight: 600, marginBottom: 4 }}>
                          {new Date(label as number).toLocaleDateString("en-US", { month: "short", day: metas[0]?.freq === "weekly" ? "numeric" : undefined, year: "numeric", timeZone: "UTC" })}
                        </div>
                        {[...payload].sort((a, b) => (b.value as number) - (a.value as number)).map((p) => (
                          <div className="row" key={String(p.dataKey)}>
                            <span><span className="keyline" style={{ background: GEO_COLOR[String(p.dataKey)] }} />{geoName(String(p.dataKey))}</span>
                            <span className="num">{tipfmt(p.value as number)}</span>
                          </div>
                        ))}
                      </div>
                    ) : null
                  }
                />
                {keys.map((k) => (
                  <Line key={k} dataKey={k} stroke={GEO_COLOR[k]} strokeWidth={2} dot={false} connectNulls isAnimationActive={false}
                    activeDot={{ r: 4, stroke: "var(--surface-1)", strokeWidth: 2 }} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <h2 style={{ margin: "24px 0 10px" }}>Latest readings</h2>
      <div className="panel scroll" style={{ padding: 0 }}>
        <table className="data">
          <thead>
            <tr>
              <th>Geography</th><th>Scope</th><th>As of</th><th className="r">Value</th><th className="r">Y/Y</th>
              <th className="r">10-yr pctile</th><th>Signal</th><th>Source</th><th>Download</th>
            </tr>
          </thead>
          <tbody>
            {metas.map((m) => {
              const v = vitals?.vitals[m.geo]?.[ind.id];
              return (
                <tr key={m.geo} style={params.get("focus") === m.geo ? { background: "var(--wash)" } : undefined}>
                  <td><span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}><span className="swatch" style={{ background: GEO_COLOR[m.geo] }} />{geoName(m.geo)}</span></td>
                  <td className="muted">{m.scope}</td>
                  <td>{v ? fmtDate(v.date, v.freq) : "–"}</td>
                  <td className="r">{v ? fmtValue(v.value, ind.unit, v) : "–"}</td>
                  <td className="r">{v ? fmtDelta(v.yoy, v.yoy_kind) : "–"}</td>
                  <td className="r">{v?.percentile_10y != null ? ordinal(v.percentile_10y) : "–"}</td>
                  <td>{v && <StatusChip v={v} ind={ind} />}</td>
                  <td><a href={m.source_url} target="_blank" rel="noreferrer">{m.source === "FRED" ? m.source_id : m.source}</a></td>
                  <td><a href={`${DATA}/${m.csv}`} download>CSV</a> · <a href={`${DATA}/${m.json}`}>JSON</a></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ margin: "16px 0" }}>
        <button className="btn" onClick={() => setShowTable((s) => !s)}>{showTable ? "Hide" : "Show"} chart data table</button>
      </div>
      {showTable && (
        <div className="panel scroll" style={{ padding: 0, maxHeight: 480 }}>
          <table className="data">
            <thead>
              <tr><th>Date</th>{keys.map((k) => <th key={k} className="r">{geoName(k)}</th>)}</tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.t}>
                  <td className="num">{new Date(r.t).toISOString().slice(0, 10)}</td>
                  {keys.map((k) => <td key={k} className="r">{r[k] === undefined ? "" : tipfmt(r[k])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

import { Link } from "react-router-dom";
import { deltaTone, fmtDate, fmtDelta, fmtValue, ordinal, type Indicator, type Vital } from "../data";

export function Sparkline({ points, width = 120, height = 36 }: { points: [string, number][]; width?: number; height?: number }) {
  if (points.length < 2) return <svg width={width} height={height} />;
  const vs = points.map((p) => p[1]);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const pad = 5;
  const x = (i: number) => pad + (i / (points.length - 1)) * (width - 2 * pad);
  const y = (v: number) => (hi === lo ? height / 2 : pad + (1 - (v - lo) / (hi - lo)) * (height - 2 * pad));
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join("");
  const last = points.length - 1;
  return (
    <svg width={width} height={height} role="img" aria-label="5-year trend" style={{ overflow: "visible" }}>
      <path d={d} fill="none" stroke="var(--spark)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(points[last][1])} r={4} fill="var(--accent)" stroke="var(--surface-1)" strokeWidth={2} />
    </svg>
  );
}

const TONE_LABEL = { pressure: "Pressure", slack: "Easing", neutral: "Typical" } as const;
const TONE_ICON = { pressure: "▲", slack: "▼", neutral: "●" } as const;

export function StatusChip({ v, ind }: { v: Vital; ind: Indicator }) {
  if (v.percentile_10y === null) return <span className="status neutral muted">Short history</span>;
  const label = ind.higher_is === "neutral" ? (v.band === "high" ? "High" : v.band === "low" ? "Low" : "Typical") : TONE_LABEL[v.tone];
  return (
    <span className={`status ${v.tone}`} title={statusTitle(v, ind)}>
      <span className="dot" aria-hidden />
      <span aria-hidden style={{ fontSize: 9 }}>{v.tone === "neutral" ? "" : TONE_ICON[v.tone]}</span>
      {label}
    </span>
  );
}

function statusTitle(v: Vital, ind: Indicator) {
  const what = v.signal_metric === "yoy" ? "year-over-year growth" : "level";
  return `Current ${what} is at the ${ordinal(v.percentile_10y ?? 0)} percentile of the past 10 years. ` +
    (ind.higher_is === "pressure" ? "Higher readings mean more pressure on buyers/renters." :
     ind.higher_is === "relief" ? "Higher readings mean more slack in the market." : "");
}

export function Meter({ pct }: { pct: number | null }) {
  if (pct === null) return <div className="meter" />;
  return (
    <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="10-year percentile">
      <div className="band" />
      <div className="mark" style={{ left: `${pct}%` }} />
    </div>
  );
}

export function VitalTile({ v, ind, geo, national }: { v: Vital; ind: Indicator; geo: string; national?: boolean }) {
  const tone = deltaTone(v.yoy, ind.higher_is);
  return (
    <Link to={`/indicator/${ind.id}?focus=${geo}`} className="tile">
      <div className="label">
        {ind.name}
        {national && <span className="badge-nat">US</span>}
      </div>
      <div className="scope">{v.scope}</div>
      <div className="valrow">
        <span className="value">{fmtValue(v.value, ind.unit, v)}</span>
        <span className={`delta ${tone}`}>
          {fmtDelta(v.yoy, v.yoy_kind)} <span className="muted">y/y</span>
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Meter pct={v.percentile_10y} />
          <div className="small muted">
            {v.percentile_10y === null ? "—" : `${ordinal(v.percentile_10y)} pctile`} · 10-yr {v.signal_metric === "yoy" ? "y/y" : "level"}
          </div>
        </div>
        <Sparkline points={v.spark} />
      </div>
      <div className="foot">
        <StatusChip v={v} ind={ind} />
        <span>
          {fmtDate(v.date, v.freq)} · {v.source === "FRED" ? v.source_id : v.source}
        </span>
      </div>
    </Link>
  );
}

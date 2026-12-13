import { Link, useSearchParams } from "react-router-dom";
import { VitalTile } from "../components/Vital";
import { GEO_COLOR, fmtDate, fmtDelta, fmtValue, ordinal, useJSON, type Catalog, type Vitals } from "../data";

export default function Dashboard({ catalog }: { catalog: Catalog }) {
  const [params, setParams] = useSearchParams();
  const geo = params.get("geo") ?? "us";
  const view = params.get("view") ?? "tiles";
  const { data: vitals, error } = useJSON<Vitals>("vitals.json");
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    p.set(k, v);
    setParams(p, { replace: true });
  };
  const geoName = catalog.geos.find((g) => g.id === geo)?.name ?? geo;

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Housing vital signs{view === "tiles" ? ` · ${geoName}` : ""}</h1>
          <p className="muted">
            The latest reading of each indicator, its change from a year ago, and where it sits within its own 10-year range.
            “Pressure” means the reading is in the top or bottom fifth of that range in the direction that makes housing harder to afford.
            <Link to="/methodology"> How signals work →</Link>
          </p>
        </div>
        <div className="seg" role="group" aria-label="View">
          <button aria-pressed={view === "tiles"} onClick={() => set("view", "tiles")}>Vitals</button>
          <button aria-pressed={view === "matrix"} onClick={() => set("view", "matrix")}>Matrix</button>
        </div>
      </div>

      {view === "tiles" && (
        <div className="controls">
          <div className="seg" role="group" aria-label="Geography">
            {catalog.geos.map((g) => (
              <button key={g.id} aria-pressed={g.id === geo} onClick={() => set("geo", g.id)}
                style={{ paddingLeft: g.level === "city" ? 10 : 12 }}>
                {g.level === "city" ? "↳ " : ""}{g.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <p className="error">Could not load data: {error}</p>}
      {!vitals && !error && <p className="muted">Loading…</p>}
      {vitals && view === "tiles" && <Tiles catalog={catalog} vitals={vitals} geo={geo} />}
      {vitals && view === "matrix" && <Matrix catalog={catalog} vitals={vitals} />}
    </>
  );
}

function Tiles({ catalog, vitals, geo }: { catalog: Catalog; vitals: Vitals; geo: string }) {
  const mine = vitals.vitals[geo] ?? {};
  return (
    <>
      {catalog.sections.map((sec) => {
        const items = catalog.indicators
          .filter((i) => i.section === sec.id)
          .map((ind) => {
            const local = mine[ind.id];
            if (local) return { ind, v: local, national: false };
            if (ind.national_only && vitals.vitals.us?.[ind.id]) return { ind, v: vitals.vitals.us[ind.id], national: geo !== "us" };
            return null;
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        if (!items.length) return null;
        return (
          <section className="section" key={sec.id}>
            <h2>{sec.name}</h2>
            <div className="grid">
              {items.map(({ ind, v, national }) => (
                <VitalTile key={ind.id} ind={ind} v={v} geo={national ? "us" : geo} national={national} />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function Matrix({ catalog, vitals }: { catalog: Catalog; vitals: Vitals }) {
  return (
    <div className="panel scroll" style={{ marginTop: 16, padding: 0 }}>
      <table className="data matrix">
        <thead>
          <tr>
            <th>Indicator</th>
            {catalog.geos.map((g) => (
              <th key={g.id} className="r">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span className="swatch" style={{ background: GEO_COLOR[g.id] }} />
                  {g.name}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {catalog.sections.map((sec) => [
            <tr key={sec.id}>
              <td colSpan={catalog.geos.length + 1} className="small muted" style={{ textTransform: "uppercase", letterSpacing: "0.06em", paddingTop: 14 }}>
                {sec.name}
              </td>
            </tr>,
            ...catalog.indicators
              .filter((i) => i.section === sec.id)
              .map((ind) => (
                <tr key={ind.id}>
                  <td><Link to={`/indicator/${ind.id}`}>{ind.name}</Link></td>
                  {catalog.geos.map((g) => {
                    const v = vitals.vitals[g.id]?.[ind.id];
                    if (!v) return <td key={g.id} className="cell muted">·</td>;
                    const title = `${v.scope} · ${fmtDate(v.date, v.freq)}` +
                      (v.percentile_10y !== null ? ` · ${ordinal(v.percentile_10y)} pctile of 10-yr ${v.signal_metric === "yoy" ? "y/y" : "level"}` : "");
                    return (
                      <td key={g.id} className="cell" title={title}>
                        {v.tone !== "neutral" && (
                          <span className={`sig ${v.tone}`} aria-label={v.tone === "pressure" ? "Pressure" : "Easing"}>{v.tone === "pressure" ? "▲" : "▼"}</span>
                        )}
                        {fmtValue(v.value, ind.unit, v)}
                        <span className="sub">{fmtDelta(v.yoy, v.yoy_kind)} y/y</span>
                      </td>
                    );
                  })}
                </tr>
              )),
          ])}
        </tbody>
      </table>
      <p className="small muted" style={{ padding: "8px 12px" }}>
        <span className="sig pressure">▲</span>pressure &nbsp; <span className="sig slack">▼</span>easing, relative to each series’ own 10-year history. Hover a cell for scope and date.
      </p>
    </div>
  );
}

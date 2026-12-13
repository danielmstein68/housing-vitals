import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DATA, type Catalog } from "../data";

export default function DataPage({ catalog }: { catalog: Catalog }) {
  const [q, setQ] = useState("");
  const ind = Object.fromEntries(catalog.indicators.map((i) => [i.id, i]));
  const geo = Object.fromEntries(catalog.geos.map((g) => [g.id, g]));
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return catalog.series.filter((r) =>
      !s || [ind[r.indicator]?.name, geo[r.geo]?.name, r.scope, r.source_id, r.source].join(" ").toLowerCase().includes(s),
    );
  }, [q, catalog, ind, geo]);

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Data & API</h1>
          <p className="muted">
            Every series behind the portal, with its source, coverage and downloads. Data refreshed{" "}
            {new Date(catalog.generated_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.
          </p>
        </div>
        <a className="btn" href={`${DATA}/csv/all_series_long.csv`} download>Download everything (long CSV)</a>
      </div>

      <div className="two-col" style={{ marginTop: 20 }}>
        <div>
          <input
            placeholder="Filter by indicator, geography, scope or source ID…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="btn"
            style={{ width: "100%", padding: "8px 12px", marginBottom: 12, cursor: "text" }}
          />
          <div className="panel scroll" style={{ padding: 0 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Indicator</th><th>Geography</th><th>Scope</th><th>Source</th><th>Freq</th>
                  <th className="r">Start</th><th className="r">End</th><th className="r">Obs</th><th>Files</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.json}>
                    <td><Link to={`/indicator/${r.indicator}?focus=${r.geo}`}>{ind[r.indicator]?.name}</Link></td>
                    <td>{geo[r.geo]?.name}</td>
                    <td className="muted">{r.scope}</td>
                    <td><a href={r.source_url} target="_blank" rel="noreferrer">{r.source === "FRED" ? r.source_id : r.source}</a></td>
                    <td>{r.freq}</td>
                    <td className="r">{r.start.slice(0, 7)}</td>
                    <td className="r">{r.end.slice(0, 7)}</td>
                    <td className="r">{r.n.toLocaleString()}</td>
                    <td style={{ whiteSpace: "nowrap" }}><a href={`${DATA}/${r.csv}`} download>CSV</a> · <a href={`${DATA}/${r.json}`}>JSON</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {catalog.failures.length > 0 && (
            <p className="error small">Series that failed on the last refresh: {catalog.failures.join("; ")}</p>
          )}
        </div>

        <div className="panel prose" style={{ alignSelf: "start" }}>
          <h2>Static JSON API</h2>
          <p className="small">Everything is a plain file under <code>/data</code>, so it can be fetched from scripts, notebooks or spreadsheets.</p>
          <pre className="code">{`GET data/catalog.json
  geos, indicators, sections, series[]

GET data/vitals.json
  vitals[geo][indicator] → latest summary

GET data/series/{indicator}/{geo}.json
  { ...meta, unit, observations: [[date, value], …] }

GET data/csv/{indicator}__{geo}.csv
GET data/csv/all_series_long.csv`}</pre>
          <h3>Python</h3>
          <pre className="code">{`import pandas as pd
base = "<this site>/data"
df = pd.read_csv(f"{base}/csv/all_series_long.csv",
                 parse_dates=["date"])
rent = df[df.indicator == "rent"].pivot(
    index="date", columns="geo", values="value")`}</pre>
        </div>
      </div>
    </>
  );
}

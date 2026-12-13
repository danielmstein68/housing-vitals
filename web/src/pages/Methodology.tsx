import { Link } from "react-router-dom";
import type { Catalog } from "../data";

export default function Methodology({ catalog }: { catalog: Catalog }) {
  return (
    <div className="prose">
      <h1>Methodology</h1>

      <h2>What a “vital sign” is</h2>
      <p>
        Each tile shows one indicator for one geography: its latest value, its change from a year earlier, a five-year sparkline,
        and a <strong>signal</strong> that places the current reading within that series’ own last ten years.
      </p>
      <ul>
        <li>
          <strong>Signal metric.</strong> For prices, rents and listings (series that trend upward over time) the signal is measured on{" "}
          <em>year-over-year growth</em>, because their levels sit near all-time highs almost by construction. Rates, ratios, days on market,
          permits and vacancy are measured on their <em>level</em>.
        </li>
        <li>
          <strong>Percentile.</strong> The share of the past 10 years of observations (of that metric) at or below today’s reading.
          At least 8 observations are required; annual state series therefore show a percentile but with low resolution.
        </li>
        <li>
          <strong>Band.</strong> ≥ 80th percentile is <em>high</em>, ≤ 20th is <em>low</em>, otherwise <em>typical</em>.
        </li>
        <li>
          <strong>Direction.</strong> Every indicator is tagged as <em>pressure</em> (higher is harder for buyers or renters: prices, rents,
          rates, payments, delinquency, unemployment), <em>relief</em> (higher means more slack: listings, days on market, permits,
          starts, vacancy, months’ supply) or <em>neutral</em>. A high pressure reading or a low relief reading is flagged{" "}
          <span className="status pressure"><span className="dot" />▲ Pressure</span>; the opposite is flagged{" "}
          <span className="status slack"><span className="dot" />▼ Easing</span>.
        </li>
      </ul>
      <p className="muted">
        A signal describes where a series sits relative to its own recent history. It is not a forecast and does not compare places with each
        other: use the indicator pages and the Matrix view for that.
      </p>

      <h2>Year-over-year change</h2>
      <p>
        Computed against the observation closest to 365 days earlier (within ±45 days). Dollar, index and count series show percent change;
        rates show percentage-point (pp) change; days and months show absolute change.
      </p>

      <h2>Derived: monthly payment on the typical home</h2>
      <p>
        Principal and interest on the Zillow typical home value (ZHVI) for that month, assuming 20% down and a 30-year fixed loan at that
        month’s average Freddie Mac PMMS rate. Property taxes, insurance and HOA dues are excluded, so treat it as a lower bound that is
        comparable across places.
      </p>

      <h2>Geographic scope</h2>
      <p>
        Sources publish at different geographies, and each tile states its scope. Zillow values and rents are city-level for NYC, San Francisco
        and Lexington-Fayette. Realtor.com, permit and unemployment series are metro-level (CBSA). The NYC repeat-sales index is the
        Case-Shiller New York metro composite. Mortgage rates, starts, completions, new home sales, CPI rent and delinquency are national only,
        and appear on every geography marked <span className="badge-nat" style={{ marginLeft: 0 }}>US</span>.
      </p>

      <h2>Sources</h2>
      <ul>
        <li>FRED, Federal Reserve Bank of St. Louis: Census, BLS, FHFA, S&P CoreLogic Case-Shiller, Realtor.com, Freddie Mac and Federal Reserve series.</li>
        <li>Zillow Research: ZHVI (all homes, middle tier, smoothed, seasonally adjusted) and ZORI (all homes plus multifamily, smoothed).</li>
      </ul>
      <p>
        The full list of {catalog.series.length} series, with IDs and coverage, is on the <Link to="/data">Data & API</Link> page. Data refreshed{" "}
        {new Date(catalog.generated_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.
      </p>
    </div>
  );
}

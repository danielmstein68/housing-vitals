import { useEffect, useState } from "react";
import { HashRouter, NavLink, Link, Route, Routes } from "react-router-dom";
import { useJSON, type Catalog } from "./data";
import Dashboard from "./pages/Dashboard";
import IndicatorPage from "./pages/IndicatorPage";
import DataPage from "./pages/DataPage";
import Methodology from "./pages/Methodology";

function ThemeToggle() {
  const [theme, setTheme] = useState<string | null>(() => localStorage.getItem("theme"));
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
  }, [theme]);
  const next = theme === "dark" ? "light" : theme === "light" ? null : "dark";
  return (
    <button className="btn" onClick={() => { setTheme(next); next ? localStorage.setItem("theme", next) : localStorage.removeItem("theme"); }}>
      Theme: {theme ?? "auto"}
    </button>
  );
}

export default function App() {
  const { data: catalog, error } = useJSON<Catalog>("catalog.json");
  return (
    <HashRouter>
      <header className="topbar">
        <Link to="/" className="brand">
          <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden><path d="M2 8 8 2l6 6v6H2z" fill="var(--accent)" /></svg>
          Housing Vitals
        </Link>
        <nav className="nav">
          <NavLink to="/" end>Vitals</NavLink>
          <NavLink to="/indicator/home_value">Compare</NavLink>
          <NavLink to="/data">Data & API</NavLink>
          <NavLink to="/methodology">Methodology</NavLink>
        </nav>
        <span className="spacer" />
        {catalog && (
          <span className="small muted">
            Updated {new Date(catalog.generated_at).toLocaleDateString("en-US", { dateStyle: "medium" })}
          </span>
        )}
        <ThemeToggle />
      </header>
      <main className="main">
        {error && <p className="error">Could not load catalog.json. Run <code>python3 pipeline/build.py</code> first. ({error})</p>}
        {catalog && (
          <Routes>
            <Route path="/" element={<Dashboard catalog={catalog} />} />
            <Route path="/indicator/:id" element={<IndicatorPage catalog={catalog} />} />
            <Route path="/data" element={<DataPage catalog={catalog} />} />
            <Route path="/methodology" element={<Methodology catalog={catalog} />} />
          </Routes>
        )}
      </main>
      <footer className="footer">
        Sources: FRED (Federal Reserve Bank of St. Louis), Zillow Research, Realtor.com, U.S. Census Bureau, BLS, FHFA, S&P CoreLogic Case-Shiller, Freddie Mac.
        Check each source’s terms before redistributing.
      </footer>
    </HashRouter>
  );
}

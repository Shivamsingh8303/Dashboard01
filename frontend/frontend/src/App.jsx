import { useEffect, useRef, useState } from "react";
import api, { useMedia } from "./api.js";
import Dashboard from "./pages/Dashboard.jsx";
import WaterTable from "./pages/WaterTable.jsx";
import StageReports from "./pages/StageReports.jsx";

const MENU = [["dash", "Dashboard"], ["water", "Water Consumption"], ["stages", "Stage Reports"]];

export default function App() {
  const [page, setPage] = useState("dash");
  const [search, setSearch] = useState("");
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const mobile = useMedia();
  const ref = useRef();
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : ""; }, [dark]);
  useEffect(() => { const f = (e) => { if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); ref.current?.focus(); } }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);
  const sync = async () => { await api.post("/sync").catch(() => {}); setTick((t) => t + 1); };

  return (
    <div className="shell">
      <aside className={`side ${mobile ? "mob" : ""} ${open ? "open" : ""}`}>
        <div className="logo">Bhaskar<small>SILK MILLS PVT.LTD</small></div>
        <div className="sec">ANALYTICS</div>
        {MENU.map(([k, l]) => <button key={k} className={page === k ? "nav on" : "nav"} onClick={() => { setPage(k); setOpen(false); }}>{l}</button>)}
        <div className="live">● Live · Database, auto-refresh every 5 min.</div>
        <div className="foot">© 2026 Bhaskar Silk Mills Pvt. Ltd. All Rights Reserved.<br /><b>Made by Shivam Sengar</b></div>
      </aside>
      <main>
        <header className="top">
          {mobile && <button className="ic" onClick={() => setOpen(!open)}>☰</button>}
          <input ref={ref} className="search" placeholder="Search machines, status... (press /)" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button className="ic" title="Sync now" onClick={sync}>⟳</button>
          <button className="ic" onClick={() => setDark(!dark)}>{dark ? "☀" : "☾"}</button>
          <div className="avatar">A</div>
        </header>
        <div className="page" key={tick}>
          {page === "dash" && <Dashboard />}
          {page === "water" && <WaterTable search={search} mobile={mobile} />}
          {page === "stages" && <StageReports />}
        </div>
      </main>
    </div>
  );
}

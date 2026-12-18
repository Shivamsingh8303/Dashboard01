import { useEffect, useState } from "react";
import api, { useMedia } from "./api.js";
import Dashboard from "./pages/Dashboard.jsx";
import StageReports from "./pages/StageReports.jsx";

const MENU = [["dash", "Dashboard"], ["stages", "Stage Reports"]];

export default function App() {
  const [page, setPage] = useState("dash");
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  const mobile = useMedia();
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : ""; }, [dark]);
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
          <button className="ic" title="Sync now" onClick={sync}>⟳</button>
          <button className="ic" onClick={() => setDark(!dark)}>{dark ? "☀" : "☾"}</button>
          <div className="avatar">A</div>
        </header>
        <div className="page" key={tick}>
          {page === "dash" && <Dashboard />}
          {page === "stages" && <StageReports />}
        </div>
      </main>
    </div>
  );
}

import { useState } from "react";
import { useGet } from "../api.js";
import { Shade, State } from "./Dashboard.jsx";

export default function StageReports() {
  const cols = useGet("/columns");
  const [n, setN] = useState(1);
  const r = useGet(`/reports/stage/${n}`);
  const stages = (cols.data?.groups || []).filter((g) => g.stage > 0);
  const t = r.data?.totals;
  return (<>
    <h1>Stage Reports</h1><p className="sub">Stage wise performance from FMS data</p>
    <div className="tabs">{stages.map((g) => <button key={g.stage} className={n === g.stage ? "tab on" : "tab"} onClick={() => setN(g.stage)}>{g.name}</button>)}</div>
    {!r.data ? <State s={r} /> : (<>
      <div className="kpis">{[["Total planned", t.planned], ["Completed", t.completed], ["Pending", t.pending], ["Avg delay (h)", t.avgDelay], ["On-time %", t.onTime + "%"], ["Late %", t.late + "%"]].map(([l, v]) => <div className="card kpi" key={l}><span>{l}</span><b>{v}</b></div>)}</div>
      <div className="two">
        <section className="card"><h3>Status breakdown</h3>{r.data.statuses.map((s) => <div className="bar" key={s.name}><span>{s.name}</span><i style={{ width: (s.count / t.planned) * 100 + "%" }} /><em>{s.count}</em></div>)}</section>
        <section className="card"><h3>Top remarks</h3>{r.data.remarks.length ? r.data.remarks.map((m) => <div className="bar" key={m.text}><span>{m.text}</span><em>{m.count}</em></div>) : <p className="sub">No remarks in this stage.</p>}</section>
      </div>
      <section className="card"><h3>Machine wise</h3><div className="wrap"><table><thead><tr><th>Machine</th><th>Records</th><th>Completed</th><th>Pending</th><th>Avg Delay (h)</th><th>On-Time %</th><th>Late %</th></tr></thead>
        <tbody>{r.data.machines.map((m) => <tr key={m.machine}><td>{m.machine}</td><td>{m.records}</td><td>{m.completed}</td><td>{m.pending}</td><td>{m.avgDelay}</td><Shade v={m.onTime + "%"} /><Shade v={m.late + "%"} good={false} /></tr>)}</tbody></table></div></section>
      <section className="card"><h3>Pending rows (first 50)</h3><div className="wrap"><table><thead><tr><th>Date</th><th>Machine</th><th>Planned</th></tr></thead>
        <tbody>{r.data.pendingRows.map((p) => <tr key={p._id}><td>{p.date}</td><td>{p.machine}</td><td>{p.planned}</td></tr>)}</tbody></table></div></section>
    </>)}
  </>);
}

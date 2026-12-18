import { useState } from "react";
import { useGet } from "../api.js";
import { State } from "./Dashboard.jsx";

const BANDS = ["#fde3cf", "#cfe0fb", "#e2d6f3", "#d3f0dc", "#fbe3c2"];
const badge = (v) => {
  const s = String(v || "").toLowerCase();
  const c = /solved|ok hai/.test(s) ? "gr" : /escalat/.test(s) ? "am" : /help/.test(s) ? "bl" : "";
  return v ? <span className={"badge " + c}>{v}</span> : "";
};
const cell = (c, v) => /status/i.test(c.label) ? badge(v) : /avg cons/i.test(c.label) && v ? <span className="avgc">{v}</span> : /delay/i.test(c.label) && v && parseInt(v) > 100 ? <span className="late">{v}</span> : v;

export default function WaterTable({ search, mobile }) {
  const [page, setPage] = useState(1);
  const [machine, setMachine] = useState("");
  const [status, setStatus] = useState("");
  const [sel, setSel] = useState(null);
  const [tab, setTab] = useState(0);
  const cols = useGet("/columns");
  const machines = useGet("/machines");
  const rows = useGet("/rows", { page, limit: 50, search, machine, status });
  const groups = cols.data?.groups || [];
  const flat = groups.flatMap((g) => g.columns);
  const total = rows.data?.total || 0;

  const filters = (
    <div className="filters">
      <select value={machine} onChange={(e) => { setMachine(e.target.value); setPage(1); }}><option value="">All machines</option>{(machines.data || []).map((m) => <option key={m}>{m}</option>)}</select>
      <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All status</option><option>Solved</option><option>Pending</option></select>
    </div>);
  const pager = (
    <div className="pager"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button><span>Page {page} of {Math.max(1, Math.ceil(total / 50))}</span><button disabled={page * 50 >= total} onClick={() => setPage(page + 1)}>Next</button></div>);

  if (!rows.data || !cols.data) return <State s={rows.error ? rows : cols} />;

  // MOBILE: cards -> entry form with stage steps
  if (mobile) {
    if (sel) {
      const g = groups[tab];
      return (<div className="entry">
        <button className="back" onClick={() => { setSel(null); setTab(0); }}>← Back</button>
        <h2>{sel.data["Machine No"]} · {sel.data["Date"]}</h2>
        <div className="tabs scroll">{groups.map((x, i) => <button key={i} className={tab === i ? "tab on" : "tab"} onClick={() => setTab(i)}>{x.stage === 0 ? "Basic" : x.name}</button>)}</div>
        {g.columns.map((c) => <div className="field" key={c.key}><label>{c.label}</label><div>{sel.data[c.key] || "—"}</div></div>)}
        <div className="bottom"><button disabled={tab === 0} onClick={() => setTab(tab - 1)}>Previous</button><button disabled={tab === groups.length - 1} onClick={() => setTab(tab + 1)}>Next stage</button></div>
      </div>);
    }
    return (<><h1>Water Consumption</h1><p className="sub">{total} records</p>{filters}
      {rows.data.rows.map((r) => <div className="card rc" key={r._id} onClick={() => setSel(r)}>
        <div><b>{r.data["Machine No"]}</b><span>{r.data["Date"]}</span></div>{badge(r.data["Final Status"])}
        <div className="dots">{groups.filter((g) => g.stage > 0).map((g) => <i key={g.stage} className={g.columns.some((c) => /actual/i.test(c.label) && r.data[c.key]) ? "d on" : "d"} title={g.name} />)}</div></div>)}
      {pager}</>);
  }

  // DESKTOP: spreadsheet style with merged stage bands
  return (<>
    <h1>Water Consumption</h1><p className="sub">{total} records · click a row for details</p>{filters}
    <div className="card wrap tall"><table className="sheet"><thead>
      <tr>{groups.map((g, i) => <th key={i} colSpan={g.columns.length} style={{ background: BANDS[i % BANDS.length], textAlign: "center" }}>{g.stage === 0 ? "Basic Details" : g.name}</th>)}</tr>
      <tr>{flat.map((c, i) => <th key={c.key} className={i < 2 ? "st s" + i : ""}>{c.label}</th>)}</tr></thead>
      <tbody>{rows.data.rows.map((r) => <tr key={r._id} onClick={() => setSel(r)}>{flat.map((c, i) => <td key={c.key} className={i < 2 ? "st s" + i : ""}>{cell(c, r.data[c.key])}</td>)}</tr>)}</tbody></table></div>
    {pager}
    {sel && <div className="drawer"><button className="back" onClick={() => setSel(null)}>Close ✕</button><h2>{sel.data["Machine No"]} · {sel.data["Date"]}</h2>
      {groups.map((g, i) => <div key={i}><h4 style={{ background: BANDS[i % BANDS.length] }}>{g.stage === 0 ? "Basic Details" : g.name}</h4>{g.columns.map((c) => <div className="field" key={c.key}><label>{c.label}</label><div>{sel.data[c.key] || "—"}</div></div>)}</div>)}</div>}
  </>);
}

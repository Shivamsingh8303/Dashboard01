import { useEffect, useState } from "react";
import { Factory, PackageCheck, PackageOpen, Rows3 } from "lucide-react";
import { Bones, SlideRows } from "./motion";

// ERP page: daily production and lot inward. An office PC sends the totals, see backend/erp. Admin only.
const num = (n) => Math.round(Number(n || 0)).toLocaleString("en-IN");
const show = (d) => (d ? d.split("-").reverse().join("/") : "");
const back = (d, n) => new Date(Date.parse(d) - n * 86400000).toISOString().slice(0, 10);
const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
const ALL_FOLD = "2026-08-21"; // since this day every master enters Folding Finish in the ERP

export default function Erp({ t, Panel, KpiCard, api, exportRef }) {
  const [ask, setAsk] = useState({ from: "", to: "", master: "" }), [data, setData] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [again, setAgain] = useState(0);
  useEffect(() => {
    let old = false;
    setBusy(true); setError("");
    api("erp", ask).then((r) => { if (old) return; setBusy(false); if (r.ok) setData(r); else setError(r.error || "The ERP numbers could not be read."); });
    return () => { old = true; };
  }, [ask, again]);
  exportRef.current = () => ({ title: `ERP Production ${show(data?.from)} to ${show(data?.to)}${ask.master ? `, ${ask.master}` : ""}`, cols: ["Process", "Fresh meter", "Repeat meter", "Taka", "Entries"], rows: (data?.processes || []).map((p) => [p.process, p.fresh, p.repeat, p.taka, p.entries]) });

  const box = { minHeight: 40, padding: "0 14px", borderRadius: 20, border: `1px solid ${t.border}`, background: t.card, color: t.text, font: "inherit", fontSize: 13, cursor: "pointer" };
  const th = { padding: "11px 12px", fontSize: 12, fontWeight: 800, color: t.header, background: t.hover, whiteSpace: "nowrap", position: "sticky", top: 0 }, td = { padding: "10px 12px", textAlign: "right", whiteSpace: "nowrap" };
  const table = (heads, rows, empty) => (
    <div className="lk-scroll" style={{ overflow: "auto", maxHeight: 520 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead><tr>{heads.map((h, i) => <th key={h} style={{ ...th, textAlign: i ? "right" : "left" }}>{h}</th>)}</tr></thead>
        <SlideRows order={rows.map((r) => r[0]).join("|")}>
          {!rows.length && <tr><td colSpan={heads.length} style={{ padding: 24, textAlign: "center", color: t.sub }}>{empty}</td></tr>}
          {rows.map((r) => <tr key={r[0]} style={{ borderTop: `1px solid ${t.border}` }}>{r.map((v, i) => <td key={i} style={i ? td : { ...td, textAlign: "left", fontWeight: 600 }}>{v}</td>)}</tr>)}
        </SlideRows>
      </table>
    </div>
  );
  if (!data || data.empty) return (
    <Panel t={t} title="ERP">
      {error ? <div role="alert" style={{ color: t.danger, fontSize: 13 }}>{error} <button onClick={() => setAgain(again + 1)} style={box}>Try again</button></div>
        : data?.empty ? <div style={{ fontSize: 13, color: t.sub }}>The office PC has not sent any numbers yet.</div> : <Bones n={6} label="Loading the ERP numbers…" />}
    </Panel>
  );
  const { last, first, from, to, total } = data, old = Date.now() - Date.parse(data.at) > 2 * 3600_000;
  const quick = [["Last day", last, last], ["7 days", back(last, 6), last], ["30 days", back(last, 29), last], ["This month", `${last.slice(0, 8)}01`, last], ["Whole year", first, last]];
  const set = (x) => setAsk({ from, to, master: ask.master, ...x });
  const date = (key, label) => (
    <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: t.sub }}>{label}
      <input type="date" value={data[key]} min={first} max={last} onChange={(e) => e.target.value && set({ [key]: e.target.value })} style={{ ...box, colorScheme: t.card === "#FFFFFF" ? "light" : "dark" }} /></label>
  );
  return (
    <div aria-busy={busy} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <Panel t={t} title={`${show(from)} to ${show(to)}${ask.master ? ` · ${ask.master}` : ""}`}
        action={<span style={{ fontSize: 12.5, color: old ? t.danger : t.sub }}>{busy ? "Loading…" : `From the ERP ${ago(data.at)}${old ? ". Is the office PC on?" : ""}`}</span>}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          {quick.map(([label, a, b]) => { const on = from === a && to === b; return <button key={label} className="lk-hover" aria-pressed={on} onClick={() => set({ from: a, to: b })} style={{ ...box, ...(on && { background: t.primary, border: `1px solid ${t.primary}`, color: t.onPrimary, fontWeight: 600 }) }}>{label}</button>; })}
          {date("from", "From")}{date("to", "To")}
          <select aria-label="Master" value={ask.master} onChange={(e) => set({ master: e.target.value })} style={box}>
            <option value="">All masters</option>{[...new Set([...data.names, ...(ask.master ? [ask.master] : [])])].map((n) => <option key={n}>{n}</option>)}
          </select>
        </div>
        {error && <div role="alert" style={{ marginTop: 12, color: t.danger, fontSize: 13 }}>{error}</div>}
        <div style={{ marginTop: 12, fontSize: 12.5, color: t.sub, lineHeight: 1.6 }}>
          The newest day ({show(last)}) may still be filled in the ERP.{from < ALL_FOLD && ` Before ${show(ALL_FOLD)} not every master entered Folding Finish, so finished cloth of that time is too low.`}
        </div>
      </Panel>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 16 }}>
        <KpiCard t={t} icon={PackageOpen} label="Lot inward (meter)" color="blue" value={num(total.inMeter)} />
        <KpiCard t={t} icon={Rows3} label="Inward lots" color="purple" value={num(total.inLots)} />
        <KpiCard t={t} icon={PackageCheck} label="Folding Finish (meter)" color="green" value={num(total.finMeter)} />
        <KpiCard t={t} icon={Factory} label="Folding Finish (taka)" color="teal" value={num(total.finTaka)} />
      </div>
      <Panel t={t} title="Production by process" style={{ padding: 0 }}>
        <div style={{ padding: "0 0 12px", fontSize: 12.5, color: t.sub }}>One cloth goes through many processes, so these meters are not added up. Repeat is work done again or extra, such as addition, leveling, RC and washing.</div>
        {table(["Process", "Fresh meter", "Repeat meter", "Repeat %", "Taka", "Entries"], data.processes.map((p) => [p.process, num(p.fresh), num(p.repeat), p.fresh + p.repeat ? `${((p.repeat / (p.fresh + p.repeat)) * 100).toFixed(1)}%` : "–", num(p.taka), num(p.entries)]), "No production in these days.")}
      </Panel>
      <Panel t={t} title="By master" style={{ padding: 0 }}>{table(["Master", "Inward meter", "Inward taka", "Lots", "Folding Finish meter", "Folding Finish taka"], data.masters.map((m) => [m.master, num(m.inMeter), num(m.inTaka), num(m.inLots), num(m.finMeter), num(m.finTaka)]), "Nothing in these days.")}</Panel>
      <Panel t={t} title="Day by day" style={{ padding: 0 }}>{table(["Date", "Inward meter", "Inward taka", "Lots", "Folding Finish meter", "Folding Finish taka"], data.days.map((d) => [show(d.day), num(d.inMeter), num(d.inTaka), num(d.inLots), num(d.finMeter), num(d.finTaka)]), "Nothing in these days.")}</Panel>
    </div>
  );
}

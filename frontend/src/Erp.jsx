import { useEffect, useState } from "react";
import { DataTable, EmptyState, ErrorState, FilterPills, Skeleton } from "./ui/kit";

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

  const table = (label, heads, rows, empty) => <DataTable keep label={label} rows={rows} rowKey={(r) => r[0]} size={100} empty={empty}
    columns={heads.map((h, i) => ({ key: h, label: h, align: i ? "right" : undefined, value: (r) => r[i], show: (r) => (typeof r[i] !== "number" ? (i ? r[i] ?? "–" : <b>{/^\d{4}-/.test(r[i]) ? show(r[i]) : r[i]}</b>) : h.endsWith("%") ? `${r[i].toFixed(1)}%` : num(r[i])) }))} />;
  if (!data) return error ? <ErrorState title="The ERP numbers could not be loaded" text={error} onRetry={() => setAgain(again + 1)} /> : <Skeleton label="Loading the ERP numbers…" />;
  if (data.empty) return <EmptyState title="No numbers yet" text="The office PC has not sent any numbers yet." />;
  const { last, first, from, to, total } = data, old = Date.now() - Date.parse(data.at) > 2 * 3600_000;
  const quick = [["Last day", last, last], ["7 days", back(last, 6), last], ["30 days", back(last, 29), last], ["This month", `${last.slice(0, 8)}01`, last], ["Whole year", first, last]];
  const set = (x) => setAsk({ from, to, master: ask.master, ...x });
  const date = (key, label) => <label className="ui-date">{label}<input className="ui-select" type="date" value={data[key]} min={first} max={last} onChange={(e) => e.target.value && set({ [key]: e.target.value })} /></label>;
  return (
    <div aria-busy={busy} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <Panel t={t} title={`${show(from)} to ${show(to)}${ask.master ? ` · ${ask.master}` : ""}`}
        action={<span style={{ fontSize: 13.5, color: old ? t.danger : t.sub }}>{busy ? "Loading…" : `From the ERP ${ago(data.at)}${old ? ". Is the office PC on?" : ""}`}</span>}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <FilterPills label="Days" value={quick.find(([, a, b]) => from === a && to === b)?.[0]} onChange={(x) => { const [, a, b] = quick.find(([l]) => l === x); set({ from: a, to: b }); }} options={quick.map(([l]) => l)} />
          {date("from", "From")}{date("to", "To")}
          <select aria-label="Master" value={ask.master} onChange={(e) => set({ master: e.target.value })} className="ui-select">
            <option value="">All masters</option>{[...new Set([...data.names, ...(ask.master ? [ask.master] : [])])].map((n) => <option key={n}>{n}</option>)}
          </select>
        </div>
        {error && <div role="alert" style={{ marginTop: 12, color: t.danger, fontSize: 13 }}>{error}</div>}
        <div style={{ marginTop: 12, fontSize: 13.5, color: t.sub, lineHeight: 1.6 }}>
          The newest day ({show(last)}) may still be filled in the ERP.{from < ALL_FOLD && ` Before ${show(ALL_FOLD)} not every master entered Folding Finish, so finished cloth of that time is too low.`}
        </div>
      </Panel>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 16 }}>
        <KpiCard t={t} label="Lot inward (meter)" color="blue" value={num(total.inMeter)} />
        <KpiCard t={t} label="Inward lots" color="purple" value={num(total.inLots)} />
        <KpiCard t={t} label="Folding Finish (meter)" color="green" value={num(total.finMeter)} />
        <KpiCard t={t} label="Folding Finish (taka)" color="teal" value={num(total.finTaka)} />
      </div>
      <section className="ui-group"><h2>Production by process</h2>
        <div style={{ padding: "0 0 12px", fontSize: 13.5, color: t.sub }}>One cloth goes through many processes, so these meters are not added up. Repeat is work done again or extra, such as addition, leveling, RC and washing.</div>
        {table("Production by process", ["Process", "Fresh meter", "Repeat meter", "Repeat %", "Taka", "Entries"], data.processes.map((p) => [p.process, p.fresh, p.repeat, p.fresh + p.repeat ? (p.repeat / (p.fresh + p.repeat)) * 100 : null, p.taka, p.entries]), "No production in these days")}
      </section>
      <section className="ui-group"><h2>By master</h2>{table("By master", ["Master", "Inward meter", "Inward taka", "Lots", "Folding Finish meter", "Folding Finish taka"], data.masters.map((m) => [m.master, m.inMeter, m.inTaka, m.inLots, m.finMeter, m.finTaka]), "Nothing in these days")}</section>
      <section className="ui-group"><h2>Day by day</h2>{table("Day by day", ["Date", "Inward meter", "Inward taka", "Lots", "Folding Finish meter", "Folding Finish taka"], data.days.map((d) => [d.day, d.inMeter, d.inTaka, d.inLots, d.finMeter, d.finTaka]), "Nothing in these days")}</section>
    </div>
  );
}

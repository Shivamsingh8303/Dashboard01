import { useEffect, useState } from "react";
import { Boxes, Check, CircleAlert, CircleOff, Copy, Database, ExternalLink, FileSpreadsheet, FileText, Files, Globe, HardDrive, MessageCircle, Monitor, RefreshCw, Sparkles, Workflow, Wrench } from "lucide-react";
import { Bones, Spin } from "./motion";

// What the dashboard is connected to. Each state is a real try on the server, see backend/connectors.js.
const num = (n) => Number(n || 0).toLocaleString("en-IN");
const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
const KINDS = {
  scoring: { name: "Google Sheets: Scoring Master", icon: FileSpreadsheet, use: "Scores of every doer", say: (c) => [c.rows != null && `${num(c.rows)} rows`, c.at ? `last sync ${ago(c.at)}` : "not synced yet"] },
  fms: { name: "Google Sheets: FMS systems", icon: Workflow, use: "Every FMS and checklist", say: (c) => [`${c.read} of ${c.total} sheets read`, c.reading ? "reading now" : c.at && `last read ${ago(c.at)}`] },
  correction: { name: "Google Sheets: Correction", icon: Wrench, use: "Tasks of the Correction page", say: () => ["the sheet opens"] },
  transfer: { name: "Google Sheets: Task transfer", icon: Files, use: "Transfers of the Correction page", say: () => ["the sheet opens"] },
  erp: { name: "ERP (Decent)", icon: Boxes, use: "Daily production and lot inward", say: (c) => [`sent by the office PC ${ago(c.at)}`] },
  database: { name: "MongoDB database", icon: Database, use: "Scores, logins and settings", say: (c) => [`answered in ${c.ms} ms`] },
  gemini: { name: "Gemini AI", icon: Sparkles, use: "Free questions in the chat", say: () => ["the key works"] },
  form: { name: "Employee Form", icon: FileText, use: "Employee assessments", say: (c) => [`${num(c.saved)} forms saved`] },
};
const SOON = [
  ["Google Drive", HardDrive, "Find and open company files."], ["Documents", Files, "Answers from PDF and Word files."],
  ["WhatsApp Business", MessageCircle, "Send reminders by itself. Today the FMS page opens WhatsApp for you."], ["Chrome control", Globe, "Needs a program on an office PC."], ["Computer control", Monitor, "Needs a program on an office PC."],
];

export default function Connectors({ t, Panel, api, onSync, syncing, syncedAt, surveyUrl, formUrl, onFms, onErp }) {
  const [data, setData] = useState(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  const load = async (fresh) => {
    setBusy(true); setError("");
    const r = await api("connectors", { fresh });
    setBusy(false);
    if (r.ok) setData(r); else setError(r.error || "The connections could not be checked.");
  };
  useEffect(() => { load(!!data); }, [syncedAt]); // again when a sync has finished
  const btn = { display: "inline-flex", alignItems: "center", gap: 6, minHeight: 40, padding: "0 14px", borderRadius: 20, border: `1px solid ${t.border}`, background: t.card, color: t.text, font: "inherit", fontSize: 12.5, fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap", cursor: "pointer" };
  const STATE = { ok: ["Connected", t.success, Check], part: ["Partly connected", t.warnText, CircleAlert], problem: ["Problem", t.danger, CircleAlert], off: ["Not set up", t.sub, CircleOff], link: ["Link", t.sub, ExternalLink] };
  const Row = ({ icon: Icon, name, use, text, state, children, more, first }) => {
    const [label, color, Mark] = STATE[state] || [];
    return (
      <li style={{ padding: "14px 0", borderTop: first ? "none" : `1px solid ${t.border}` }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <span aria-hidden="true" style={{ display: "grid", placeItems: "center", width: 40, height: 40, borderRadius: 10, background: t.hover, color: state ? t.primary : t.sub, flexShrink: 0 }}><Icon size={19} /></span>
          <div style={{ flex: "1 1 190px", minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{name}</div>
            <div style={{ marginTop: 2, fontSize: 12.5, color: t.sub }}>{use}{text && ` · ${text}`}</div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            {label && <span style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 20, border: `1px solid ${t.border}`, color, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap" }}><Mark size={13} aria-hidden="true" /> {label}</span>}
            {children}
          </div>
        </div>
        {more}
      </li>
    );
  };
  const open = (url, name) => <a className="lk-hover" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name}`} style={btn}>Open <ExternalLink size={13} /></a>;
  const list = data?.list || [], bad = list.filter((c) => c.state !== "ok").length, ul = { listStyle: "none", margin: 0, padding: 0 };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <Panel t={t} title={<>Your connectors{data && <span style={{ marginLeft: 10, fontSize: 12.5, fontWeight: 600, color: bad ? t.warnText : t.success }}>{bad ? `${bad} to check` : "All working"}</span>}</>}
        action={<button className="lk-hover" onClick={() => load(true)} disabled={busy} style={btn}><Spin busy={busy}><RefreshCw size={14} /></Spin> {busy ? "Checking…" : "Check again"}</button>}>
        {error && <div role="alert" style={{ marginBottom: 10, fontSize: 13, color: t.danger }}>{error}</div>}
        {!data ? !error && <Bones n={6} label="Checking the connections…" /> : (
          <ul style={ul}>
            {list.map((c, i) => {
              const k = KINDS[c.id], link = c.id === "form" ? formUrl : c.url;
              return (
                <Row key={c.id} first={!i} icon={k.icon} name={k.name} use={k.use} state={c.state} text={c.detail || k.say(c).filter(Boolean).join(" · ")}
                  more={c.failed?.length > 0 && (
                    <ul style={{ margin: "10px 0 0", paddingLeft: 70, fontSize: 12.5, color: t.sub, lineHeight: 1.7 }}>
                      {c.failed.map((f) => <li key={f.name}>{f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" style={{ color: t.text, fontWeight: 600 }}>{f.name}</a> : <b style={{ color: t.text }}>{f.name}</b>}: {f.why}</li>)}
                    </ul>
                  )}>
                  {c.id === "scoring" && <button className="lk-hover" onClick={onSync} disabled={syncing} style={btn}><Spin busy={syncing}><RefreshCw size={14} /></Spin> {syncing ? "Syncing…" : "Sync Now"}</button>}
                  {c.id === "fms" && <button className="lk-hover" onClick={onFms} style={btn}>FMS page</button>}
                  {c.id === "erp" && <button className="lk-hover" onClick={onErp} style={btn}>ERP page</button>}
                  {link && open(link, k.name)}
                </Row>
              );
            })}
            <Row icon={FileSpreadsheet} name="Customer Survey" use="A Google form. The dashboard only shows it, so its answers cannot be checked here." state="link">{open(surveyUrl, "Customer Survey")}</Row>
          </ul>
        )}
        {data && <div style={{ marginTop: 6, fontSize: 12, color: t.sub }}>Checked {ago(data.at)}</div>}
      </Panel>
      {data?.account && (
        <Panel t={t} title="Connect one more Google Sheet">
          <div style={{ fontSize: 13, color: t.sub, lineHeight: 1.6 }}>Share the sheet with this address: as Viewer to read it, as Editor to work in it from here. A new FMS must also stand in System Details.</div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 12 }}>
            <code style={{ padding: "9px 12px", borderRadius: 8, background: t.hover, color: t.text, fontSize: 12.5, overflowWrap: "anywhere" }}>{data.account}</code>
            <button className="lk-hover" style={btn} onClick={() => navigator.clipboard?.writeText(data.account).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }).catch(() => {})}>{copied ? <Check size={14} /> : <Copy size={14} />} <span role="status">{copied ? "Copied" : "Copy"}</span></button>
          </div>
        </Panel>
      )}
      <Panel t={t} title="Coming soon">
        <div style={{ marginBottom: 4, fontSize: 12.5, color: t.sub }}>These are not connected yet.</div>
        <ul style={ul}>{SOON.map(([name, icon, use], i) => <Row key={name} first={!i} icon={icon} name={name} use={use} />)}</ul>
      </Panel>
    </div>
  );
}

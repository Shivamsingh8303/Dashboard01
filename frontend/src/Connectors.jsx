import { useEffect, useState } from "react";
import { Boxes, Check, CircleAlert, CircleOff, Copy, Database, ExternalLink, FileSpreadsheet, FileText, Files, Globe, HardDrive, MessageCircle, Monitor, RefreshCw, Sparkles, Workflow, Wrench } from "lucide-react";
import { Spin } from "./motion";
import { Chip, ErrorState, Skeleton } from "./ui/kit";
import { PAGE_COLOURS, hueOf } from "./ui/tokens";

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
  const STATE = { ok: ["Connected", "good", Check], part: ["Partly connected", "warn", CircleAlert], problem: ["Problem", "poor", CircleAlert], off: ["Not set up", "", CircleOff], link: ["Link", "", ExternalLink] };
  const Row = ({ icon: Icon, name, use, text, state, children, more }) => {
    const [label, tone, Mark] = STATE[state] || ["Not connected", "", CircleOff];
    return (
      <li className="ui-card ui-system" style={{ "--c": state && state !== "off" ? hueOf(name) : PAGE_COLOURS.users }}>
        <header><i aria-hidden="true"><Icon size={20} /></i><div><h3>{name}</h3><p>{use}</p></div></header>
        <div className="ui-chips"><Chip tone={tone}><Mark size={13} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 5 }} />{label}</Chip></div>
        {text && <p>{text}</p>}{more}{children && <footer>{children}</footer>}
      </li>
    );
  };
  const open = (url, name) => <a className="ui-btn" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name}`}>Open <ExternalLink size={15} aria-hidden="true" /></a>;
  const list = data?.list || [], bad = list.filter((c) => c.state !== "ok").length;
  return (
    <div className="ui-stack">
      <section className="ui-group">
        <div className="ui-tools" style={{ marginBottom: 14 }}><h2 style={{ margin: 0 }}>Your connectors</h2>{data && <Chip tone={bad ? "warn" : "good"}>{bad ? `${bad} to check` : "All working"}</Chip>}
          <button type="button" className="ui-btn" style={{ marginLeft: "auto" }} onClick={() => load(true)} disabled={busy}><Spin busy={busy}><RefreshCw size={14} /></Spin> {busy ? "Checking…" : "Check again"}</button></div>
        {error && <ErrorState title="The connections could not be checked" text={error} onRetry={() => load(true)} />}
        {!data ? !error && <Skeleton cards={6} label="Checking the connections…" /> : (
          <ul className="ui-systems">
            {list.map((c, i) => {
              const k = KINDS[c.id], link = c.id === "form" ? formUrl : c.url;
              return (
                <Row key={c.id} icon={k.icon} name={k.name} use={k.use} state={c.state} text={c.detail || k.say(c).filter(Boolean).join(" · ")}
                  more={c.failed?.length > 0 && (
                    <details className="ui-more"><summary>{c.failed.length} {c.failed.length === 1 ? "sheet" : "sheets"} to check</summary><ul className="ui-why">
                      {c.failed.map((f) => <li key={f.name}>{f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer" className="ui-link">{f.name}</a> : <b>{f.name}</b>}: {f.why}</li>)}
                    </ul></details>
                  )}>
                  {c.id === "scoring" && <button type="button" className="ui-btn" onClick={onSync} disabled={syncing}><Spin busy={syncing}><RefreshCw size={14} /></Spin> {syncing ? "Syncing…" : "Sync Now"}</button>}
                  {c.id === "fms" && <button type="button" className="ui-btn" onClick={onFms}>FMS page</button>}
                  {c.id === "erp" && <button type="button" className="ui-btn" onClick={onErp}>ERP page</button>}
                  {link && open(link, k.name)}
                </Row>
              );
            })}
            <Row icon={FileSpreadsheet} name="Customer Survey" use="A Google form. The dashboard only shows it, so its answers cannot be checked here." state="link">{open(surveyUrl, "Customer Survey")}</Row>
          </ul>
        )}
        {data && <p className="ui-small">Checked {ago(data.at)}</p>}
      </section>
      {data?.account && (
        <Panel t={t} title="Connect one more Google Sheet">
          <div style={{ fontSize: 14, color: t.sub, lineHeight: 1.6 }}>Share the sheet with this address: as Viewer to read it, as Editor to work in it from here. A new FMS must also stand in System Details.</div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginTop: 12 }}>
            <code style={{ padding: "9px 12px", borderRadius: 10, background: t.hover, color: t.text, fontSize: 13.5, overflowWrap: "anywhere" }}>{data.account}</code>
            <button type="button" className="ui-btn" onClick={() => navigator.clipboard?.writeText(data.account).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }).catch(() => {})}>{copied ? <Check size={14} /> : <Copy size={14} />} <span role="status">{copied ? "Copied" : "Copy"}</span></button>
          </div>
        </Panel>
      )}
      <section className="ui-group"><h2>Coming soon</h2>
        <p className="ui-small" style={{ marginBottom: 12 }}>These are not connected yet.</p>
        <ul className="ui-systems">{SOON.map(([name, icon, use], i) => <Row key={name} icon={icon} name={name} use={use} />)}</ul>
      </section>
    </div>
  );
}

// "All Systems": Checklist, FMS, PMS and other systems. Choose a type, then a system.
// A Google Sheet opens inside the dashboard (WorkPage.jsx); AppSheet and Looker systems open in their own tab.
// List and links come from the System Details sheet, the same data as on Department Score.
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BarChart3, ChevronRight, ClipboardCheck, ExternalLink, Gauge, LayoutGrid, Search, Workflow } from "lucide-react";
import { Bones } from "./motion";
import { allSystems, loadSystems } from "./DepartmentSystems";
import ShareAddress from "./ShareAddress";

const TYPES = [
  { id: "Checklist", icon: ClipboardCheck, hint: "Daily and regular work" },
  { id: "FMS", icon: Workflow, hint: "Work that moves stage by stage" },
  { id: "PMS", icon: Gauge },
  { id: "Other", icon: LayoutGrid, hint: "Reports, forms and log sheets" },
];
// "Checklist + FMS" belongs to both; anything unknown goes to Other, so no system is lost.
const typesOf = (s) => {
  const found = String(s.format || "").split("+").map((x) => x.trim().toLowerCase());
  const hits = TYPES.filter((x) => found.includes(x.id.toLowerCase())).map((x) => x.id);
  return hits.length ? hits : ["Other"];
};

export default function AllSystems({ t, api, loggedIn, onLogin, type, onType, onOpen }) {
  const [list, setList] = useState(null), [error, setError] = useState("");
  const [q, setQ] = useState("");
  const load = () => { setError(""); loadSystems(api).then((r) => setList(allSystems(r.groups).filter((s) => s.permissions?.length))).catch((e) => setError(e.message)); };
  useEffect(load, []);

  const find = q.trim().toLowerCase();
  const shown = useMemo(() => (list || []).filter((s) => (!type || typesOf(s).includes(type)) && (!find || `${s.name} ${s.department}`.toLowerCase().includes(find))), [list, type, find]);
  const byDept = useMemo(() => { const m = new Map(); for (const s of shown) m.set(s.department, [...(m.get(s.department) || []), s]); return [...m]; }, [shown]);

  const box = { background: t.card, border: `1px solid ${t.border}`, borderRadius: 16 };
  const badge = { width: 40, height: 40, borderRadius: 11, display: "grid", placeItems: "center", flexShrink: 0, background: `${t.primary}1A`, color: t.primary };

  if (error) return (
    <div className="lk-panel" role="alert" style={{ ...box, padding: 20, fontSize: 13.5, color: t.danger }}>
      {error} <button onClick={load} style={{ border: "none", background: "none", color: t.primary, fontWeight: 600, cursor: "pointer", fontSize: 13.5 }}>Try again</button>
    </div>
  );
  if (!list) return <div className="lk-panel" style={{ ...box, padding: 20 }}><Bones label="Loading systems…" /></div>;

  if (!list.length) return <div className="lk-panel" style={{ ...box, padding: "44px 20px", textAlign: "center", color: t.sub, fontSize: 14 }}><strong style={{ display: "block", marginBottom: 6, fontSize: 16, color: t.text }}>No system is switched ON for you yet</strong>Ask your Admin to give you access in the Admin Panel.</div>;

  return (
    <div key={type} className="lk-panel" style={{ ...box, padding: 20 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginBottom: 18 }}>
        {type && (
          <button className="lk-hover" onClick={() => { onType(""); setQ(""); }} style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 40, padding: "8px 14px", borderRadius: 22, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
            <ArrowLeft size={15} /> All types
          </button>
        )}
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, color: t.text, flex: "1 1 160px" }}>{type ? `${type} · ${shown.length}` : "Choose a type"}</h2>
        <label style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 220px", maxWidth: 360, padding: "0 14px", minHeight: 40, borderRadius: 22, background: t.hover }}>
          <Search size={15} color={t.sub} />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search systems" placeholder="Search system or department"
            style={{ border: "none", outline: "none", background: "transparent", color: t.text, fontSize: 13.5, width: "100%", minWidth: 0 }} />
        </label>
      </div>

      <ShareAddress t={t} api={api} loggedIn={loggedIn} onLogin={onLogin} style={{ marginBottom: 18 }} />

      {!type && !find ? (
        <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))" }}>
          {TYPES.map(({ id, icon: Icon, hint }) => {
            const n = list.filter((s) => typesOf(s).includes(id)).length;
            return n > 0 && (
              <button key={id} className="lk-hover lk-sys-type lk-tile" onClick={() => onType(id)} style={{ display: "flex", alignItems: "center", gap: 14, padding: 18, borderRadius: 14, border: `1px solid ${t.border}`, background: t.card, color: t.text, cursor: "pointer", textAlign: "left" }}>
                <span style={{ ...badge, width: 50, height: 50 }}><Icon size={25} /></span>
                <span>
                  <span style={{ display: "block", fontSize: 16, fontWeight: 700 }}>{id}</span>
                  <span style={{ display: "block", fontSize: 12.5, color: t.sub, marginTop: 3 }}>{n} {n === 1 ? "system" : "systems"}{hint && ` · ${hint}`}</span>
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <>
          {byDept.map(([dept, systems]) => (
            <section key={dept} style={{ marginBottom: 20 }}>
              <h3 style={{ margin: "0 0 9px", fontSize: 12.5, fontWeight: 700, color: t.header }}>{dept} · {systems.length}</h3>
              <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,290px),1fr))" }}>
                {systems.map((s, i) => {
                  const Icon = TYPES.find((x) => x.id === (type || typesOf(s)[0])).icon, link = s.fileUrl, inside = /\/spreadsheets\/d\//.test(link || "");
                  return (
                    <div key={`${s.name}-${i}`} className="lk-tile" style={{ display: "flex", border: `1px solid ${t.border}`, borderRadius: 12, overflow: "hidden" }}>
                      <a className="lk-sys" href={link || undefined} target="_blank" rel="noopener noreferrer" onClick={(e) => { if (inside) { e.preventDefault(); onOpen(s); } }} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 12, padding: "11px 13px", color: t.text, textDecoration: "none" }}>
                        <span style={badge}><Icon size={19} /></span>
                        <span style={{ flex: 1, minWidth: 0, fontSize: 13.5, fontWeight: 600, overflowWrap: "anywhere" }}>
                          {s.name}{!link && <span style={{ display: "block", fontSize: 12, fontWeight: 400, color: t.sub }}>No link in the sheet</span>}
                        </span>
                        {link && (inside ? <ChevronRight size={17} color={t.sub} aria-hidden="true" /> : <ExternalLink size={15} color={t.sub} aria-label="opens in a new tab" />)}
                      </a>
                      {s.dashboardUrl && (
                        <a className="lk-sys" href={s.dashboardUrl} target="_blank" rel="noopener noreferrer" title={`Dashboard of ${s.name}`} aria-label={`Dashboard of ${s.name}`}
                          style={{ width: 46, display: "grid", placeItems: "center", borderLeft: `1px solid ${t.border}`, color: t.primary }}><BarChart3 size={17} /></a>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          {!shown.length && <p style={{ margin: 0, fontSize: 13.5, color: t.sub }}>No system matches "{q}".</p>}
        </>
      )}
      <style>{`.lk-sys{transition:background var(--lk-fast) ease}.lk-sys[href]:hover{background:${t.hover}}`}</style>
    </div>
  );
}

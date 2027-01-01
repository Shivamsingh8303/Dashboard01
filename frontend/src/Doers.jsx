import { useMemo, useState } from "react";
import { Lock, Search } from "lucide-react";
import { DoerName } from "./doerLinks";
import { Bones, SlideRows } from "./motion";

// Score > Doers List: every doer of the sheet, and the switch between Active and Inactive. Admin only, the server checks it too.
const GROUPS = ["All", "Active", "Inactive"];
const groupOf = (d) => (d.status === "Active" || d.status === "Inactive" ? d.status : "No status");

export default function Doers({ t, Panel, isAdmin, onLogin, doers, error, onRetry, busy, onSet }) {
  const [group, setGroup] = useState("All"), [q, setQ] = useState(""), [dept, setDept] = useState("");
  const all = doers || [];
  const count = (g) => (g === "All" ? all.length : all.filter((d) => groupOf(d) === g).length);
  const depts = useMemo(() => [...new Set(all.map((d) => d.dept.toUpperCase()).filter(Boolean))].sort(), [doers]);
  const s = q.trim().toLowerCase();
  const list = all.filter((d) => (group === "All" || groupOf(d) === group) && (!dept || d.dept.toUpperCase() === dept) && (!s || `${d.name} ${d.dept}`.toLowerCase().includes(s)));
  const th = { padding: "11px 12px", textAlign: "left", fontSize: 12, fontWeight: 800, color: t.header, background: t.hover, whiteSpace: "nowrap" }, td = { padding: "8px 12px" };
  const box = { minHeight: 40, padding: "0 14px", borderRadius: 20, border: `1px solid ${t.border}`, background: t.card, color: t.text, font: "inherit", fontSize: 13, cursor: "pointer" };

  if (!isAdmin) return (
    <Panel t={t} title="Doers List">
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, fontSize: 13.5, color: t.sub }}>
        <span>Only an Admin can see this list and make a doer Active or Inactive.</span>
        <button onClick={onLogin} style={{ ...box, display: "inline-flex", alignItems: "center", gap: 7, border: "none", background: t.primary, color: t.onPrimary, fontWeight: 600 }}><Lock size={15} /> Login as Admin</button>
      </div>
    </Panel>
  );
  return (
    <Panel t={t} title={`Doers List · ${all.length} doers`} style={{ padding: 0 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: "14px 0" }}>
        <div role="group" aria-label="Status" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {[...GROUPS, ...(count("No status") ? ["No status"] : [])].map((g) => (
            <button key={g} className="lk-hover" aria-pressed={group === g} onClick={() => setGroup(g)}
              style={{ ...box, ...(group === g && { background: t.primary, border: `1px solid ${t.primary}`, color: t.onPrimary, fontWeight: 600 }) }}>{g} ({count(g)})</button>
          ))}
        </div>
        <select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)} style={box}>
          <option value="">All departments</option>{depts.map((d) => <option key={d}>{d}</option>)}
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 200px", maxWidth: 340, minHeight: 40, padding: "0 12px", borderRadius: 11, background: t.hover }}>
          <Search size={15} color={t.sub} />
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search a doer" placeholder="Search a doer…"
            style={{ border: "none", outline: "none", background: "transparent", color: t.text, fontSize: 13, width: "100%" }} />
        </label>
      </div>
      <div className="lk-scroll" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["#", "Doer", "Status", "Change", "Department", "Status comes from"].map((h) => <th key={h} className={h === "#" ? "lk-long" : undefined} style={th}>{h}</th>)}</tr></thead>
          <SlideRows order={list.map((d) => d.name).join("|")}>
            {!list.length && (
              <tr><td colSpan={6} style={{ padding: 28, textAlign: "center", color: t.sub }}>
                {error ? <span role="alert" style={{ color: t.danger }}>{error} <button onClick={onRetry} style={box}>Try again</button></span>
                  : !doers ? <Bones n={6} label="Loading the doers…" /> : all.length ? "No doer matches." : "The list is being read from the sheet. Open this page again in a minute."}
              </td></tr>
            )}
            {list.map((d, i) => {
              const on = d.status === "Active", next = on ? "Inactive" : "Active";
              return (
                <tr key={d.name} style={{ borderTop: `1px solid ${t.border}` }}>
                  <td className="lk-long" style={{ ...td, color: t.sub, fontWeight: 600 }}>{i + 1}</td>
                  <td style={{ ...td, fontWeight: 600 }}><DoerName name={d.name} link={d.link || undefined} />{!d.days && <div style={{ fontSize: 11.5, fontWeight: 400, color: t.sub }}>No work in the sheet yet</div>}</td>
                  <td style={td}><span style={{ padding: "3px 9px", borderRadius: 20, fontSize: 11.5, fontWeight: 600, whiteSpace: "nowrap", background: on ? `${t.success}22` : `${t.sub}22`, color: on ? t.success : t.text }}>{d.status}</span></td>
                  <td style={td}>
                    <button className="lk-hover" disabled={!!busy} onClick={() => onSet(d.name, next)} aria-label={`Make ${d.name} ${next}`}
                      style={{ ...box, padding: "0 12px", borderRadius: 10, fontSize: 12.5, fontWeight: 600, whiteSpace: "nowrap", color: on ? t.danger : t.success, cursor: busy ? "wait" : "pointer" }}>{busy === d.name ? "Saving…" : `Make ${next}`}</button>
                  </td>
                  <td style={{ ...td, color: t.sub }}>{d.dept || "–"}</td>
                  <td style={{ ...td, color: t.sub, whiteSpace: "nowrap" }}>{d.by ? `${d.by}, ${new Date(d.at).toLocaleDateString("en-GB")} (sheet: ${d.sheet})` : "Google Sheet"}</td>
                </tr>
              );
            })}
          </SlideRows>
        </table>
      </div>
      <div style={{ padding: "10px 18px", borderTop: `1px solid ${t.border}`, fontSize: 12.5, color: t.sub }}>
        Showing {list.length} of {all.length} doers. A change here does not change the Google Sheet. A new doer comes from the EMPLOYEE LIST tab with the next sync.
      </div>
    </Panel>
  );
}

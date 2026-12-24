// Department Score -> "Department Performance Ranking": rolled-out systems shown under an opened row.
// Data comes from POST /getDepartmentSystems (System Details sheet, read-only), loaded on the first open
// and shared by every department. Values are shown exactly as in the sheet.
import { useEffect, useRef, useState } from "react";

const normDept = (s) => String(s || "").trim().replace(/\s+/g, " ").toUpperCase();
const show = (v) => (v == null || String(v).trim() === "" || /^#N\/A$/i.test(String(v).trim()) ? "–" : String(v).trim());

let shared = null; // { promise } for the one load shared by all rows; reset on error so "Try again" refetches
function loadSystems(api) {
  if (!shared) {
    shared = api("getDepartmentSystems").then((r) => {
      if (!r || !r.ok) throw new Error((r && r.error) || "Could not load rolled-out systems.");
      return r;
    });
    shared.catch(() => { shared = null; });
  }
  return shared;
}

// Same as doerLinks.jsx: new tab, and the click must not toggle the ranking row.
function ExtLink({ href, children, t, bold }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
      style={{ color: t.primary, fontWeight: bold ? 600 : 500, textDecoration: "none" }}>
      {children}
    </a>
  );
}

const COLUMNS = [
  { key: "format", label: "Format" },
  { key: "dataSource", label: "Data Entry / Data source" },
  { key: "pc", label: "PC" },
  { key: "pctNotDone", label: "% Work not done", num: true },
  { key: "pctNotOnTime", label: "% Work not done on time", num: true },
  { key: "totalActivities", label: "Total Activities", num: true },
  { key: "activitiesDone", label: "Activities done", num: true },
  { key: "activitiesNotDone", label: "Activities Not Done", num: true },
  { key: "doneOnTime", label: "Done on time", num: true },
  { key: "doneNotOnTime", label: "Done, not on time", num: true },
  { key: "dashboardUrl", label: "Dashboard", link: true },
  { key: "hod", label: "PS = HOD" },
  { key: "owner", label: "Owner = MDO" },
];

export default function DepartmentSystems({ dept, api, t }) {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [width, setWidth] = useState(null);
  const boxRef = useRef(null);

  const load = () => {
    setState({ loading: true, error: "", data: null });
    loadSystems(api)
      .then((data) => setState({ loading: false, error: "", data }))
      .catch((e) => setState({ loading: false, error: e.message, data: null }));
  };
  useEffect(load, []);

  // Keep this area as wide as the visible table box, so only this area scrolls sideways.
  useEffect(() => {
    const scroller = boxRef.current?.closest(".lk-scroll");
    if (!scroller) return;
    const update = () => setWidth(scroller.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(scroller);
    return () => ro.disconnect();
  }, []);

  const systems = state.data?.groups?.[normDept(dept)] || [];
  const cell = { padding: "9px 12px", borderTop: `1px solid ${t.border}`, whiteSpace: "nowrap", fontSize: 12.5 };
  const head = { ...cell, borderTop: "none", fontSize: 11.5, fontWeight: 700, color: t.header, background: t.hover, position: "sticky", top: 0 };
  const sticky = { position: "sticky", left: 0, zIndex: 1, background: t.card, boxShadow: `1px 0 0 ${t.border}` };

  return (
    <div ref={boxRef} style={{
      position: "sticky", left: 0, width: width ? `${width}px` : "100%", maxWidth: "100%",
      boxSizing: "border-box", padding: "12px 14px 16px", background: t.bg, borderTop: `1px solid ${t.border}`,
    }}>
      {state.loading && (
        <div style={{ fontSize: 13, color: t.sub, padding: "6px 2px" }}>Loading rolled-out systems…</div>
      )}

      {!state.loading && state.error && (
        <div style={{ fontSize: 13, color: t.danger, padding: "6px 2px" }}>
          {state.error}{" "}
          <a href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); load(); }}
            style={{ color: t.primary, fontWeight: 600 }}>Try again</a>
        </div>
      )}

      {!state.loading && !state.error && (
        systems.length === 0 ? (
          <div style={{ fontSize: 13, color: t.sub, padding: "6px 2px" }}>No rolled-out systems for this department</div>
        ) : (
          <>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: t.text, margin: "0 2px 10px" }}>
              {dept}: {systems.length} rolled-out {systems.length === 1 ? "system" : "systems"}
              {state.data?.stale && <span style={{ fontWeight: 400, color: t.sub }}> · showing saved data (could not refresh)</span>}
            </div>
            <div className="lk-scroll" style={{
              overflowX: "auto", border: `1px solid ${t.border}`, borderRadius: 10, background: t.card,
            }}>
              <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", color: t.text }}>
                <thead><tr>
                  <th style={{ ...head, ...sticky, background: t.hover, zIndex: 2, textAlign: "left" }}>System</th>
                  {COLUMNS.map((c) => (
                    <th key={c.key} style={{ ...head, textAlign: c.num ? "right" : "left" }}>{c.label}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {systems.map((s, i) => (
                    <tr key={`${s.name}-${i}`}>
                      <td style={{ ...cell, ...sticky, fontWeight: 600 }}>
                        {s.fileUrl ? <ExtLink href={s.fileUrl} t={t} bold>{show(s.name)}</ExtLink> : show(s.name)}
                      </td>
                      {COLUMNS.map((c) => (
                        <td key={c.key} style={{ ...cell, textAlign: c.num ? "right" : "left", color: c.link ? undefined : t.text }}>
                          {c.link ? (s[c.key] ? <ExtLink href={s[c.key]} t={t}>View</ExtLink> : "–") : show(s[c.key])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </div>
  );
}

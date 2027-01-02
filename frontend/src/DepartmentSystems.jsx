// Department Score -> "Department Performance Ranking": rolled-out systems shown under an opened row,
// or every department's systems together (the "All systems" button, prop `all`).
// Data comes from POST /getDepartmentSystems (System Details sheet, read-only), loaded on the first open
// and shared by every department. Values are shown exactly as in the sheet.
import { Bones } from "./motion";
import { useEffect, useMemo, useRef, useState } from "react";

const normDept = (s) => String(s || "").trim().replace(/\s+/g, " ").toUpperCase();
const show = (v) => (v == null || String(v).trim() === "" || /^#N\/A$/i.test(String(v).trim()) ? "–" : String(v).trim());

let shared = null; // { promise } for the one load shared by all rows; reset on error so "Try again" refetches
export const forgetSystems = () => { shared = null; }; // another person, or another access
export function loadSystems(api) {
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
export function ExtLink({ href, children, t, bold }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
      style={{ color: t.primary, fontWeight: bold ? 600 : 500, textDecoration: "none" }}>
      {children}
    </a>
  );
}

// Keeps an opened area as wide as the visible table box, so only that area scrolls sideways.
export function useBoxWidth(boxRef) {
  const [width, setWidth] = useState(null);
  useEffect(() => {
    const scroller = boxRef.current?.closest(".lk-scroll");
    if (!scroller) return;
    const update = () => { const s = getComputedStyle(scroller); setWidth(scroller.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)); };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(scroller);
    return () => ro.disconnect();
  }, []);
  return width;
}

const RANKING = { key: "ranking", label: "Ranking", num: true }; // the system's score, column C of the sheet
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

// Every system once: one that belongs to two departments is listed under both in `groups`.
export function allSystems(groups) {
  const unique = new Map(Object.values(groups || {}).flat().map((s) => [JSON.stringify(s), s]));
  return [...unique.values()].sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name));
}

export default function DepartmentSystems({ dept, all = false, api, t, scoreCell }) {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const boxRef = useRef(null), width = useBoxWidth(boxRef);

  const load = () => {
    setState({ loading: true, error: "", data: null });
    loadSystems(api)
      .then((data) => setState({ loading: false, error: "", data }))
      .catch((e) => setState({ loading: false, error: e.message, data: null }));
  };
  useEffect(load, []);

  const systems = useMemo(
    () => (all ? allSystems(state.data?.groups) : state.data?.groups?.[normDept(dept)] || []),
    [all, dept, state.data]
  );
  const columns = [RANKING, ...(all ? [{ key: "department", label: "Department" }] : []), ...COLUMNS];
  // Score colours, as in the other tables. Nothing planned = no colour, so its 0.00 does not look like a perfect score.
  const rankStyle = (s) => {
    const n = parseFloat(s.ranking);
    return Number.isFinite(n) && parseFloat(s.totalActivities) > 0 ? { ...scoreCell?.(n), fontWeight: 700 } : null;
  };
  const cell = { padding: "9px 12px", borderTop: `1px solid ${t.border}`, whiteSpace: "nowrap", fontSize: 12.5 };
  const head = { ...cell, borderTop: "none", fontSize: 11.5, fontWeight: 700, color: t.header, background: t.hover, position: "sticky", top: 0 };
  const sticky = { position: "sticky", left: 0, zIndex: 1, background: t.card, boxShadow: `1px 0 0 ${t.border}` };

  return (
    <div ref={boxRef} style={{
      position: "sticky", left: 0, width: width ? `${width}px` : "100%", maxWidth: "100%",
      boxSizing: "border-box", padding: "12px 14px 16px", background: t.bg, borderTop: `1px solid ${t.border}`,
    }}>
      {state.loading && <Bones label="Loading rolled-out systems…" />}

      {!state.loading && state.error && (
        <div style={{ fontSize: 13, color: t.danger, padding: "6px 2px" }}>
          {state.error}{" "}
          <a href="#" onClick={(e) => { e.preventDefault(); e.stopPropagation(); load(); }}
            style={{ color: t.primary, fontWeight: 600 }}>Try again</a>
        </div>
      )}

      {!state.loading && !state.error && (
        systems.length === 0 ? (
          <div style={{ fontSize: 13, color: t.sub, padding: "6px 2px" }}>{all ? "No rolled-out systems found" : "No rolled-out systems for this department"}</div>
        ) : (
          <>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: t.text, margin: "0 2px 10px" }}>
              {all ? "All departments" : dept}: {systems.length} rolled-out {systems.length === 1 ? "system" : "systems"}
              {state.data?.stale && <span style={{ fontWeight: 400, color: t.sub }}> · showing saved data (could not refresh)</span>}
            </div>
            {/* phones: keep the first column and its heading in place, with no gap on the left */}
            <style>{`.lk-scroll.lk-systems{margin:0!important;padding:0!important}.lk-systems thead th.lk-corner{z-index:21!important}`}</style>
            <div className="lk-scroll lk-systems" style={{
              overflowX: "auto", border: `1px solid ${t.border}`, borderRadius: 10, background: t.card,
            }}>
              <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", color: t.text }}>
                <thead><tr>
                  <th className="lk-corner" style={{ ...head, ...sticky, background: t.hover, zIndex: 2, textAlign: "left" }}>System</th>
                  {columns.map((c) => (
                    <th key={c.key} style={{ ...head, textAlign: c.num ? "right" : "left" }}>{c.label}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {systems.map((s, i) => (
                    <tr key={`${s.name}-${i}`}>
                      <td style={{ ...cell, ...sticky, fontWeight: 600 }}>
                        {/* long names wrap, so the scores stay visible on a phone */}
                        <div style={{ width: "max-content", maxWidth: "min(38vw, 340px)", whiteSpace: "normal", overflowWrap: "anywhere" }}>
                          {s.fileUrl ? <ExtLink href={s.fileUrl} t={t} bold>{show(s.name)}</ExtLink> : show(s.name)}
                        </div>
                      </td>
                      {columns.map((c) => (
                        <td key={c.key} style={{ ...cell, textAlign: c.num ? "right" : "left", color: c.link ? undefined : t.text, ...(c === RANKING ? rankStyle(s) : null) }}>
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

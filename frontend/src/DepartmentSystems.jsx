// Department Score -> "Department Performance Ranking": rolled-out systems shown under an opened row,
// or every department's systems together (the "All systems" button, prop `all`).
// Data comes from POST /getDepartmentSystems (System Details sheet, read-only), loaded on the first open
// and shared by every department. Values are shown exactly as in the sheet.
import { scoreTone } from "./score/scoreMath";
import { Chip, DataTable, ErrorState, Skeleton } from "./ui/kit";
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
export const ExtLink = ({ href, children, bold }) => <a className={`ui-link${bold ? " bold" : ""}`} href={href} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{children}</a>;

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

// "Ranking" is the system's score, column C of the sheet.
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

const text = (v) => { const x = show(v); return x === "–" ? null : x; }; // for sorting: an empty cell stays at the end
const size = (v) => { const n = parseFloat(String(v ?? "").replace(/,/g, "")); return Number.isFinite(n) ? n : null; };

export default function DepartmentSystems({ dept, all = false, api }) {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const load = () => {
    setState({ loading: true, error: "", data: null });
    loadSystems(api).then((data) => setState({ loading: false, error: "", data })).catch((e) => setState({ loading: false, error: e.message, data: null }));
  };
  useEffect(load, []);
  const systems = useMemo(() => (all ? allSystems(state.data?.groups) : state.data?.groups?.[normDept(dept)] || []), [all, dept, state.data]);
  const columns = useMemo(() => [
    { key: "name", label: "System", value: (s) => text(s.name), show: (s) => <div className="ui-wrap">{s.fileUrl ? <ExtLink href={s.fileUrl} bold>{show(s.name)}</ExtLink> : show(s.name)}</div> },
    // Nothing planned = no colour, so its 0.00 does not look like a perfect score.
    { key: "ranking", label: "Ranking", align: "right", value: (s) => size(s.ranking), show: (s) => { const n = size(s.ranking); return n != null && size(s.totalActivities) > 0 ? <Chip tone={scoreTone(n)}>{show(s.ranking)}</Chip> : show(s.ranking); } },
    ...(all ? [{ key: "department", label: "Department" }] : []),
    ...COLUMNS.map((c) => ({ key: c.key, label: c.label, align: c.num ? "right" : undefined, fixed: c.link, value: (s) => (c.num ? size(s[c.key]) : text(s[c.key])), show: (s) => (c.link ? (s[c.key] ? <ExtLink href={s[c.key]}>View</ExtLink> : "–") : show(s[c.key])) })),
  ], [all]);

  if (state.loading) return <Skeleton cards={0} label="Loading the rolled-out systems…" />;
  if (state.error) return <ErrorState title="The systems could not be loaded" text={state.error} onRetry={load} />;
  return <div className="sc-stack">
    {systems.length > 0 && <p className="sc-note">{systems.length} rolled-out {systems.length === 1 ? "system" : "systems"}{state.data?.stale && ". Showing saved data, it could not be refreshed."}</p>}
    <DataTable keep label="Rolled-out systems" rows={systems} rowKey={(s) => `${s.name}|${s.department}|${s.fileUrl}`} columns={columns} empty={all ? "No rolled-out systems found" : "No rolled-out systems for this department"} />
  </div>;
}

// "All Systems": Checklist, FMS, PMS and other systems, as cards or as a table.
// A Google Sheet opens inside the dashboard (WorkPage.jsx); AppSheet and Looker systems open in their own tab.
// List and links come from the System Details sheet, the same data as on Department Score.
import { useEffect, useMemo, useState } from "react";
import { ClipboardCheck, Gauge, LayoutGrid, Table2, Workflow } from "lucide-react";
import { ExtLink, allSystems, loadSystems } from "./DepartmentSystems";
import ShareAddress from "./ShareAddress";
import { DataTable, EmptyState, ErrorState, FilterPills, IconButton, SearchBox, Skeleton } from "./ui/kit";
import { OpenSystem, SystemCard } from "./ui/SystemCard";

const TYPES = { Checklist: ClipboardCheck, FMS: Workflow, PMS: Gauge, Other: LayoutGrid };
// "Checklist + FMS" belongs to both; anything unknown goes to Other, so no system is lost.
const typesOf = (s) => {
  const found = String(s.format || "").split("+").map((x) => x.trim().toLowerCase()), hits = Object.keys(TYPES).filter((x) => found.includes(x.toLowerCase()));
  return hits.length ? hits : ["Other"];
};
const KEY = "lk-systems-view", saved = () => { try { return localStorage.getItem(KEY) === "table"; } catch { return false; } };

export default function AllSystems({ t, api, loggedIn, onLogin, type, onType, onOpen }) {
  const [list, setList] = useState(null), [error, setError] = useState(""), [q, setQ] = useState(""), [table, setTable] = useState(saved);
  const load = () => { setError(""); loadSystems(api).then((r) => setList(allSystems(r.groups).filter((s) => s.permissions?.length))).catch((e) => setError(e.message)); };
  useEffect(load, []);
  const view = (x) => { setTable(x); try { localStorage.setItem(KEY, x ? "table" : "cards"); } catch { /* only for this visit */ } };

  const find = q.trim().toLowerCase();
  const shown = useMemo(() => (list || []).filter((s) => (!type || typesOf(s).includes(type)) && (!find || `${s.name} ${s.department} ${s.owner || ""}`.toLowerCase().includes(find))), [list, type, find]);
  const byDept = useMemo(() => { const m = new Map(); for (const s of shown) m.set(s.department, [...(m.get(s.department) || []), s]); return [...m]; }, [shown]);
  const columns = useMemo(() => [
    { key: "name", label: "System", show: (s) => <div className="ui-wrap">{s.name}</div> }, { key: "department", label: "Department" }, { key: "format", label: "Type", value: (s) => typesOf(s).join(" + ") }, { key: "status", label: "Status" }, { key: "owner", label: "Owner" },
    { key: "open", label: "Open", fixed: true, show: (s) => <OpenSystem name={s.name} url={s.fileUrl} onOpen={() => onOpen(s)} /> }, { key: "dashboardUrl", label: "Dashboard", fixed: true, show: (s) => (s.dashboardUrl ? <ExtLink href={s.dashboardUrl}>View</ExtLink> : "–") },
  ], [onOpen]);

  if (error) return <ErrorState title="The systems could not be loaded" text={error} onRetry={load} />;
  if (!list) return <Skeleton cards={6} label="Loading systems…" />;
  if (!list.length) return <EmptyState title="No system is switched ON for you yet" text="Ask your Admin to give you access in the Admin Panel." />;
  const count = (x) => list.filter((s) => typesOf(s).includes(x)).length;
  return (
    <div className="ui-stack">
      <div className="ui-tools">
        <SearchBox label="Search system, department or owner" value={q} onChange={setQ} />
        <FilterPills label="Type" value={type} onChange={onType} options={[["", `All ${list.length}`], ...Object.keys(TYPES).filter(count).map((x) => [x, `${x} ${count(x)}`])]} />
        <div className="ui-two" role="group" aria-label="View"><IconButton label="Cards" icon={LayoutGrid} aria-pressed={!table} onClick={() => view(false)} /><IconButton label="Table" icon={Table2} aria-pressed={table} onClick={() => view(true)} /></div>
      </div>
      <ShareAddress t={t} api={api} loggedIn={loggedIn} onLogin={onLogin} />
      {!shown.length ? <EmptyState title={q ? `No system matches "${q}"` : "No system of this type"} />
        : table ? <DataTable keep label="Systems" rows={shown} rowKey={(s) => `${s.name}|${s.department}|${s.fileUrl}`} columns={columns} size={100} />
          : byDept.map(([dept, systems]) => (
            <section key={dept} className="ui-group"><h2>{dept} <span>{systems.length}</span></h2>
              <div className="ui-systems">{systems.map((s, i) => <SystemCard key={`${s.name}-${i}`} name={s.name} dept={s.department} icon={TYPES[type || typesOf(s)[0]]} chips={[[s.status, s.status === "Live" ? "good" : "warn"], [typesOf(s).join(" + ")]]} owner={s.owner} url={s.fileUrl} dashboard={s.dashboardUrl} onOpen={() => onOpen(s)} />)}</div>
            </section>
          ))}
    </div>
  );
}

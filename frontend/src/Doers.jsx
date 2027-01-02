import { useMemo, useState } from "react";
import { DoerName } from "./doerLinks";
import { Avatar } from "./score/parts";
import { Button, Chip, DataTable, ErrorState, FilterPills, SearchBox, Skeleton } from "./ui/kit";

// Score > Doers List: every doer of the sheet, and the switch between Active and Inactive. Admin only, the server checks it too.
const GROUPS = ["All", "Active", "Inactive"];
const groupOf = (d) => (d.status === "Active" || d.status === "Inactive" ? d.status : "No status");

export default function Doers({ doers, error, onRetry, busy, onSet }) {
  const [group, setGroup] = useState("All"), [q, setQ] = useState(""), [dept, setDept] = useState("");
  const all = doers || [], count = (g) => (g === "All" ? all.length : all.filter((d) => groupOf(d) === g).length);
  const depts = useMemo(() => [...new Set(all.map((d) => d.dept.toUpperCase()).filter(Boolean))].sort(), [doers]);
  const s = q.trim().toLowerCase();
  const list = all.filter((d) => (group === "All" || groupOf(d) === group) && (!dept || d.dept.toUpperCase() === dept) && (!s || `${d.name} ${d.dept}`.toLowerCase().includes(s)));

  if (error) return <ErrorState title="The doers could not be loaded" text={error} onRetry={onRetry} />;
  if (!doers) return <Skeleton cards={0} label="Loading the doers…" />;
  return <>
    <div className="ui-tools">
      <FilterPills label="Show" value={group} onChange={setGroup} options={[...GROUPS, ...(count("No status") ? ["No status"] : [])].map((g) => [g, `${g} (${count(g)})`])} />
      <select className="ui-select" aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{depts.map((d) => <option key={d}>{d}</option>)}</select>
      <SearchBox label="Search a doer" value={q} onChange={setQ} />
    </div>
    <DataTable keep label="Doers" rows={list} rowKey="name" start={{ key: "name", down: false }} empty={all.length ? "No doer matches" : "The list is being read from the sheet. Open this page again in a minute."} columns={[
      { key: "name", label: "Doer", show: (d) => <span className="sc-person sc-doer"><Avatar name={d.name} /><span className="sc-name"><DoerName name={d.name} link={d.link || undefined} /><small className="ui-phone">{d.dept}</small>{!d.days && <small>No work in the sheet yet</small>}</span></span> },
      { key: "dept", label: "Department", className: "ui-desk", value: (d) => d.dept || null },
      { key: "status", label: "Status", show: (d) => <Chip tone={d.status === "Active" ? "good" : ""}>{d.status}</Chip> },
      { key: "set", label: "Change", fixed: true, show: (d) => { const next = d.status === "Active" ? "Inactive" : "Active"; return <Button disabled={!!busy} onClick={() => onSet(d.name, next)} aria-label={`Make ${d.name} ${next}`}>{busy === d.name ? "Saving…" : `Make ${next}`}</Button>; } },
      { key: "by", label: "Status comes from", value: (d) => d.by || "Google Sheet", show: (d) => (d.by ? `${d.by}, ${new Date(d.at).toLocaleDateString("en-GB")} (sheet: ${d.sheet})` : "Google Sheet") },
    ]} />
    <p className="sc-foot">Showing {list.length} of {all.length} doers. A change here does not change the Google Sheet. A new doer comes from the EMPLOYEE LIST tab with the next sync.</p>
  </>;
}

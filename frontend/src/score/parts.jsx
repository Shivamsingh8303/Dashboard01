// The small parts of the score pages.
import { ChevronDown, ChevronRight, Crown } from "lucide-react";
import { DoerName } from "../doerLinks";
import { CountUp, Score } from "../motion";
import { Chip, DataTable, NumberCard } from "../ui/kit";
import { PAGE_COLOURS } from "../ui/tokens";
import { lateShare, scoreTone, scoreWord } from "./scoreMath";
import "./score.css";

const HUES = ["score", "fms", "home", "correction", "connectors", "erp"].map((k) => PAGE_COLOURS[k]);
export const number = (n) => n.toLocaleString("en-US");
export const two = (n) => (n == null ? "–" : Number(n).toFixed(2));
export const one = (n) => (n == null ? "–" : `${n.toFixed(1)}%`);
export const Avatar = ({ name, size }) => <span className={`sc-face ${size || ""}`} aria-hidden="true" style={{ background: HUES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length] }}>{name.charAt(0).toUpperCase()}</span>;
export const ScoreChip = ({ value }) => (value == null ? <span className="sc-none" title="No planned work, no score">–</span> : <Chip tone={scoreTone(value)}><Score value={value.toFixed(2)} /></Chip>);

// Active or Inactive. `onSet` is there for an Admin only: then it is a button.
export function Status({ row, busy, onSet }) {
  const look = <Chip tone={row.active === "Active" ? "good" : ""}>{busy === row.name ? "Saving…" : row.active}</Chip>;
  if (!onSet) return look;
  const next = row.active === "Active" ? "Inactive" : "Active";
  return <button type="button" className="sc-status" disabled={!!busy} onClick={(e) => { e.stopPropagation(); onSet(row.name, next); }} title={`Make ${next}`} aria-label={`${row.name} is ${row.active}. Make ${next}`}>{look}<ChevronDown size={14} aria-hidden="true" /></button>;
}

// Rank and avatar open the details, the name opens the person's own Google Sheet.
export const Person = ({ row, rank, onOpen, open, under = row.dept }) => (
  <span className="sc-person">
    {onOpen ? <button type="button" className="sc-rank" aria-pressed={!!open} onClick={(e) => { e.stopPropagation(); onOpen(row); }} aria-label={`${rank ? `Rank ${rank}: ` : ""}show the details of ${row.name}`}><b>{rank ?? "–"}</b><Avatar name={row.name} /></button>
      : <span className="sc-rank"><b>{rank ?? "–"}</b><Avatar name={row.name} /></span>}
    <span className={`sc-name${under ? "" : " only"}`}><DoerName name={row.name} link={row.link} />{under && <small>{under}</small>}</span>
  </span>
);

// The columns of every table of people, always in the same order and with the same names.
export const personColumns = ({ rankOf, onOpen, selected, onSet, busy, dept = true, status = true }) => [
  { key: "name", label: "Employee", own: true, className: dept ? "sc-both" : "", show: (r, i) => <Person row={r} rank={rankOf ? rankOf(r) : r.score == null ? null : i + 1} onOpen={onOpen} open={selected === r.name} under={r.dept} /> },
  ...(dept ? [{ key: "dept", label: "Department", className: "ui-desk" }] : []),
  { key: "score", label: "Score", align: "right", show: (r) => <ScoreChip value={r.score} /> },
  ...[["planned", "Planned"], ["actual", "Actual"], ["onTime", "On time"], ["late", "Late"], ["pending", "Pending"]].map(([key, label]) => ({ key, label, align: "right", show: (r) => number(r[key]) })),
  { key: "lateShare", label: "Late share", align: "right", value: lateShare, show: (r) => one(lateShare(r)) },
  ...(status ? [{ key: "active", label: "Status", show: (r) => <Status row={r} busy={busy} onSet={onSet} /> }] : []),
];
export const PeopleTable = ({ label, rows, columns, ...p }) => <DataTable keep label={label} rows={rows} rowKey="name" columns={columns} {...p} />;

// The four numbers above every score page. They hold all eight totals.
export function Totals({ kpis, onPeople }) {
  const done = Number(kpis.completion), has = kpis.planned > 0;
  return (
    <div className="sc-cards" role="group" aria-label="Overview">
      <NumberCard label="Average score" value={has ? kpis.avg : "–"} tone="accent" share={has ? Math.max(0, 100 + Number(kpis.avg)) : 0} note={has ? <>{scoreWord(Number(kpis.avg))}. 0 is the best score.</> : "No planned work here"} />
      <NumberCard label="Completion rate" value={has ? `${kpis.completion}%` : "–"} tone="good" share={done} note={`${number(kpis.actual)} of ${number(kpis.planned)} activities completed`} />
      <NumberCard label="Pending activities" value={number(kpis.pending)} tone={kpis.pending > 0 ? "bad" : "good"} share={has ? (kpis.pending / kpis.planned) * 100 : 0} note="Work up to today" />
      <NumberCard label="Employees" value={number(kpis.total)} note={`${number(kpis.active)} active, ${number(kpis.inactive)} inactive`} share={kpis.total ? (kpis.active / kpis.total) * 100 : 0} onClick={onPeople} />
    </div>
  );
}

// The first three. The list has to be in order already.
export const Podium = ({ list, onOpen, low, under = (r) => r.dept }) => (
  <ol className={`sc-podium${low ? " low" : ""}`}>{list.slice(0, 3).map((r, i) => (
    <li key={r.name + r.dept} className={`p${i + 1}`}>
      {!i && !low && <Crown size={24} className="sc-crown" aria-hidden="true" />}<Avatar name={r.name} size="big" />
      {onOpen ? <button type="button" onClick={() => onOpen(r)} title={`Details of ${r.name}`}>{r.name}</button> : <strong>{r.name}</strong>}
      <small>{under(r)}</small><ScoreChip value={r.score} /><div aria-hidden="true">{i + 1}</div>
    </li>
  ))}</ol>
);
export const Note = ({ children }) => <p className="sc-note">{children}</p>;
export const Open = ({ children, ...p }) => <button type="button" className="sc-open" {...p}><span>{children}</span><ChevronRight size={18} aria-hidden="true" /></button>;
export { CountUp };

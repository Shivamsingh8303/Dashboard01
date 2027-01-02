// The pages of the group "Score". All of them draw the same totals (kpi.js) for the same filters.
import { useEffect, useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis, ResponsiveContainer } from "recharts";
import { CircleHelp, Layers, TrendingDown, TrendingUp } from "lucide-react";
import DepartmentSystems from "../DepartmentSystems";
import DoerReport from "../DoerReport";
import { Confetti, SlideRows, chartMotion } from "../motion";
import { Button, Card, DataTable, EmptyState, FilterPills, NumberCard, SidePanel } from "../ui/kit";
import PersonPanel from "./PersonPanel";
import { Avatar, Note, PeopleTable, Podium, ScoreChip, number, one, personColumns, two } from "./parts";
import { QUICK, scoreTone } from "./scoreMath";

function useWide(px) { // is there room for a panel beside the table?
  const query = `(min-width:${px}px)`, [wide, setWide] = useState(() => matchMedia(query).matches);
  useEffect(() => { const m = matchMedia(query), f = () => setWide(m.matches); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, [query]);
  return wide;
}
// A table of people with the details of the chosen one: beside it on a desktop, from the side on a phone.
function People({ label, rows, actions = {}, status, empty, ...p }) {
  const wide = useWide(1240), [name, setName] = useState(null), row = rows.find((r) => r.name === name), pick = (r) => setName(r.name === name ? null : r.name);
  const ranks = useMemo(() => new Map([...rows].filter((r) => r.score != null).sort((a, b) => b.score - a.score).map((r, i) => [r.name, i + 1])), [rows]);
  const columns = personColumns({ rankOf: (r) => ranks.get(r.name), onOpen: pick, selected: name, dept: !(wide && row), ...status });
  return (
    <div className={`sc-people${wide && row ? " open" : ""}`}>
      <PeopleTable label={label} rows={rows} columns={columns} selected={name} onSelect={pick} empty={empty} {...p} />
      {row && (wide ? <aside className="ui-card sc-panel" aria-label={`Details of ${row.name}`} key={row.name}><PersonPanel row={row} {...actions} onClose={() => setName(null)} /></aside>
        : <SidePanel title="Employee details" onClose={() => setName(null)}>{(close) => <PersonPanel row={row} onReport={actions.onReport && ((r) => { close(); actions.onReport(r); })} onWhy={actions.onWhy && ((r) => { close(); actions.onWhy(r); })} onTasks={actions.onTasks && ((r) => { close(); actions.onTasks(r); })} />}</SidePanel>)}
    </div>
  );
}
const Foot = ({ children }) => <p className="sc-foot">{children}</p>;

export function EmployeePage({ rows, total, quick, setQuick, sort, onSort, datesOf, api, status, openCase }) {
  const [report, setReport] = useState(null);
  return <>
    <div className="sc-head"><h2>{quick === "all" ? `${number(total)} ${total === 1 ? "employee" : "employees"}` : `${number(rows.length)} of ${number(total)} employees`}</h2><FilterPills label="Show" value={quick} onChange={setQuick} options={QUICK} /></div>
    <People label="Employee performance" rows={rows} sort={sort} onSort={onSort} status={status} actions={{ onReport: setReport, onWhy: (r) => openCase(r, "why"), onTasks: (r) => openCase(r, "tasks") }}
      empty="No employees match your filters" />
    <Foot>Click a rank to see how the score is made. Click a name to open the employee’s own sheet.</Foot>
    {report && <SidePanel wide title={`Work of ${report.name}`} text={report.dept} onClose={() => setReport(null)}><DoerReport row={report} {...datesOf(report.name)} api={api} /></SidePanel>}
  </>;
}

const axis = { stroke: "var(--ui-muted)", fontSize: 12 }, tip = { contentStyle: { background: "var(--ui-card)", border: "1px solid var(--ui-line)", borderRadius: 10, color: "var(--ui-text)" } };
const toneColour = { good: "var(--ui-ontime)", warn: "var(--ui-late)", poor: "var(--ui-pending)", "": "var(--ui-track)" };

export function DepartmentPage({ depts, people, api, openCase }) {
  const [open, setOpen] = useState(null), [all, setAll] = useState(false), dept = depts.find((d) => d.dept === open);
  const mine = useMemo(() => people.filter((p) => p.dept === open).sort((a, b) => (a.score == null) - (b.score == null) || b.score - a.score), [people, open]);
  const rank = useMemo(() => new Map(depts.filter((d) => d.avg != null).map((d, i) => [d.dept, i + 1])), [depts]);
  const columns = [
    { key: "dept", label: "Department", show: (d) => <><span className="sc-place">{rank.get(d.dept) ?? "–"}</span>{d.dept || "No department"}</> },
    { key: "avg", label: "Score", align: "right", show: (d) => <ScoreChip value={d.avg} /> },
    ...[["planned", "Planned"], ["actual", "Actual"], ["onTime", "On time"], ["late", "Late"], ["pending", "Pending"]].map(([key, label]) => ({ key, label, align: "right", show: (d) => number(d[key]) })),
    ...[["completion", "Completion"], ["onTimePct", "On time of done"], ["latePct", "Late of done"]].map(([key, label]) => ({ key, label, align: "right", show: (d) => one(d[key]) })),
    { key: "count", label: "Records", align: "right", show: (d) => number(d.count) },
  ];
  return <>
    <div className="sc-head"><h2>{depts.length} {depts.length === 1 ? "department" : "departments"}</h2><Button icon={Layers} onClick={() => setAll(true)}>All systems</Button></div>
    <DataTable keep label="Department score" rows={depts} rowKey="dept" columns={columns} start={{ key: "avg", down: true }} selected={open} onSelect={(d) => setOpen(d.dept)} empty="No department matches your filters" />
    <Foot>Click a department to see its employees and its rolled-out systems.</Foot>
    {depts.length > 0 && <div className="sc-two">
      <Card title="Score by department"><ResponsiveContainer width="100%" height={Math.max(260, depts.length * 32)}><BarChart data={depts} layout="vertical" margin={{ left: 6, right: 16 }}><CartesianGrid stroke="var(--ui-line)" horizontal={false} /><XAxis type="number" {...axis} /><YAxis type="category" dataKey="dept" {...axis} width={112} interval={0} /><Tooltip {...tip} cursor={{ fill: "var(--ui-soft)" }} itemStyle={{ color: "var(--ui-text)" }} /><Bar dataKey="avg" name="Score" radius={4} {...chartMotion()}>{depts.map((d) => <Cell key={d.dept} fill={toneColour[scoreTone(d.avg)]} />)}</Bar></BarChart></ResponsiveContainer></Card>
      <Card title="Completion by department"><ul className="sc-bars">{[...depts].sort((a, b) => b.completion - a.completion).map((d) => <li key={d.dept}><span>{d.dept}</span><b>{one(d.completion)}</b><i><i style={{ width: `${d.completion}%` }} /></i></li>)}</ul></Card>
    </div>}
    {dept && <SidePanel wide title={dept.dept} text={`${mine.length} ${mine.length === 1 ? "employee" : "employees"}, ${number(dept.planned)} planned activities`} onClose={() => setOpen(null)}>{(close) => <div className="sc-stack">
      <div className="sc-cards"><NumberCard label="Score" value={two(dept.avg)} tone="accent" /><NumberCard label="Completion" value={one(dept.completion)} tone="good" share={dept.completion} /><NumberCard label="Pending" value={number(dept.pending)} tone={dept.pending > 0 ? "bad" : "good"} /></div>
      <h3>Employees</h3><PeopleTable label={`Employees of ${dept.dept}`} rows={mine} columns={personColumns({ dept: false, onOpen: (r) => { close(); openCase(r, "why"); } })} />
      <h3>Rolled-out systems</h3><DepartmentSystems dept={dept.dept} api={api} />
    </div>}</SidePanel>}
    {all && <SidePanel wide title="All systems" text="The rolled-out systems of every department" onClose={() => setAll(false)}><DepartmentSystems all api={api} /></SidePanel>}
  </>;
}

export function ScorerPage({ top, list, openCase }) {
  const rows = useMemo(() => list.map((r) => ({ ...r, place: r.dept })), [list]), open = (r) => openCase(r, "why");
  if (!rows.length) return <EmptyState title="No data for these filters" text="Choose other dates or departments." />;
  return <>
    <Card title={top ? "The three best" : "The three lowest"} side={<span className="sc-note">One person from each department</span>}><Podium list={rows} low={!top} onOpen={open} /></Card>
    <DataTable keep label={top ? "Highest scorer of each department" : "Lowest scorer of each department"} rows={rows} rowKey="place" columns={personColumns({ onOpen: open, status: false })} start={{ key: "score", down: top }} />
    <Foot>{rows.length} departments. People without planned work are left out. Use Export to save this list.</Foot>
  </>;
}

function Trend({ title, data, x, k = "score", name = "Score", t, side }) {
  const rows = data.filter((d) => d[k] != null);
  return (
    <Card title={title} side={side}>{rows.length < 1 ? <Note>No planned work in these dates.</Note> : <div role="img" aria-label={`${title}: ${rows.slice(-12).map((d) => `${d[x]} ${d[k]}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height={280}><AreaChart data={rows} margin={{ left: -8, right: 12, top: 8 }}><defs><linearGradient id="sc-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={t.primary} stopOpacity=".3" /><stop offset="1" stopColor={t.primary} stopOpacity="0" /></linearGradient></defs><CartesianGrid stroke="var(--ui-line)" vertical={false} /><XAxis dataKey={x} {...axis} /><YAxis {...axis} domain={["auto", "auto"]} /><Tooltip {...tip} /><Area type="monotone" dataKey={k} name={name} stroke={t.primary} strokeWidth={3} fill="url(#sc-fill)" baseValue="dataMin" dot={{ r: rows.length > 24 ? 0 : 4, fill: t.primary, strokeWidth: 0 }} {...chartMotion()} /></AreaChart></ResponsiveContainer></div>}</Card>
  );
}
const Change = ({ value, text }) => (value == null ? "–" : <span className={`sc-change ${value >= 0 ? "up" : "down"}`}>{value >= 0 ? <TrendingUp size={15} aria-label="Up" /> : <TrendingDown size={15} aria-label="Down" />}{text}</span>);

const VIEWS = [["doer", "Employee"], ["dept", "Department"], ["week", "Week"], ["month", "Month"], ["year", "Year"]];
export function MonthlyPage({ months, groups, view, setView, t }) {
  const rows = useMemo(() => months.map((m, i) => { const was = i ? months[i - 1].score : m.score; return { ...m, at: m.y * 12 + m.mo, change: m.score != null && was != null ? +(m.score - was).toFixed(1) : null }; }), [months]);
  const ranked = useMemo(() => new Map(groups.filter((g) => g.score != null).map((g, i) => [g.label, i + 1])), [groups]);
  return <>
    <Trend title="Score by month" data={months} x="month" t={t} />
    <h2 className="sc-title">{months.length} {months.length === 1 ? "month" : "months"}</h2>
    <DataTable keep label="Months" rows={rows} rowKey="key" start={{ key: "at", down: false }} empty="No month in these dates" columns={[
      { key: "at", label: "Month", show: (m) => <strong>{m.month}</strong> }, { key: "score", label: "Score", align: "right", show: (m) => <ScoreChip value={m.score} /> }, { key: "activities", label: "Activities done", align: "right", show: (m) => number(m.activities) },
      { key: "completion", label: "Completion", align: "right", show: (m) => one(m.completion) }, { key: "change", label: "Change", align: "right", show: (m) => <Change value={m.change} text={m.change == null ? "" : Math.abs(m.change)} /> }]} />
    <div className="sc-head"><h2>Scoring view</h2><FilterPills label="Group the scores by" value={view} onChange={setView} options={VIEWS} /></div>
    <DataTable keep key={view} label={`Scores by ${view}`} rows={groups} rowKey="label" start={{ key: "score", down: true }} empty="No data for this view" columns={[
      { key: "label", label: VIEWS.find(([k]) => k === view)[1], show: (g) => <><span className="sc-place">{ranked.get(g.label) ?? "–"}</span><strong>{g.label}</strong></> }, { key: "score", label: "Score", align: "right", show: (g) => <ScoreChip value={g.score} /> },
      ...[["planned", "Planned"], ["actual", "Completed"], ["pending", "Pending"]].map(([key, label]) => ({ key, label, align: "right", show: (g) => number(g[key]) })), { key: "completion", label: "Completion", align: "right", show: (g) => one(g.completion) }]} />
  </>;
}

export function YearlyPage({ years, year, setYear, people, t }) {
  const rows = useMemo(() => years.map((y, i) => ({ ...y, growth: i && years[i - 1].activities ? +(((y.activities - years[i - 1].activities) / years[i - 1].activities) * 100).toFixed(1) : null })), [years]);
  return <>
    <Trend title="Score by year" data={years} x="year" t={t} />
    <h2 className="sc-title">{years.length} {years.length === 1 ? "year" : "years"}</h2>
    <DataTable keep label="Years" rows={rows} rowKey="year" start={{ key: "year", down: false }} selected={String(year)} onSelect={(y) => setYear(y.year)} empty="No year in these dates" columns={[
      { key: "year", label: "Year" }, { key: "score", label: "Score", align: "right", show: (y) => <ScoreChip value={y.score} /> }, { key: "productivity", label: "Productivity", align: "right", show: (y) => one(y.productivity) },
      { key: "activities", label: "Activities done", align: "right", show: (y) => number(y.activities) }, { key: "growth", label: "Change in activities", align: "right", show: (y) => <Change value={y.growth} text={y.growth == null ? "" : `${Math.abs(y.growth)}%`} /> }]} />
    <div className="sc-head"><h2>Employees in {year || "–"} ({people.length})</h2><FilterPills label="Year" value={String(year)} onChange={setYear} options={years.map((y) => String(y.year))} /></div>
    <People label={`Employees in ${year}`} rows={people} start={{ key: "score", down: true }} empty="No employees in this year" />
  </>;
}

export function SummaryPage({ rows, sort, onSort, months, t }) {
  const chip = (key, label) => ({ key, label, align: "right", show: (r) => <ScoreChip value={r[key]} /> });
  const known = (r) => r.yearly != null || r.monthly != null || r.weekly != null;
  return <>
    <Trend title="Score by month" data={months} x="month" t={t} />
    <h2 className="sc-title">{number(rows.length)} employees</h2>
    <PeopleTable label="Score summary" rows={rows} sort={sort} onSort={onSort} empty="No employees match your filters" columns={[personColumns({ rankOf: () => null })[0], { key: "dept", label: "Department", className: "ui-desk" }, chip("weekly", "Week"), chip("monthly", "Month"), chip("yearly", "Year")].map((c) => (c.key === "name" ? { ...c, show: (r, i) => personColumns({ rankOf: () => (known(r) ? i + 1 : null) })[0].show(r, i) } : c))} />
    <Foot>Week, month and year are the latest ones that each employee has work in.</Foot>
  </>;
}

export function BoardPage({ top, bottom, openCase, leader, leaderSeen, t }) {
  const line = (r, i) => (
    <li key={r.name} data-slide={r.name}><span className="sc-place">{i + 1}{!i && leader === r.id && <Confetti go onDone={leaderSeen} colors={[t.primary, t.success, t.warning, t.danger]} />}</span><Avatar name={r.name} />
      <span className="sc-name"><button type="button" onClick={() => openCase(r, "tasks")} title={`Pending tasks of ${r.name}`}>{r.name}</button><small>{r.dept}</small></span>
      <button type="button" className="ui-icon-btn" onClick={() => openCase(r, "why")} title="Why this score?" aria-label={`Why is the score of ${r.name} ${r.score}?`}><CircleHelp size={19} aria-hidden="true" /></button><ScoreChip value={r.score} /></li>
  );
  const list = (rows) => <SlideRows as="ol" className="sc-list" order={rows.map((r) => r.name).join("|")}>{rows.map(line)}</SlideRows>;
  if (!top.length) return <EmptyState title="Nobody has planned work here" text="Choose other dates or departments." />;
  return <>
    <Card title="The three best"><Podium list={top} onOpen={(r) => openCase(r, "why")} /></Card>
    <div className="sc-two"><Card title="Top 10">{list(top)}</Card><Card title="Bottom 10">{list(bottom)}</Card></div>
    <Foot>People without planned work are left out. Click a name for the pending tasks, and the question mark for the reason of the score.</Foot>
  </>;
}

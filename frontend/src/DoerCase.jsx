// Leaderboard -> one doer opened: why the score is what it is, and the single tasks that are still pending.
// Data: POST /getDoerReport (work by sheet) and POST /getPendingTasks (the tasks), both read-only from the doer's own sheet.
import { useEffect, useRef, useState } from "react";
import { ListTodo } from "lucide-react";
import { ExtLink } from "./DepartmentSystems";
import { ScoreChip } from "./score/parts";
import { Button, Chip, FilterPills, SidePanel, Skeleton } from "./ui/kit";

const TABS = [["why", "Why this score"], ["tasks", "Pending tasks"]];
const day = (d) => (d ? d.split("-").reverse().join("/") : "");
const int = (n) => (Math.round(n * 100) / 100).toLocaleString("en-IN");
const many = (n, word) => `${int(n)} ${word}${n === 1 ? "" : "s"}`;
const points = (n) => `${n < 0.005 ? "" : "−"}${n.toFixed(2)}`;
const todayIst = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

function useAnswer(api, fn, args, on) {
  const [state, setState] = useState({}), [again, setAgain] = useState(0), key = JSON.stringify(args);
  useEffect(() => {
    if (!on) return;
    let gone = false;
    setState({});
    api(fn, args).then((r) => { if (!gone) setState(r?.ok ? { data: r } : { error: r?.error || "Could not load this." }); });
    return () => { gone = true; };
  }, [fn, key, on, again]);
  return { ...state, retry: () => setAgain(again + 1) };
}

// `open`: { row, tab, from, to } or null.
export default function DoerCase({ open, setOpen, api }) {
  if (!open) return null;
  const { row, from, to } = open;
  return <SidePanel key={row.name} title={row.name} text={<>{row.dept}{from && <>, {from === to ? day(from) : `${day(from)} to ${day(to)}`}</>} <ScoreChip value={row.score} /></>} onClose={() => setOpen(null)}><Case {...{ open, setOpen, api }} /></SidePanel>;
}

function Case({ open, setOpen, api }) {
  const { row, tab, from, to } = open, [whole, setWhole] = useState(false), seen = useRef({});
  seen.current[tab] = true; // a tab is loaded when it is first opened
  const report = useAnswer(api, "getDoerReport", { name: row.name, from, to }, true);
  const tasks = useAnswer(api, "getPendingTasks", whole ? { name: row.name, to: todayIst() } : { name: row.name, from, to }, !!seen.current.tasks);
  const url = report.data?.url || tasks.data?.url;
  return <div className="sc-case">
    <FilterPills label="Show" value={tab} onChange={(id) => setOpen({ ...open, tab: id })} options={TABS} />
    {tab === "why" ? <Why {...{ row, to, report, show: () => setOpen({ ...open, tab: "tasks" }) }} /> : <Tasks {...{ row, tasks, whole, setWhole }} />}
    {url && <p className="sc-note"><ExtLink href={url} bold>Open the doer’s sheet</ExtLink></p>}
  </div>;
}

const Failed = ({ call }) => <div role="alert" className="sc-note bad">{call.error} <Button onClick={call.retry}>Try again</Button></div>;

function Why({ row, to, report, show }) {
  const open = Math.max(0, row.planned - row.onTime - row.late), lostOpen = (open / row.planned) * 100, lostLate = (row.late / 2 / row.planned) * 100;
  const planned = report.data?.total.planned, byName = new Map();
  for (const s of report.data?.sheets || []) {
    const k = s.name || "(no name in the sheet)", x = byName.get(k) || { name: k, pending: 0, late: 0 };
    x.pending += Math.max(0, s.pending); x.late += s.late; byName.set(k, x);
  }
  const list = [...byName.values()].map((x) => ({ ...x, lost: planned ? ((x.pending + x.late / 2) / planned) * 100 : 0 })).filter((x) => x.lost > 0).sort((a, b) => b.lost - a.lost), most = list[0]?.lost;
  const line = (label, detail, lost, tone) => <div className="sc-lost"><div><strong>{label}</strong><small>{detail}</small></div><b className={lost ? tone : ""}>{points(lost)}</b></div>;
  return <>
    <p>
      {!open && !row.late ? `All ${many(row.planned, "planned task")} were done on time, so no points were lost.`
        : `${many(row.planned, "task")} planned: ${int(row.onTime)} done on time, ${int(row.late)} done late, ${int(open)} not done. ${lostOpen >= lostLate ? "Most points were lost on work that is not done." : "Most points were lost on work that was done late."}`}
    </p>
    {line("Not done", `${int(open)} of ${int(row.planned)} tasks, each costs its full points`, lostOpen, "bad")}
    {line("Done late", `${int(row.late)} of ${int(row.planned)} tasks, each costs half its points`, lostLate, "warn")}
    {row.planned < 5 && <p className="sc-note">Only {many(row.planned, "task")} planned in these dates, so one task changes the score by {(100 / row.planned).toFixed(0)} points.</p>}
    {open > 0 && to >= todayIst() && <p className="sc-note">Work planned for today counts as not done until its Actual date is written in the sheet.</p>}
    <h3>Which work lost the points</h3>
    {report.error ? <Failed call={report} /> : !report.data ? <Skeleton cards={0} label="Reading the doer’s sheet…" />
      : !list.length ? <p className="sc-note">{open || row.late ? "The doer's own sheet shows no pending or late work in these dates now. The score above is from the last sync." : "No pending or late work in these dates."}</p>
      : list.slice(0, 10).map((x) => (
        <div key={x.name} className="sc-loss"><span><strong>{x.name}</strong> {[x.pending && `${int(x.pending)} pending`, x.late && `${int(x.late)} late`].filter(Boolean).join(", ")}</span><b>{points(x.lost)}</b><i aria-hidden="true"><i className={x.pending >= x.late / 2 ? "pending" : "late"} style={{ width: `${Math.max(2, (x.lost / most) * 100)}%` }} /></i></div>
      ))}
    {list.length > 10 && <p className="sc-note">And {many(list.length - 10, "more sheet")} with smaller losses.</p>}
    {report.data && Math.abs(report.data.total.planned - row.planned) > 0.01 && <p className="sc-note">The doer's sheet now has {int(report.data.total.planned)} planned tasks for these dates; the score above is from the last sync with {int(row.planned)}.</p>}
    {open > 0 && <Button icon={ListTodo} onClick={show}>See the pending tasks</Button>}
  </>;
}

function Tasks({ row, tasks, whole, setWhole }) {
  const data = tasks.data, groups = new Map(), counted = Math.max(0, row.planned - row.onTime - row.late);
  for (const x of data?.tasks || []) { if (!groups.has(x.system)) groups.set(x.system, []); groups.get(x.system).push(x); }
  return <>
    <FilterPills label="Dates" value={whole} onChange={setWhole} options={[[false, "In these dates"], [true, "All until today"]]} />
    {tasks.error ? <Failed call={tasks} /> : !data ? <Skeleton cards={0} label="Finding the pending tasks…" /> : <>
      <p role="status" className="sc-total">{data.total ? `${many(data.total, "task")} pending` : "No pending tasks"}{!data.total && !whole && " in these dates"}</p>
      {!whole && Math.abs(counted - data.total) > 0.01 && <p className="sc-note">The score above counts {int(counted)} not done. It is from the last sync; this list is the doer's sheet as it is now.</p>}
      {data.busy && <p className="sc-note">Google was busy, so some task names are missing. <Button onClick={tasks.retry}>Try again</Button></p>}
      {[...groups].sort((a, b) => b[1].length - a[1].length).map(([system, list]) => <Group key={system} {...{ system, list }} />)}
      {data.total > data.tasks.length && <p className="sc-note">The {int(data.tasks.length)} oldest of {int(data.total)} tasks are shown.</p>}
      {data.unread.length > 0 && <p className="sc-note">Single tasks cannot be listed for: {data.unread.join(", ")}.</p>}
    </>}
  </>;
}

function Group({ system, list }) {
  const [all, setAll] = useState(false), shown = all ? list : list.slice(0, 6);
  return (
    <section className="sc-tasks">
      <h3>{system} <small>({int(list.length)})</small></h3>
      <ul>{shown.map((x, i) => (
        <li key={i}><div><span>{x.task || (x.hidden ? "Task (log in to read it)" : x.row ? `Row ${x.row} of the sheet` : "Task")}</span><small>Plan date {day(x.planned)}</small></div>
          <Chip tone={x.days ? "poor" : "warn"}>{x.days ? many(x.days, "day") + " late" : "Due today"}</Chip>{x.url && <ExtLink href={x.url}>{x.row ? "Open row" : "Open sheet"}</ExtLink>}</li>
      ))}</ul>
      {list.length > 6 && <Button onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Show fewer" : `Show all ${int(list.length)}`}</Button>}
    </section>
  );
}

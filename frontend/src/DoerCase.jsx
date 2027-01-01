// Leaderboard -> one doer opened: why the score is what it is, and the single tasks that are still pending.
// Data: POST /getDoerReport (work by sheet) and POST /getPendingTasks (the tasks), both read-only from the doer's own sheet.
import { useEffect, useRef, useState } from "react";
import { CircleHelp, ListTodo, X } from "lucide-react";
import { Bones, Reveal } from "./motion";
import { ExtLink } from "./DepartmentSystems";

const TABS = [["why", "Why this score", CircleHelp], ["tasks", "Pending tasks", ListTodo]];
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

// `open`: { row, tab, from, to } or null. `tone(score)`: the colours of a score.
export default function DoerCase({ open, setOpen, api, t, tone, guest }) {
  const close = useRef(null), close_ = () => setOpen(null), name = open?.row.name;
  useEffect(() => {
    if (!name) return;
    const back = document.activeElement, esc = (e) => { if (e.key === "Escape") close_(); };
    close.current?.focus(); addEventListener("keydown", esc);
    return () => { removeEventListener("keydown", esc); back?.focus?.({ preventScroll: true }); };
  }, [name]);
  return (
    <Reveal open={!!open}>{open && (
      <div className="lk-modal-backdrop" onClick={close_} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", padding: 20 }}>
        <div className="lk-admin-modal" role="dialog" aria-modal="true" aria-label={`${name}: score and pending tasks`} onClick={(e) => e.stopPropagation()}
          style={{ width: "100%", maxWidth: 680, maxHeight: "86dvh", overflowY: "auto", boxSizing: "border-box", background: t.card, color: t.text, borderRadius: 16, padding: 20 }}>
          <Case key={name} {...{ open, setOpen, api, t, tone, guest, close }} />
        </div>
      </div>
    )}</Reveal>
  );
}

function Case({ open, setOpen, api, t, tone, guest, close }) {
  const { row, tab, from, to } = open, [whole, setWhole] = useState(false), seen = useRef({});
  seen.current[tab] = true; // a tab is loaded when it is first opened
  const report = useAnswer(api, "getDoerReport", { name: row.name, from, to }, true);
  const tasks = useAnswer(api, "getPendingTasks", whole ? { name: row.name, to: todayIst() } : { name: row.name, from, to }, !!seen.current.tasks);
  const pill = (on) => ({ display: "inline-flex", alignItems: "center", gap: 7, minHeight: 40, padding: "8px 15px", borderRadius: 22, border: `1px solid ${on ? t.primary : t.border}`, background: on ? `${t.primary}14` : t.card, color: on ? t.primary : t.text, fontSize: 13, fontWeight: on ? 600 : 500, fontFamily: "inherit", cursor: "pointer" });
  const ui = { t, pill, link: { background: "none", border: "none", padding: "8px 0", color: t.primary, fontWeight: 600, fontSize: 13, fontFamily: "inherit", cursor: "pointer" }, note: { margin: "10px 0 0", fontSize: 12.5, lineHeight: 1.55, color: t.sub } };
  const url = report.data?.url || tasks.data?.url;
  return <>
    <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600, overflowWrap: "anywhere" }}>{row.name}</h3>
        <div style={{ fontSize: 12.5, color: t.sub, marginTop: 3 }}>{row.dept}{from && <>, {from === to ? day(from) : `${day(from)} to ${day(to)}`}</>}</div>
      </div>
      <span style={{ ...tone(row.score), padding: "6px 12px", borderRadius: 20, fontWeight: 700, fontSize: 15 }}>{row.score}</span>
      <button ref={close} onClick={() => setOpen(null)} aria-label="Close" style={{ ...pill(false), width: 40, padding: 0, justifyContent: "center", borderRadius: "50%" }}><X size={17} /></button>
    </div>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "14px 0 16px" }}>
      {TABS.map(([id, label, Icon]) => <button key={id} aria-pressed={tab === id} onClick={() => setOpen({ ...open, tab: id })} style={pill(tab === id)}><Icon size={15} aria-hidden="true" />{label}</button>)}
    </div>
    {tab === "why" ? <Why {...{ row, to, report, ui, show: () => setOpen({ ...open, tab: "tasks" }) }} /> : <Tasks {...{ row, tasks, ui, guest, whole, setWhole }} />}
    {url && <div style={{ marginTop: 16, paddingTop: 12, borderTop: `1px solid ${t.border}`, fontSize: 13 }}><ExtLink href={url} t={t}>Open the doer's sheet</ExtLink></div>}
  </>;
}

const Failed = ({ call, ui }) => <div role="alert" style={{ fontSize: 13, color: ui.t.danger }}>{call.error} <button onClick={call.retry} style={ui.link}>Try again</button></div>;

function Why({ row, to, report, ui, show }) {
  const { t } = ui, open = Math.max(0, row.planned - row.onTime - row.late), lostOpen = (open / row.planned) * 100, lostLate = (row.late / 2 / row.planned) * 100;
  const planned = report.data?.total.planned, byName = new Map();
  for (const s of report.data?.sheets || []) {
    const k = s.name || "(no name in the sheet)", x = byName.get(k) || { name: k, pending: 0, late: 0 };
    x.pending += Math.max(0, s.pending); x.late += s.late; byName.set(k, x);
  }
  const list = [...byName.values()].map((x) => ({ ...x, lost: planned ? ((x.pending + x.late / 2) / planned) * 100 : 0 })).filter((x) => x.lost > 0).sort((a, b) => b.lost - a.lost), most = list[0]?.lost;
  const line = (label, detail, lost, color) => (
    <div style={{ display: "flex", alignItems: "baseline", gap: 12, padding: "10px 0", borderTop: `1px solid ${t.border}` }}>
      <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600, fontSize: 13.5 }}>{label}</div><div style={{ fontSize: 12.5, color: t.sub, marginTop: 2 }}>{detail}</div></div>
      <b style={{ fontSize: 14, whiteSpace: "nowrap", color: lost ? color : t.sub }}>{points(lost)}</b>
    </div>
  );
  return <>
    <p style={{ margin: "0 0 12px", fontSize: 14, lineHeight: 1.55 }}>
      {!open && !row.late ? `All ${many(row.planned, "planned task")} were done on time, so no points were lost.`
        : `${many(row.planned, "task")} planned: ${int(row.onTime)} done on time, ${int(row.late)} done late, ${int(open)} not done. ${lostOpen >= lostLate ? "Most points were lost on work that is not done." : "Most points were lost on work that was done late."}`}
    </p>
    {line("Not done", `${int(open)} of ${int(row.planned)} tasks, each costs its full points`, lostOpen, t.danger)}
    {line("Done late", `${int(row.late)} of ${int(row.planned)} tasks, each costs half its points`, lostLate, t.warnText)}
    {row.planned < 5 && <p style={ui.note}>Only {many(row.planned, "task")} planned in these dates, so one task changes the score by {(100 / row.planned).toFixed(0)} points.</p>}
    {open > 0 && to >= todayIst() && <p style={ui.note}>Work planned for today counts as not done until its Actual date is written in the sheet.</p>}
    <h4 style={{ margin: "20px 0 6px", fontSize: 14, fontWeight: 600 }}>Which work lost the points</h4>
    {report.error ? <Failed call={report} ui={ui} /> : !report.data ? <Bones label="Reading the doer's sheet…" />
      : !list.length ? <p style={{ ...ui.note, marginTop: 4 }}>{open || row.late ? "The doer's own sheet shows no pending or late work in these dates now. The score above is from the last sync." : "No pending or late work in these dates."}</p>
      : list.slice(0, 10).map((x) => (
        <div key={x.name} style={{ padding: "8px 0" }}>
          <div style={{ display: "flex", gap: 12, fontSize: 13, alignItems: "baseline" }}>
            <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}><b style={{ fontWeight: 600 }}>{x.name}</b> <span style={{ color: t.sub }}>{[x.pending && `${int(x.pending)} pending`, x.late && `${int(x.late)} late`].filter(Boolean).join(", ")}</span></span>
            <b style={{ whiteSpace: "nowrap" }}>{points(x.lost)}</b>
          </div>
          <div aria-hidden="true" style={{ height: 6, borderRadius: 3, background: t.track, marginTop: 5 }}><div style={{ height: 6, borderRadius: 3, width: `${Math.max(2, (x.lost / most) * 100)}%`, background: x.pending >= x.late / 2 ? t.danger : t.warning }} /></div>
        </div>
      ))}
    {list.length > 10 && <p style={ui.note}>And {many(list.length - 10, "more sheet")} with smaller losses.</p>}
    {report.data && Math.abs(report.data.total.planned - row.planned) > 0.01 && <p style={ui.note}>The doer's sheet now has {int(report.data.total.planned)} planned tasks for these dates; the score above is from the last sync with {int(row.planned)}.</p>}
    {open > 0 && <button onClick={show} style={{ ...ui.pill(false), marginTop: 14 }}><ListTodo size={15} aria-hidden="true" />See the pending tasks</button>}
  </>;
}

function Tasks({ row, tasks, ui, guest, whole, setWhole }) {
  const { t } = ui, data = tasks.data, groups = new Map(), counted = Math.max(0, row.planned - row.onTime - row.late);
  for (const x of data?.tasks || []) { if (!groups.has(x.system)) groups.set(x.system, []); groups.get(x.system).push(x); }
  return <>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
      <button aria-pressed={!whole} onClick={() => setWhole(false)} style={ui.pill(!whole)}>In these dates</button>
      <button aria-pressed={whole} onClick={() => setWhole(true)} style={ui.pill(whole)}>All until today</button>
    </div>
    {tasks.error ? <Failed call={tasks} ui={ui} /> : !data ? <Bones label="Finding the pending tasks…" /> : <>
      <p role="status" style={{ margin: "0 0 4px", fontSize: 14, fontWeight: 600 }}>{data.total ? `${many(data.total, "task")} pending` : "No pending tasks"}{!data.total && !whole && " in these dates"}</p>
      {!whole && Math.abs(counted - data.total) > 0.01 && <p style={{ ...ui.note, marginTop: 4 }}>The score above counts {int(counted)} not done. It is from the last sync; this list is the doer's sheet as it is now.</p>}
      {data.busy && <p style={{ ...ui.note, marginTop: 4 }}>Google was busy, so some task names are missing. <button onClick={tasks.retry} style={ui.link}>Try again</button></p>}
      {guest && data.tasks.some((x) => x.hidden) && <p style={{ ...ui.note, marginTop: 4 }}>Log in to read the words of delegations, help tickets and corrections.</p>}
      {[...groups].sort((a, b) => b[1].length - a[1].length).map(([system, list]) => <Group key={system} {...{ system, list, ui }} />)}
      {data.total > data.tasks.length && <p style={ui.note}>The {int(data.tasks.length)} oldest of {int(data.total)} tasks are shown.</p>}
      {data.unread.length > 0 && <p style={ui.note}>Single tasks cannot be listed for: {data.unread.join(", ")}.</p>}
    </>}
  </>;
}

function Group({ system, list, ui }) {
  const { t } = ui, [all, setAll] = useState(false), shown = all ? list : list.slice(0, 6);
  return (
    <section style={{ marginTop: 14 }}>
      <h4 style={{ margin: "0 0 2px", fontSize: 13.5, fontWeight: 600, overflowWrap: "anywhere" }}>{system} <span style={{ color: t.sub, fontWeight: 500 }}>({int(list.length)})</span></h4>
      {shown.map((x, i) => (
        <div key={i} style={{ display: "flex", gap: 12, alignItems: "center", padding: "9px 0", borderTop: `1px solid ${t.border}` }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, lineHeight: 1.45, overflowWrap: "anywhere" }}>{x.task || (x.hidden ? "Task (log in to read it)" : x.row ? `Row ${x.row} of the sheet` : "Task")}</div>
            <div style={{ fontSize: 12, color: t.sub, marginTop: 2 }}>Plan date {day(x.planned)}</div>
          </div>
          <span style={{ fontSize: 12, fontWeight: 600, whiteSpace: "nowrap", color: x.days ? t.danger : t.sub }}>{x.days ? many(x.days, "day") + " late" : "Due today"}</span>
          {x.url && <span style={{ fontSize: 12.5, whiteSpace: "nowrap" }}><ExtLink href={x.url} t={t}>{x.row ? "Open row" : "Open sheet"}</ExtLink></span>}
        </div>
      ))}
      {list.length > 6 && <button onClick={() => setAll(!all)} aria-expanded={all} style={ui.link}>{all ? "Show fewer" : `Show all ${int(list.length)}`}</button>}
    </section>
  );
}

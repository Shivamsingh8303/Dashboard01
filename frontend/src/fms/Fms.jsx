// The FMS pages: every rolled-out system's own jobs, read from its Google Sheet (backend/fms). Nothing is written to a sheet.
import { useContext, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlarmClock, CalendarCheck, CheckCircle2, Clock, Gauge, Hourglass, ListChecks, LogIn, LayoutGrid, MessageCircle, Send, Table2, Workflow } from "lucide-react";
import { CountUp, chartMotion } from "../motion";
import { PAGE_COLOURS } from "../ui/tokens";
import { FilterPills, IconButton, SearchBox } from "../ui/kit";
import { OpenSystem, SystemCard } from "../ui/SystemCard";
import { ExtLink } from "../DepartmentSystems";
import { MIN_JOBS, NO_NAME, datesOf, day, fill, inDept, keyOf, level, lowest, monday, ownScore, plural, rowsOf, score, shift, todayIst, total, two, waLink, weekRows } from "./numbers";
import { Badge, Bar, Failed, Fms, Jobs, Note, Num, Row, RowLink, Table, Wait, button, field, fmsCss, fmsExport, ScoreChip, useCall, useNumbers, worstCol } from "./parts";

const start = () => { const [a, b] = datesOf("month", todayIst()); return { kind: "month", start: a, end: b, dept: "" }; };
let lastView = null; // the period and the department stay when another FMS page opens
const goodDates = (v) => v.start && v.end && v.start <= v.end && v.end <= todayIst();

const PAGE = { "fms-dash": Dashboard, "fms-systems": Systems, "fms-bysystem": BySystem, "fms-bydoer": ByDoer, "fms-score": Scores, "fms-weak": Weak, "fms-remind": Reminders, "fms-doers": Doers, "fms-week": Weekly, "fms-ask": Ask, "fms-check": Check };

export default function FmsPages({ tab, t, ui, api, isAdmin, onLogin, onAsk, onOpen, go, exportRef }) {
  exportRef.current = fmsExport;
  const [view, set] = useState(() => (lastView ||= start())), [jobs, setJobs] = useState(null);
  const setView = (v) => { lastView = v; set(v); };
  const Current = PAGE[tab];
  return (
    <Fms.Provider value={{ t, ui, api, isAdmin, onLogin, onAsk, onOpen, go, view, setView, showJobs: (filter, title, count) => setJobs({ filter: { start: view.start, end: view.end, ...filter }, title, count }) }}>
      <style>{fmsCss(t)}</style>
      <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}><Current /></div>
      <Jobs ask={jobs} onClose={() => setJobs(null)} />
    </Fms.Provider>
  );
}

/* ---- shared by the pages ---- */
const usePeriod = () => { const { view } = useContext(Fms), ok = goodDates(view), last = useLast(ok ? [view.start, view.end] : null); return useCall("period", last || [view.start, view.end], !!last); };
const useLast = (v) => { const [kept] = useState({ v: null }); if (v) kept.v = v; return kept.v; };
const deptsOf = (data) => data?.depts || [];
const nameCol = (label) => ({ key: "name", label });
const badgeCol = { key: "level", label: "Result", value: (r) => level(r.score), show: (r) => <Badge value={r.score} /> };
const textCol = (key, label, get, max = 240) => ({ key, label, value: get, show: (r) => <div style={{ whiteSpace: "normal", minWidth: String(get(r) || "").length > 24 ? 150 : 0, maxWidth: max }}>{get(r) || "–"}</div> });
const listed = (set) => [...set].join(", ");
const Find = ({ q, setQ, what }) => <SearchBox label={`Search ${what}`} value={q} onChange={setQ} />;
const has = (q, ...texts) => !q.trim() || texts.join(" ").toLowerCase().includes(q.trim().toLowerCase());
const Pick = ({ value, onPick, options, label }) => <FilterPills label={label} value={value} onChange={onPick} options={options} />;
const Meaning = () => {
  const { t } = useContext(Fms);
  return (
    <details style={{ fontSize: 13, color: t.sub }}>
      <summary style={{ cursor: "pointer", padding: "9px 0", fontWeight: 600 }}>What the numbers mean</summary>
      <p style={{ margin: "4px 0 0", maxWidth: 820, lineHeight: 1.6 }}>
        <b>Planned</b>: jobs with a Plan date in the period. <b>On time</b>: done on or before the Plan date. <b>Late</b>: done after it. <b>Pending</b>: not done by the last day of the period, even when it is done now. <b>Late now</b>: every open job whose Plan date has passed, also from older weeks. <b>Score</b>: 0 is the best; a pending job costs full, a late one half. <b>Good</b>: -10 or better. <b>Watch</b>: -10 to -25. <b>Poor</b>: below -25. <b>Change</b>: against the same number of days before.
        <br />The counts of a department and a system come from the Data Feeder tab, as in the sheet's own score. Stages and doers are counted from the work tabs, so in a few systems they add up to a little less or more.
      </p>
    </details>
  );
};

// Below a system: its doers and its stages.
function SystemDetail({ data, id, dept }) {
  const [by, setBy] = useState("doer"), info = data.info.find((s) => s.id === id), whole = data.systems.find((s) => s.id === id).line[0];
  const rows = useMemo(() => rowsOf(data, by, { system: id, dept }).filter((r) => r.line[0] || r.line[4]).sort(lowest), [data, by, id, dept]);
  const numbers = useNumbers((r) => ({ system: id, dept, ...(by === "doer" ? { doer: r.doer } : { stage: r.stage }) })), sum = rows.reduce((n, r) => n + r.line[0], 0);
  return <>
    <Row><Pick label="Show by" value={by} onPick={setBy} options={[["doer", "Doers"], ["stage", "Stages"]]} /><OpenSheet url={info.url} /></Row>
    <Table inner key={by} label={`${info.name}: ${by}s`} cols={[nameCol(by === "doer" ? "Doer" : "Stage"), ...numbers, worstCol]} rows={rows} empty="The work tabs of this sheet give no single jobs, so only the total of the system is known." />
    {rows.length > 0 && sum !== whole && !data.people[dept] && <Note>These rows add up to {sum.toLocaleString("en-IN")} planned jobs; the system's own total is {whole.toLocaleString("en-IN")}. The sheet's Data Feeder and its work tabs do not hold exactly the same jobs.</Note>}
  </>;
}
const OpenSheet = ({ url }) => { const { t } = useContext(Fms); return url ? <span style={{ fontSize: 13 }}><ExtLink t={t} href={url}>Open the sheet</ExtLink></span> : null; };
function DeptDetail({ data, dept }) {
  const rows = useMemo(() => rowsOf(data, "system", { dept }).sort(lowest), [data, dept]), numbers = useNumbers((r) => ({ system: r.system, dept })), mine = data.people[dept];
  return <>{mine && <Note>{dept} has no system of its own in System Details. This is the work of its people in the systems of other departments{mine.length ? `: ${rowsOf(data, "doer", { dept }).map((r) => r.name).join(", ") || "no work in this period"}` : ". Their names, as written in the employee list, are in no FMS sheet"}.</Note>}<Table inner label={`${dept}: systems`} cols={[nameCol("System"), ...numbers, worstCol]} rows={rows} detail={(r) => <SystemDetail data={data} id={r.system} dept={dept} />} empty={mine ? "No FMS work." : "No system of this department gives numbers."} /></>;
}

/* ---- Dashboard ---- */
function Dashboard() {
  const { view, ui: { Panel }, t } = useContext(Fms), call = usePeriod();
  return <>
    <Bar depts={deptsOf(call.data)} />
    <Wait call={call}>{(data) => <>
      <Tiles data={data} />
      <Panel t={t} title="Departments"><Departments data={data} /></Panel>
      <div className="lk-fms-two"><Trend data={data} /><Now data={data} /></div>
      <div className="lk-fms-two">
        <Stuck data={data} by="stage" title="Stages with the most late work now" />
        <Stuck data={data} by="doer" title="Doers with the most late work now" />
      </div>
      <div className="lk-fms-two">
        <Rank data={data} by="system" title="Weakest systems" /><Rank data={data} by="doer" title="Weakest doers" /><Rank data={data} by="doer" best title="Best doers" /><Health data={data} />
      </div>
      <Panel t={t} title="Jobs to look at first"><div className="lk-fms-two">
        <Tasks what="overdue" title="Waiting the longest" note="Still open after the Plan date, from any week" />
        <Tasks what="late" title="Most delayed" note="Done in this period, but days after the Plan date" />
      </div></Panel>
      <Meaning key={view.kind} />
    </>}</Wait>
  </>;
}
function Tiles({ data }) {
  const { t, ui, view } = useContext(Fms), all = total(rowsOf(data, "system", { dept: view.dept })), l = all.line, n = (x) => x.toLocaleString("en-IN");
  return (
    <div className="lk-kpis" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))" }}>
      <ui.KpiCard t={t} icon={Gauge} label="Score (0 is the best)" color="blue" value={two(all.score)} note={level(all.score)} />
      <ui.KpiCard t={t} icon={ListChecks} label="Planned" value={n(l[0])} />
      <ui.KpiCard t={t} icon={CheckCircle2} label="On time" color="green" value={n(l[1])} />
      <ui.KpiCard t={t} icon={Clock} label="Late" color={l[2] > 0 ? "red" : undefined} value={n(l[2])} />
      <ui.KpiCard t={t} icon={Hourglass} label="Pending" color={l[3] > 0 ? "red" : "green"} value={n(l[3])} />
      <ui.KpiCard t={t} icon={AlarmClock} label="Late now, any week" color={l[4] > 0 ? "red" : "green"} value={n(l[4])} />
    </div>
  );
}
function Departments({ data }) {
  const { view } = useContext(Fms), rows = useMemo(() => rowsOf(data, "dept", { dept: view.dept }).sort(lowest), [data, view.dept]);
  const numbers = useNumbers((r) => ({ dept: r.dept })), all = total(rowsOf(data, "system", { dept: view.dept }));
  return <>
    <Note style={{ marginBottom: 12 }}>Lowest score first. Press a department to open its systems, and a system to open its doers and stages. Together: {two(all.score)} from {plural(all.line[0], "planned job")}.</Note>
    <Table main label="Departments" cols={[nameCol("Department"), numbers[0], badgeCol, numbers[1], { key: "systems", label: "Systems", num: true, value: (r) => r.systems.size, show: (r) => r.systems.size }, ...numbers.slice(2), worstCol]} rows={rows} detail={(r) => <DeptDetail data={data} dept={r.dept} />} empty="No numbers yet. The sheets are read after the first visit; this takes a few minutes." />
    {rows.some((r) => r.byPeople) && <Note style={{ marginTop: 10 }}>Departments without a system of their own ({rows.filter((r) => r.byPeople).map((r) => r.name).join(", ")}) show the work of their people in other departments' systems. That work is counted once in the total.</Note>}
  </>;
}
function Trend({ data }) {
  const { t, ui: { Panel }, view } = useContext(Fms), call = useCall("weeks", [8]);
  const points = useMemo(() => {
    if (!call.data) return [];
    const rows = weekRows(call.data, data, "system", view.dept);
    return call.data.weeks.map((w, i) => { const l = rows.reduce((a, r) => a.map((v, c) => v + r.lines[i][c]), [0, 0, 0, 0]), s = score(l); return { week: day(w.start).slice(0, 5), score: s == null ? null : Math.round(s * 100) / 100, planned: l[0] }; });
  }, [call.data, data, view.dept]);
  return (
    <Panel t={t} title={`Score week by week${view.dept ? `: ${view.dept}` : ""}`}>
      {call.error ? <Failed call={call} /> : <ResponsiveContainer width="100%" height={250}>
        <AreaChart data={points} margin={{ left: -10, right: 12, top: 8 }}>
          <defs><linearGradient id="fmsWeek" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={t.primary} stopOpacity={0.05} /><stop offset="100%" stopColor={t.primary} stopOpacity={0.35} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" stroke={t.border} vertical={false} />
          <XAxis dataKey="week" stroke={t.sub} fontSize={12} /><YAxis stroke={t.sub} fontSize={12} domain={["auto", 0]} />
          <Tooltip labelFormatter={(w, p) => `Week from ${w} · ${(p?.[0]?.payload?.planned || 0).toLocaleString("en-IN")} planned`} contentStyle={{ background: t.card, border: `1px solid ${t.border}`, borderRadius: 8, color: t.text }} />
          <Area type="monotone" dataKey="score" name="Score" stroke={t.primary} strokeWidth={2} dot={{ r: 3, fill: t.primary }} fill="url(#fmsWeek)" {...chartMotion()} />
        </AreaChart>
      </ResponsiveContainer>}
      <Note>Monday to Sunday, work done by the end of each week. The last week is not finished yet. The top, 0, is the best.</Note>
    </Panel>
  );
}
function Now({ data }) {
  const { t, ui: { Panel }, showJobs } = useContext(Fms), n = data.now, late = n.ages.reduce((a, b) => a + b, 0);
  const box = (Icon, label, value, note) => (
    <div key={label} style={{ padding: "12px 14px", borderRadius: 12, background: t.hover }}>
      <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12.5, color: t.sub }}><Icon size={15} /> {label}</div>
      <div style={{ fontSize: 21, fontWeight: 700, margin: "4px 0 2px" }}><CountUp value={value.toLocaleString("en-IN")} /></div>
      <div style={{ fontSize: 12, color: t.sub }}>{note}</div>
    </div>
  );
  return (
    <Panel t={t} title="Right now · all departments">
      <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))" }}>
        {box(CalendarCheck, "Due today", n.dueToday, n.dueToday ? `${n.dueOpen.toLocaleString("en-IN")} still open` : "Nothing is planned for today")}
        {box(CheckCircle2, "Marked done today", n.doneToday, "Actual date is today")}
        {box(ListChecks, "This week so far", n.week, `${n.weekDone.toLocaleString("en-IN")} of them done`)}
      </div>
      <div style={{ marginTop: 16, fontSize: 13, fontWeight: 600, display: "flex", justifyContent: "space-between", gap: 10 }}><span>Late now, by age</span><Num n={late} color={t.danger} open={() => showJobs({ what: "overdue" }, "All departments: late now", late)} /></div>
      {[["Up to 7 days", t.warning], ["8 to 30 days", PAGE_COLOURS.correction], ["More than 30 days", t.danger]].map(([label, color], i) => (
        <div key={label} style={{ marginTop: 10, fontSize: 12.5 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}><span>{label}</span><b>{n.ages[i].toLocaleString("en-IN")}</b></div>
          <div style={{ marginTop: 4, height: 8, borderRadius: 4, background: t.track, overflow: "hidden" }}><div style={{ width: `${late ? (n.ages[i] / late) * 100 : 0}%`, height: "100%", borderRadius: 4, background: color }} /></div>
        </div>
      ))}
    </Panel>
  );
}
const systemCol = { key: "system", label: "System", value: (r) => listed(r.systems), show: (r) => <div style={{ maxWidth: 200, whiteSpace: "normal" }}>{r.systems.size > 2 ? `${r.systems.size} systems` : listed(r.systems)}</div> };
function Stuck({ data, by, title }) {
  const { t, ui: { Panel }, view } = useContext(Fms), rows = useMemo(() => rowsOf(data, by, { dept: view.dept }).filter((r) => r.line[4] && (by !== "doer" || r.doer)).sort((a, b) => b.line[4] - a.line[4]), [data, by, view.dept]);
  const numbers = useNumbers((r) => (by === "doer" ? { dept: view.dept, doer: r.doer } : { system: r.system, stage: r.stage, dept: view.dept }));
  return <Panel t={t} title={title}><Table inner limit={8} label={title} cols={[nameCol(by === "doer" ? "Doer" : "Stage"), numbers.at(-1), systemCol, { ...worstCol, label: "Longest wait", show: (r) => (r.worst ? <RowLink w={r.worst} /> : "–") }]} rows={rows} empty="Nothing is late." /></Panel>;
}
function Rank({ data, by, best, title }) {
  const { t, ui: { Panel }, view } = useContext(Fms);
  const rows = useMemo(() => rowsOf(data, by, { dept: view.dept }).filter((r) => r.line[0] >= MIN_JOBS && (by !== "doer" || r.doer)).sort((a, b) => (best ? b.score - a.score || b.line[0] - a.line[0] : lowest(a, b))), [data, by, best, view.dept]);
  const numbers = useNumbers((r) => (by === "doer" ? { dept: view.dept, doer: r.doer } : { system: r.system, dept: view.dept }));
  return <Panel t={t} title={title}><Table inner limit={8} label={title} cols={[nameCol(by === "doer" ? "Doer" : "System"), numbers[0], numbers[2], numbers[5], numbers[7]]} rows={rows} empty={`Nobody had ${MIN_JOBS} or more jobs in this period.`} /><Note style={{ marginTop: 10 }}>Only with {MIN_JOBS} or more planned jobs in the period.</Note></Panel>;
}
const stateOf = (s) => (!s.sheet ? "No Google Sheet" : s.error ? "Can't be read" : !s.readAt ? "Not read yet" : s.problem && !s.has ? "No numbers" : "Read");
function Health({ data }) {
  const { t, ui: { Panel }, view, go } = useContext(Fms), list = data.info.filter((s) => inDept(data, s, view.dept)), count = (f) => list.filter(f).length;
  const idle = data.systems.filter((s, i) => list.includes(data.info[i]) && data.info[i].has && (!s.lastDone || s.lastDone < shift(data.today, -7)));
  const lines = [["Rolled-out systems", list.length], ["Sheet is read", count((s) => stateOf(s) === "Read")], ["Can't be read", count((s) => stateOf(s) === "Can't be read"), 1], ["No Google Sheet, only a link", count((s) => !s.sheet)], ["No doer names in the sheet", count((s) => s.has && s.doers.length > 0 && s.doers.every((d) => !d)), 1], ["Nothing marked done for 7 days", idle.length, 1]];
  return (
    <Panel t={t} title="Are the sheets fine?">
      <dl style={{ margin: 0 }}>{lines.map(([label, n, bad], i) => <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 2px", borderTop: i ? `1px solid ${t.border}` : "none", fontSize: 13 }}><dt>{label}</dt><dd style={{ margin: 0, fontWeight: 700, color: bad && n ? t.danger : t.text }}>{n}</dd></div>)}</dl>
      {idle.length > 0 && <Note style={{ marginTop: 8 }}>Nothing marked done for 7 days: {idle.map((s) => data.info.find((x) => x.id === s.id).name).join(", ")}.</Note>}
      <Row style={{ marginTop: 12 }}><button className="lk-hover" onClick={() => go("fms-systems")} style={button(t)}>Open Systems</button><button className="lk-hover" onClick={() => go("fms-check")} style={button(t)}>Accuracy check</button></Row>
    </Panel>
  );
}
function Tasks({ what, title, note }) {
  const { t, view } = useContext(Fms), args = useLast(goodDates(view) ? [{ what, dept: view.dept, start: view.start, end: view.end }] : null), call = useCall("jobs", args || [{ what }], !!args);
  return (
    <div>
      <h4 style={{ margin: "0 0 2px", fontSize: 13.5 }}>{title}</h4><Note style={{ marginBottom: 10 }}>{note}{call.data ? ` · ${plural(call.data.total, "job")}` : ""}</Note>
      {call.error ? <Failed call={call} /> : call.data && <Table inner limit={8} label={title} rows={call.data.rows.map((r, i) => ({ ...r, key: i }))} empty={what === "overdue" ? "Nothing is overdue." : "Nothing was done late in this period."} cols={[
        { key: "system", label: "System" }, { key: "days", label: "Days", num: true, show: (r) => <ExtLink t={t} href={r.url}>{r.days.toLocaleString("en-IN")}</ExtLink> }, { key: "doer", label: "Doer", show: (r) => r.doer || "–" }, textCol("stage", "Stage", (r) => r.stage), { key: "planned", label: "Plan date", show: (r) => day(r.planned) },
      ]} />}
    </div>
  );
}

/* ---- Systems ---- */
function Systems() {
  const { t, ui: { Panel, tone }, view, onOpen } = useContext(Fms), call = usePeriod(), [q, setQ] = useState(""), [state, setState] = useState(""), [cards, setCards] = useState(true), [shown, setShown] = useState(30);
  return <>
    <Bar period={false} depts={deptsOf(call.data)}>
      <select className="ui-select" aria-label="Sheet" value={state} onChange={(e) => setState(e.target.value)}><option value="">All sheets</option>{["Read", "Can't be read", "Not read yet", "No numbers", "No Google Sheet"].map((s) => <option key={s}>{s}</option>)}</select>
      <Find q={q} setQ={setQ} what="system, PC or HOD" />
      <div className="ui-two" role="group" aria-label="View"><IconButton label="Cards" icon={LayoutGrid} aria-pressed={cards} onClick={() => setCards(true)} /><IconButton label="Table" icon={Table2} aria-pressed={!cards} onClick={() => setCards(false)} /></div>
    </Bar>
    <Wait call={call}>{(data) => {
      const list = data.info.filter((s) => inDept(data, s, view.dept)), rows = list.filter((s) => (!state || stateOf(s) === state) && has(q, s.name, s.pc, s.hod, s.owner)).map((s) => ({ ...s, key: s.id })).sort((a, b) => a.dept.localeCompare(b.dept) || a.name.localeCompare(b.name));
      if (cards) return <section className="ui-group"><h2>Systems <span>{rows.length}</span></h2>
        <Note style={{ marginBottom: 12 }}>{list.filter((s) => stateOf(s) === "Read").length} of {list.length} sheets are read. The table shows the stages of each system.</Note>
        {rows.length ? <div className="ui-systems">{rows.slice(0, shown).map((s) => { const x = stateOf(s); return <SystemCard key={s.id} name={s.name} dept={s.dept} icon={Workflow} chips={[[x === "Read" ? "Sheet is read" : x, x === "Read" ? "good" : x === "Can't be read" || x === "No numbers" ? "poor" : ""], [s.format]]} owner={s.owner} url={s.url} onOpen={() => onOpen(s)} />; })}</div> : <Note>No systems match this filter.</Note>}
        {rows.length > shown && <button onClick={() => setShown(rows.length)} style={{ ...button(t), marginTop: 16 }}>Show all {rows.length}</button>}
      </section>;
      return <Panel t={t} title={`Systems · ${rows.length}`}>
        <Note style={{ marginBottom: 12 }}>{list.filter((s) => stateOf(s) === "Read").length} of {list.length} sheets are read. Press a system to see its stages: what, who, how and when, as written in the sheet.</Note>
        <Table main label="Systems" limit={100} rows={rows} empty="No systems match this filter." detail={(s) => <Stages s={s} />} cols={[
          nameCol("System"), { key: "dept", label: "Department" }, { key: "format", label: "Format", show: (s) => s.format || "–" },
          { key: "state", label: "Sheet", value: stateOf, show: (s) => { const x = stateOf(s); return <span style={{ color: x === "Read" ? tone.Good.ink : x === "Can't be read" || x === "No numbers" ? tone.Poor.ink : t.sub, fontWeight: 600 }}>{x}</span>; } },
          { key: "stages", label: "Stages", num: true, value: (s) => s.stages.filter((x) => x.counted).length, show: (s) => s.stages.filter((x) => x.counted).length || "–" }, { key: "people", label: "Doers", num: true, value: (s) => s.doers.filter(Boolean).length, show: (s) => s.doers.filter(Boolean).length || "–" },
          { key: "pc", label: "PC", show: (s) => s.pc || "–" }, { key: "hod", label: "HOD", show: (s) => s.hod || "–" }, { key: "owner", label: "Owner", show: (s) => s.owner || "–" },
          { key: "url", label: "Link", show: (s) => <OpenSystem name={s.name} url={s.url} onOpen={() => onOpen(s)} /> },
        ]} />
      </Panel>;
    }}</Wait>
  </>;
}
function Stages({ s }) {
  const { t } = useContext(Fms), rows = s.stages.map((x, i) => ({ ...x, key: i }));
  return <>
    {(s.error || s.problem || !s.sheet) && <Note style={{ color: s.error ? t.danger : t.sub }}>{s.error || (!s.sheet ? "This system has no Google Sheet, so only its link is kept." : s.problem)}</Note>}
    {s.sheet && s.readAt && <Table inner limit={60} label={`${s.name}: stages`} rows={rows} empty="No stage with a Planned and an Actual column was found in this sheet." cols={[
      { key: "name", label: "Stage (what)", show: (x) => <><span style={{ color: t.sub, fontWeight: 500 }}>{x.checklist ? "" : `${x.no}. `}</span>{x.name}</> }, textCol("who", "Who", (x) => x.who, 170), textCol("how", "How", (x) => x.how), textCol("when", "When", (x) => x.when, 200),
      { key: "tab", label: "Tab" }, { key: "columns", label: "Planned / Actual / Status", value: (x) => [x.planned, x.actual, x.status].filter(Boolean).join(" / ") }, { key: "counted", label: "In the score", value: (x) => (x.counted ? "Yes" : "No") },
    ]} />}
    {s.stages.some((x) => !x.counted) && <Note>"No" means the sheet's own Data Feeder does not take the jobs of this stage, so they are not counted here either.</Note>}
  </>;
}

/* ---- System-wise and Doer-wise ---- */
function BySystem() {
  const { t, ui: { Panel }, view } = useContext(Fms), call = usePeriod(), [q, setQ] = useState(""), numbers = useNumbers((r) => ({ system: r.system, dept: view.dept }));
  return <>
    <Bar depts={deptsOf(call.data)}><Find q={q} setQ={setQ} what="system" /></Bar>
    <Wait call={call}>{(data) => {
      const rows = rowsOf(data, "system", { dept: view.dept }).filter((r) => has(q, r.name)).sort(lowest), sum = total(rows), silent = data.info.filter((s) => !s.has && inDept(data, s, view.dept) && has(q, s.name));
      return <>
        <Panel t={t} title={`System-wise · ${rows.length}`}>
          <Note style={{ marginBottom: 12 }}>Lowest score first. Press a system to open its doers and stages. Together: {two(sum.score)} from {plural(sum.line[0], "planned job")}.</Note>
          <Table main limit={100} label="System-wise" rows={rows} empty="No system matches." detail={(r) => <SystemDetail data={data} id={r.system} dept={view.dept} />} cols={[nameCol("System"), numbers[0], badgeCol, numbers[1], { key: "dept", label: "Department" }, ...numbers.slice(2), worstCol]} />
          {silent.length > 0 && <Note style={{ marginTop: 10 }}>No numbers from: {silent.map((s) => s.name).join(", ")}. The Systems page tells why.</Note>}
        </Panel><Meaning />
      </>;
    }}</Wait>
  </>;
}
function ByDoer() {
  const { t, ui: { Panel }, view } = useContext(Fms), call = usePeriod(), [q, setQ] = useState("");
  return <>
    <Bar depts={deptsOf(call.data)}><Find q={q} setQ={setQ} what="doer" /></Bar>
    <Wait call={call}>{(data) => {
      const all = rowsOf(data, "doer", { dept: view.dept }).filter((r) => (r.line[0] || r.line[4]) && has(q, r.name)), rank = all.filter((r) => r.doer && r.line[0] >= MIN_JOBS).sort(lowest), few = all.filter((r) => !rank.includes(r)).sort(lowest);
      return <>
        <Panel t={t} title={`Doer-wise · ${rank.length}`}><DoerTable data={data} rows={rank} main empty={`No doer had ${MIN_JOBS} or more jobs in this period.`} /></Panel>
        {few.length > 0 && <Panel t={t} title={`Too few jobs to rank · ${few.length}`}><Note style={{ marginBottom: 12 }}>Fewer than {MIN_JOBS} planned jobs in this period, or a sheet without doer names.</Note><DoerTable data={data} rows={few} empty="Nobody." /></Panel>}
        <Meaning />
      </>;
    }}</Wait>
  </>;
}
function DoerTable({ data, rows, main, empty }) {
  const { view } = useContext(Fms), numbers = useNumbers((r) => ({ dept: view.dept, doer: r.doer }));
  return <Table main={main} label="Doer-wise" rows={rows} empty={empty} detail={(r) => <DoerDetail data={data} doer={r.doer} />} cols={[nameCol("Doer"), numbers[0], badgeCol, numbers[1], { key: "dept", label: "Department", value: (r) => listed(r.depts), show: (r) => <div style={{ maxWidth: 200, whiteSpace: "normal" }}>{listed(r.depts)}</div> }, { key: "systems", label: "Systems", num: true, value: (r) => r.systems.size }, ...numbers.slice(2), worstCol]} />;
}
function DoerDetail({ data, doer }) {
  const { view } = useContext(Fms), [by, setBy] = useState("system");
  const rows = rowsOf(data, by, { dept: view.dept, doer }).filter((r) => r.line[0] || r.line[4]).sort(lowest), numbers = useNumbers((r) => ({ system: r.system, dept: view.dept, doer, ...(by === "stage" && { stage: r.stage }) }));
  return <><Row><Pick label="Show by" value={by} onPick={setBy} options={[["system", "Systems"], ["stage", "Stages"]]} /></Row><Table inner key={by} label={`${doer || NO_NAME}: ${by}s`} rows={rows} cols={[nameCol(by === "system" ? "System" : "Stage"), ...numbers, ...(by === "stage" ? [systemCol] : []), worstCol]} /></>;
}

/* ---- Score, week by week ---- */
function Scores() {
  const { t, ui, view } = useContext(Fms), info = usePeriod(), [by, setBy] = useState("dept"), [n, setN] = useState(8), [q, setQ] = useState(""), call = useCall("weeks", [n]);
  return <>
    <Bar period={false} depts={deptsOf(info.data)}>
      <Pick label="Score of" value={by} onPick={setBy} options={[["dept", "Departments"], ["system", "Systems"], ["doer", "Doers"]]} />
      <select className="ui-select" aria-label="Weeks" value={n} onChange={(e) => setN(Number(e.target.value))}>{[4, 8, 12].map((x) => <option key={x} value={x}>{x} weeks</option>)}</select>
      <Find q={q} setQ={setQ} what="name" />
    </Bar>
    <Wait call={info.data ? call : info}>{() => {
      const data = call.data, rows = weekRows(data, info.data, by, view.dept).filter((r) => has(q, r.name)).map((r) => ({ ...r, score: r.all, line: [r.lines.reduce((a, l) => a + l[0], 0)] })).sort(lowest);
      const cellOf = (get) => ({ show: (r) => <ScoreChip value={get(r)} />, value: get, num: true });
      return <ui.Panel t={t} title="Score week by week">
        <Note style={{ marginBottom: 12 }}>0 is the best. Work done by the end of each week, Monday to Sunday; the last week is not finished yet. "All weeks" counts all jobs together, it is not an average of the scores.</Note>
        <Table main key={by} label={`Score by ${by === "dept" ? "department" : by}`} rows={rows} empty="No jobs were planned in these weeks." cols={[
          nameCol(by === "dept" ? "Department" : by === "system" ? "System" : "Doer"), { key: "score", label: "All weeks", ...cellOf((r) => r.all) }, ...data.weeks.map((w, i) => ({ key: `w${i}`, label: day(w.start).slice(0, 5), tip: `${day(w.start)} to ${day(w.end)}`, ...cellOf((r) => r.scores[i]) })), { key: "planned", label: "Planned", num: true, value: (r) => r.line[0], show: (r) => r.line[0].toLocaleString("en-IN") },
        ]} />
      </ui.Panel>;
    }}</Wait>
  </>;
}

/* ---- Weak spots ---- */
function Weak() {
  const { t, ui: { Panel }, view } = useContext(Fms), call = usePeriod(), sys = useNumbers((r) => ({ system: r.system, dept: view.dept })), stage = useNumbers((r) => ({ system: r.system, dept: view.dept, stage: r.stage })), doer = useNumbers((r) => ({ system: r.system, doer: r.doer }));
  return <>
    <Bar depts={deptsOf(call.data)} />
    <Wait call={call}>{(data) => {
      const pick = (by) => rowsOf(data, by, { dept: view.dept }).filter((r) => r.line[0] >= MIN_JOBS && r.score < 0).sort(lowest), stages = pick("stage"), worst = new Map();
      for (const s of pick("system")) for (const r of rowsOf(data, "stageDoer", { system: s.system, dept: view.dept })) { const k = `${s.system}|${r.doer.toLowerCase()}`; if (!r.doer) continue; if (!worst.has(k)) worst.set(k, []); worst.get(k).push(r); }
      const doers = [...worst].map(([key, list]) => { const sum = total(list), low = [...list].filter((r) => r.line[0]).sort(lowest)[0]; return { ...list[0], ...sum, key, name: list[0].name, weakest: low?.stageName || "" }; }).filter((r) => r.line[0] >= MIN_JOBS && r.score < 0).sort(lowest);
      const inSystem = { key: "system", label: "System", value: (r) => r.info.name, show: (r) => <div style={{ maxWidth: 200, whiteSpace: "normal" }}>{r.info.name}</div> };
      return <>
        <Note>Where FMS work falls behind: lowest score first, every job of the period counted together. Only with {MIN_JOBS} or more planned jobs.</Note>
        <Panel t={t} title="Weakest systems"><Table main limit={10} label="Weakest systems" rows={pick("system")} empty="No weak system in this period." detail={(r) => <SystemDetail data={data} id={r.system} dept={view.dept} />} cols={[nameCol("System"), sys[0], badgeCol, { key: "dept", label: "Department" }, ...sys.slice(1)]} /></Panel>
        <Panel t={t} title="Weakest stages"><Table limit={10} label="Weakest stages" rows={stages} empty="No weak stage in this period." cols={[nameCol("Stage"), stage[0], badgeCol, inSystem, textCol("who", "Who", (r) => r.info.stages[r.stage].who, 170), ...stage.slice(1)]} /></Panel>
        <Panel t={t} title="Weakest doers in each system"><Table limit={15} label="Weakest doers in each system" rows={doers} empty="No weak doer in this period." cols={[nameCol("Doer"), doer[0], badgeCol, inSystem, textCol("weakest", "Weakest stage", (r) => r.weakest), ...doer.slice(2)]} /></Panel>
        <Meaning />
      </>;
    }}</Wait>
  </>;
}

/* ---- Weekly report ---- */
function Weekly() {
  const { t, ui, ui: { Panel }, view } = useContext(Fms), first = monday(todayIst()), [week, setWeek] = useState(shift(first, -7)), end = shift(week, 6), call = useCall("period", [week, end]);
  const over = { start: week, end }, dept = useNumbers((r) => ({ ...over, dept: r.dept })), sys = useNumbers((r) => ({ ...over, dept: view.dept, system: r.system })), who = useNumbers((r) => ({ ...over, dept: view.dept, doer: r.doer }));
  const before = { key: "before", label: "Week before", num: true, value: (r) => score(r.prev), show: (r) => <ScoreChip value={score(r.prev)} /> }, cols = (n) => [n[0], badgeCol, before, n[1], ...n.slice(2, 6)];
  return <>
    <Bar period={false} depts={deptsOf(call.data)}><select className="ui-select" aria-label="Week" value={week} onChange={(e) => setWeek(e.target.value)}>{Array.from({ length: 12 }, (_, i) => shift(first, -7 * (i + 1))).map((w) => <option key={w} value={w}>{day(w)} to {day(shift(w, 6))}</option>)}</select></Bar>
    <Wait call={call}>{(data) => {
      const rows = (by) => rowsOf(data, by, { dept: view.dept }).filter((r) => r.line[0]).sort(lowest), depts = rows("dept"), all = total(rows("system")), l = all.line, doers = rows("doer").filter((r) => r.doer && r.line[0] >= MIN_JOBS);
      return <>
        <Panel t={t} title={`Week ${day(data.start)} to ${day(data.end)}${view.dept ? ` · ${view.dept}` : ""}`}>
          {l[0] ? <p style={{ margin: 0, fontSize: 14, lineHeight: 1.7 }}>Score <b style={{ color: ui.tone[level(all.score)].ink }}>{two(all.score)}</b>{all.change != null && <> ({all.change >= 0 ? "+" : ""}{all.change.toFixed(2)} against the week before)</>}. Of {plural(l[0], "planned job")}, {l[1].toLocaleString("en-IN")} were done on time, {l[2].toLocaleString("en-IN")} late, and {l[3].toLocaleString("en-IN")} were not done by the end of the week.</p> : <p style={{ margin: 0 }}>No FMS jobs were planned in this week.</p>}
          <Note style={{ marginTop: 8 }}>Counted as the week stood at its end: a job done after Sunday stays pending here. "Export Report" on top saves the departments as PDF or Excel.</Note>
        </Panel>
        <Panel t={t} title="Departments"><Table main label={`Weekly report ${day(data.start)} to ${day(data.end)}`} rows={depts} empty="No jobs." cols={[nameCol("Department"), ...cols(dept)]} /></Panel>
        <Panel t={t} title="Systems"><Table limit={15} label="Systems of the week" rows={rows("system")} empty="No jobs." cols={[nameCol("System"), ...cols(sys)]} /></Panel>
        <Panel t={t} title="Doers"><Table limit={15} label="Doers of the week" rows={doers} empty={`No doer had ${MIN_JOBS} or more jobs in this week.`} cols={[nameCol("Doer"), ...cols(who)]} /><Note style={{ marginTop: 10 }}>Only doers with {MIN_JOBS} or more planned jobs in the week.</Note></Panel>
      </>;
    }}</Wait>
  </>;
}

/* ---- Reminders and Doers: phone numbers, so only for the Admin ---- */
function AdminOnly({ what }) {
  const { t, ui: { Panel }, onLogin } = useContext(Fms);
  return <Panel t={t}><Row><span style={{ flex: "1 1 240px", fontSize: 13.5, lineHeight: 1.55 }}>{what}</span><button className="lk-hover" onClick={onLogin} style={{ ...button(t), background: t.button, color: t.onButton, borderColor: t.button }}><LogIn size={15} /> Login as Admin</button></Row></Panel>;
}
const HOD = (name) => `hod ${name}`; // the HOD numbers are kept apart from the doers'
function Reminders() {
  const { isAdmin, view, t, ui: { Panel }, api, go } = useContext(Fms), [days, setDays] = useState(3), [q, setQ] = useState(""), late = useCall("late", [days], isAdmin), people = useCall("people", [], isAdmin);
  const [opened, setOpened] = useState({}), [words, setWords] = useState(null), [said, setSaid] = useState("");
  if (!isAdmin) return <AdminOnly what="Reminders use the doers' WhatsApp numbers, so only the Admin can open them." />;
  const sent = (key) => api("fms/call", { fn: "opened", args: [key] }).then((r) => { if (r?.ok) setOpened((o) => ({ ...o, [r.data.key]: r.data.mark })); });
  const save = async () => { const r = await api("fms/call", { fn: "saveWording", args: [words] }); setSaid(r?.ok ? "Saved." : r?.error || "Could not save."); if (r?.ok) { people.data.wording = r.data; setWords(null); } };
  const card = (key, title, count, text, note, who = key) => <Reminder key={key} id={key} {...{ title, count, text, note, sent }} person={people.data.people[keyOf(who)]} mark={opened[keyOf(key)] || people.data.opened[keyOf(key)]} today={people.data.today} />;
  const line = (j) => `• ${j.system}: ${j.stage} (Plan ${day(j.planned)}, ${plural(j.days, "day")} late)`;
  return <>
    <Bar period={false} depts={late.data?.depts || []}>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: t.sub }}>Tell the HOD after<select className="ui-select" value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 2, 3, 5, 7, 15, 30].map((n) => <option key={n} value={n}>{plural(n, "day")}</option>)}</select></label>
      <Find q={q} setQ={setQ} what="name" />
      <button className="lk-hover" onClick={() => { setSaid(""); setWords(words ? null : { ...people.data?.wording }); }} disabled={!people.data} aria-expanded={!!words} style={button(t, !!words)}>Message wording</button>
    </Bar>
    <Note>Nothing is sent by itself: a button opens WhatsApp with the message ready, and you press Send there. Numbers are added on the <button onClick={() => go("fms-doers")} style={{ border: "none", background: "none", padding: "8px 2px", color: t.primary, font: "inherit", fontWeight: 600, cursor: "pointer" }}>Doers</button> page.</Note>
    {said && <Note style={{ color: said === "Saved." ? t.success : t.danger }}><span role="status">{said}</span></Note>}
    {words && <Panel t={t} title="Message wording">{[["doer", "To a doer", "{doer} {count} {jobs}"], ["head", "To the HOD", "{name} {dept} {count} {days} {jobs}"]].map(([k, label, hint]) => (
      <label key={k} style={{ display: "block", marginBottom: 14, fontSize: 13, fontWeight: 600 }}>{label} <span style={{ fontWeight: 400, color: t.sub }}>These words are filled in: {hint}</span><textarea rows={5} value={words[k]} onChange={(e) => setWords({ ...words, [k]: e.target.value })} style={{ ...field(t), display: "block", width: "100%", marginTop: 6, borderRadius: 12, lineHeight: 1.5, resize: "vertical" }} /></label>
    ))}<button className="lk-hover" onClick={save} style={{ ...button(t), background: t.button, color: t.onButton, borderColor: t.button }}>Save wording</button></Panel>}
    <Wait call={late.data ? (people.data ? late : people) : late} label="Finding the late work…">{() => {
      const doers = late.data.doers.filter((d) => (!view.dept || d.depts.includes(view.dept)) && has(q, d.name)), heads = late.data.heads.filter((h) => (!view.dept || h.depts.includes(view.dept)) && has(q, h.dept, h.name)), w = people.data.wording;
      return <>
        <Panel t={t} title={`To the HOD · ${heads.length}`}>{heads.length ? <Cards>{heads.map((h) => card(`${HOD(h.name || "none")}|${h.dept}`, `${h.name || "HOD not in the list"} · ${h.dept}`, h.count, fill(w.head, { name: h.name, dept: h.dept, count: h.count, days, jobs: [...h.who.slice(0, 8).map((x) => `• ${x.name}: ${plural(x.count, "job")}, oldest ${plural(x.oldest, "day")} (${x.system})`), ...(h.who.length > 8 ? [`… and ${h.who.length - 8} more`] : [])].join("\n") }), `${plural(h.count, "job")} late by ${plural(days, "day")} or more in their systems`, HOD(h.name)))}</Cards> : <Note>No job is that late.</Note>}</Panel>
        <Panel t={t} title={`To the doers · ${doers.length}`}>{doers.length ? <Cards>{doers.map((d) => card(d.name, d.name, d.count, fill(w.doer, { doer: d.name, count: d.count, jobs: [...d.jobs.map(line), ...(d.count > d.jobs.length ? [`… and ${d.count - d.jobs.length} more`] : [])].join("\n") }), `${plural(d.count, "late job")} · ${d.depts.join(", ")}`))}</Cards> : <Note>No jobs are late. There is nobody to remind today.</Note>}</Panel>
      </>;
    }}</Wait>
  </>;
}
function Cards({ children }) {
  const { t } = useContext(Fms), [all, setAll] = useState(false), list = [].concat(children);
  return <><div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,300px),1fr))", alignItems: "start" }}>{all ? list : list.slice(0, 12)}</div>{list.length > 12 && <button className="lk-hover" onClick={() => setAll(!all)} style={{ ...button(t), marginTop: 12 }}>{all ? "Show the first 12" : `Show all ${list.length}`}</button>}</>;
}
function Reminder({ id, title, text, note, person, mark, today, sent }) {
  const { t, go } = useContext(Fms), [show, setShow] = useState(false);
  return (
    <div style={{ border: `1px solid ${t.border}`, borderRadius: 12, padding: 14, minWidth: 0 }}>
      <div style={{ fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>{title}</div><Note style={{ margin: "2px 0 10px" }}>{note}{mark?.day === today && <><br />Opened in WhatsApp today by {mark.by}</>}</Note>
      <Row style={{ gap: 8 }}>
        {person?.phone ? <a className="lk-hover" href={waLink(person.phone, text)} target="_blank" rel="noopener noreferrer" onClick={() => sent(id)} style={{ ...button(t), textDecoration: "none", background: PAGE_COLOURS.survey, borderColor: PAGE_COLOURS.survey, color: t.onButton }}><MessageCircle size={15} /> Open in WhatsApp</a> : <button className="lk-hover" onClick={() => go("fms-doers")} style={button(t)}>Add number</button>}
        <button className="lk-hover" onClick={() => setShow(!show)} aria-expanded={show} style={button(t)}>{show ? "Hide message" : "Show message"}</button>
      </Row>
      {show && <pre style={{ margin: "12px 0 0", padding: 12, borderRadius: 10, background: t.hover, fontSize: 12.5, lineHeight: 1.55, fontFamily: "inherit", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{text}</pre>}
    </div>
  );
}
function Doers() {
  const { isAdmin, t, ui: { Panel }, view } = useContext(Fms), call = usePeriod(), people = useCall("people", [], isAdmin), [q, setQ] = useState(""), [saved, setSaved] = useState({}), [missing, setMissing] = useState(false);
  const personOf = (key) => saved[keyOf(key)] || people.data?.people[keyOf(key)] || {};
  const extra = !isAdmin || !people.data ? [] : [{ key: "empId", label: "Employee ID / WhatsApp number", value: (r) => personOf(r.id).phone || "", show: (r) => <Person id={r.id} name={r.name} person={personOf(r.id)} onSaved={(k, p) => { people.data.people[k] = p; setSaved((s) => ({ ...s, [k]: p })); }} /> }];
  return <>
    <Bar period={false} depts={deptsOf(call.data)}><Find q={q} setQ={setQ} what="name" />{isAdmin && <button className="lk-hover" aria-pressed={missing} onClick={() => setMissing(!missing)} style={button(t, missing)}>Without number</button>}</Bar>
    {!isAdmin ? <AdminOnly what="Names come from the FMS sheets. Employee IDs and WhatsApp numbers can be seen and added by the Admin." /> : people.error && <Failed call={people} />}
    <Wait call={call}>{(data) => {
      const keep = (r) => has(q, r.name) && (!missing || !personOf(r.id).phone), doers = rowsOf(data, "doer", { dept: view.dept }).filter((r) => r.doer).map((r) => ({ ...r, id: r.name })).filter(keep).sort((a, b) => a.name.localeCompare(b.name));
      const m = new Map(); for (const s of data.info) if (s.hod && inDept(data, s, view.dept)) { const k = keyOf(s.hod), r = m.get(k) || m.set(k, { key: k, id: HOD(s.hod), name: s.hod, depts: new Set(), systems: new Set() }).get(k); r.depts.add(s.dept); r.systems.add(s.name); }
      const heads = [...m.values()].filter(keep).sort((a, b) => a.name.localeCompare(b.name)), dept = { key: "dept", label: "Department", value: (r) => listed(r.depts), show: (r) => <div style={{ maxWidth: 220, whiteSpace: "normal" }}>{listed(r.depts)}</div> }, systems = { key: "systems", label: "Systems they work in", value: (r) => listed(r.systems), show: (r) => <div style={{ minWidth: 160, maxWidth: 320, whiteSpace: "normal" }}>{listed(r.systems)}</div> };
      return <>
        <Panel t={t} title={`HOD · ${heads.length}`}><Table limit={20} label="HOD" rows={heads} empty="Nobody matches." cols={[nameCol("HOD"), ...extra, dept, { ...systems, label: "Systems" }]} /></Panel>
        <Panel t={t} title={`Doers · ${doers.length}`}><Note style={{ marginBottom: 12 }}>With work in the chosen period ({day(data.start)} to {day(data.end)}) or with late work, names as written in the sheets.</Note><Table main limit={25} label="Doers" rows={doers} empty="No doer with this name." cols={[nameCol("Doer"), ...extra, dept, systems, { key: "overdue", label: "Late now", num: true, value: (r) => r.line[4], show: (r) => r.line[4].toLocaleString("en-IN") }]} /></Panel>
      </>;
    }}</Wait>
  </>;
}
function Person({ id, name, person, onSaved }) {
  const { t, api } = useContext(Fms), [form, setForm] = useState(null), [state, setState] = useState(""), now = form || { empId: person.empId || "", phone: person.phone || "" };
  const save = async (e) => { e.preventDefault(); setState("busy"); const r = await api("fms/call", { fn: "savePerson", args: [id, now] }); if (r?.ok) { onSaved(r.data.key, r.data.person); setForm(null); setState("Saved"); } else setState(r?.error || "Could not save."); };
  const set = (k) => (e) => { setForm({ ...now, [k]: e.target.value }); setState(""); };
  return (
    <form onSubmit={save} style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <input value={now.empId} onChange={set("empId")} placeholder="Employee ID" aria-label={`Employee ID of ${name}`} style={{ ...field(t), width: 112 }} />
      <input value={now.phone} onChange={set("phone")} type="tel" inputMode="tel" placeholder="WhatsApp number" aria-label={`WhatsApp number of ${name}`} style={{ ...field(t), width: 152 }} />
      {form && <button className="lk-hover" disabled={state === "busy"} style={{ ...button(t), background: t.button, color: t.onButton, borderColor: t.button }}>{state === "busy" ? "Saving…" : "Save"}</button>}
      {state && state !== "busy" && <span role="status" style={{ fontSize: 12.5, whiteSpace: "normal", color: state === "Saved" ? t.success : t.danger }}>{state}</span>}
    </form>
  );
}

/* ---- Ask FMS ---- */
function Ask() {
  const { t, ui: { Panel }, onAsk } = useContext(Fms), call = usePeriod(), [q, setQ] = useState("");
  const examples = useMemo(() => {
    if (!call.data) return [];
    const sys = rowsOf(call.data, "system").sort((a, b) => b.line[4] - a.line[4])[0], doer = rowsOf(call.data, "doer").filter((r) => r.doer).sort((a, b) => b.line[4] - a.line[4])[0], dept = rowsOf(call.data, "dept").sort(lowest).find((r) => r.score != null && !r.byPeople);
    return ["Which FMS has the most late work?", "Which doers have the most late FMS work?", "Where is FMS work stuck?", sys && `Late work in ${sys.name}`, doer && `FMS late work of ${doer.name}`, dept && `FMS score of ${dept.name} department`, "Which FMS has the lowest score?", "FMS work due today", sys && `How many stages are in ${sys.name}?`].filter(Boolean);
  }, [call.data]);
  const ask = (text) => { if (text.trim()) { onAsk(text.trim()); setQ(""); } };
  return <>
    <Bar period={false} />
    <Panel t={t} title="Ask about your systems">
      <form onSubmit={(e) => { e.preventDefault(); ask(q); }} style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} aria-label="Question about FMS" placeholder="Ask about late work, a system, a stage or a doer" style={{ ...field(t), flex: "1 1 240px", minHeight: 46, fontSize: 14 }} />
        <button className="lk-hover" disabled={!q.trim()} style={{ ...button(t), minHeight: 46, padding: "8px 22px", background: t.button, color: t.onButton, borderColor: t.button, opacity: q.trim() ? 1 : 0.5 }}><Send size={16} /> Ask</button>
      </form>
      <Note style={{ margin: "14px 0 10px" }}>The answer comes in the BSM Assistant chat. Or press an example:</Note>
      <Row>{examples.map((x) => <button key={x} className="lk-hover" onClick={() => ask(x)} style={{ ...button(t), whiteSpace: "normal", textAlign: "left" }}>{x}</button>)}</Row>
    </Panel>
  </>;
}

/* ---- Accuracy check ---- */
function Check() {
  const { t, ui: { Panel, tone }, view } = useContext(Fms), call = usePeriod(), [only, setOnly] = useState("");
  const result = (s) => (!s.check ? "No own score" : s.check.same ? "Same" : "Differs");
  return <>
    <Bar period={false} depts={deptsOf(call.data)}><Pick label="Result" value={only} onPick={setOnly} options={[["", "All"], ["Same", "Same"], ["Differs", "Differs"], ["No own score", "No own score"]]} /></Bar>
    <Wait call={call}>{(data) => {
      const list = data.info.filter((s) => s.has && inDept(data, s, view.dept)).map((s) => ({ ...s, key: s.id })), count = (r) => list.filter((s) => result(s) === r).length, rows = list.filter((s) => !only || result(s) === only).sort((a, b) => "DNS".indexOf(result(a)[0]) - "DNS".indexOf(result(b)[0]) || a.name.localeCompare(b.name));
      const pair = (k, label) => ({ key: k, label, num: true, value: (s) => (s.check ? s.check.own[k] : null), show: (s) => { const a = s.check?.own[k], b = s.check?.mine[k]; return !s.check ? "–" : a === b ? a.toLocaleString("en-IN") : <span style={{ color: tone.Poor.ink, fontWeight: 600 }}>{a.toLocaleString("en-IN")} / {b.toLocaleString("en-IN")}</span>; } });
      return <Panel t={t} title="Do the sheets' own scores say the same?">
        <Note style={{ marginBottom: 12 }}>The score tab in the sheet itself against the count of this dashboard, for the same days. <b>{count("Same")} the same, {count("Differs")} differ, {count("No own score")} without an own score.</b> Where two numbers stand together, the first is the sheet's and the second is ours. Nothing is changed in the sheet.</Note>
        <Table main limit={100} label="Accuracy check" rows={rows} empty="No system in this list." cols={[
          nameCol("System"), { key: "result", label: "Result", value: result, show: (s) => { const r = result(s); return <span style={{ color: r === "Same" ? tone.Good.ink : r === "Differs" ? tone.Poor.ink : t.sub, fontWeight: 700 }}>{r === "Same" ? "✓ Same" : r === "Differs" ? "✗ Differs" : r}</span>; } },
          { key: "own", label: "Sheet's score", num: true, value: (s) => (s.check ? ownScore(s.check.own) : null), show: (s) => two(s.check ? ownScore(s.check.own) : null) }, { key: "mine", label: "Our score", num: true, value: (s) => (s.check ? ownScore(s.check.mine) : null), show: (s) => two(s.check ? ownScore(s.check.mine) : null) }, { key: "ranking", label: "Ranking in the list", num: true, tip: "System Creation FMS, System Details", value: (s) => (s.ranking === "" || s.ranking == null ? null : Number(s.ranking)), show: (s) => s.ranking || "–" },
          pair("planned", "Planned"), pair("done", "Done"), pair("onTime", "On time"), { key: "days", label: "Days in the sheet", value: (s) => s.check?.start, show: (s) => (s.check ? `${day(s.check.start)} to ${day(s.check.end)}` : "–") }, { key: "dept", label: "Department" }, { key: "url", label: "Link", show: (s) => <ExtLink t={t} href={s.url}>Open</ExtLink> },
        ]} />
      </Panel>;
    }}</Wait>
  </>;
}

import { useRef, useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import { calm } from "../motion";
import { Trend } from "./ChatChart";
import { fetchReport } from "./chatApi";
import ChecklistDashboard from "./ChecklistDashboard";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FIRST = 10;
const n = (v) => Math.round(v).toLocaleString("en-IN");
const words = (lang) => (lang === "en"
  ? { good: "What went well", bad: "What lowered the score", act: "What to do next", issues: "Problems in the data", dash: "Dashboard", all: "All", year: "Year", month: "Month", doer: "Doer", dept: "Department", score: "Total score", tasks: "Total tasks", onTime: "On time", late: "Late", pending: "Pending", split: "Task status", top: "Top 5 doers", bottom: "Bottom 5 doers", closer: "closer to 0 is better", more: "Show all", less: "Show first 10", loading: "Updating..." }
  : { good: "Kya achha raha", bad: "Score kyu kam hua", act: "Ab kya karein", issues: "Data me dikkat", dash: "Dashboard", all: "Sabhi", year: "Year", month: "Month", doer: "Doer", dept: "Department", score: "Total score", tasks: "Total tasks", onTime: "On time", late: "Late", pending: "Pending", split: "Tasks ka status", top: "Top 5 doers", bottom: "Bottom 5 doers", closer: "0 ke paas matlab behtar", more: "Sabhi dekhein", less: "Pehle 10 dekhein", loading: "Update ho raha hai..." });

const look = (t, rating) => (rating === "Poor" ? [t.danger, XCircle] : rating === "Average" ? [t.warning, AlertCircle] : [t.success, CheckCircle2]);
function Rating({ t, rating }) {
  const [color, Icon] = look(t, rating);
  return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 600 }}><Icon size={14} color={color} aria-hidden="true" />{rating}</span>;
}

// In a list of pending tasks there is no score to explain.
const titles = (r) => { const w = words(r.lang); return r.view === "pending" ? { ...w, bad: r.lang === "en" ? "Why work is pending" : "Kaam pending kyu hai" } : w; };

// The whole answer as plain text, for the copy button.
export function reportText({ text, report: r }) {
  const w = titles(r), list = (title, items) => (items?.length ? `\n\n${title}\n${items.map((x) => `- ${x}`).join("\n")}` : "");
  const table = r.table ? `\n\n${[r.table.columns, ...r.table.rows].map((x) => x.join("\t")).join("\n")}` : "";
  return text + (r.empty ? "" : table + list(w.good, r.good) + list(w.bad, [...(r.bad || []), r.unknown].filter(Boolean)) + list(w.act, r.actions) + list(w.issues, r.issues));
}

const Box = ({ t, title, note, children }) => (
  <figure style={{ margin: 0, minWidth: 0, padding: "10px 12px", border: `1px solid ${t.border}`, borderRadius: 8, background: t.card }}>
    <figcaption style={{ marginBottom: 8, fontSize: 12.5, fontWeight: 600 }}>{title}{note && <span style={{ color: t.sub, fontWeight: 400 }}> · {note}</span>}</figcaption>
    {children}
  </figure>
);

const Reasons = ({ t, title, items, color }) => !items?.length ? null : (
  <section style={{ marginTop: 14 }}>
    <h4 style={{ margin: "0 0 5px", fontSize: 13.5, fontWeight: 700, display: "flex", alignItems: "center", gap: 7 }}><span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 3, background: color }} />{title}</h4>
    <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
  </section>
);

// Bar length is the score as a percentage (100% = score 0). Colour follows the rating, which is also in the tooltip and key.
function Ranks({ t, points, from = 1, step = 1 }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "auto minmax(0,42%) 1fr auto", columnGap: 8, rowGap: 3, alignItems: "center", fontSize: 12 }}>
      {points.map((p, i) => (
        <div key={p.x} title={`${p.x}: ${p.s} (${p.percent.toFixed(1)}%, ${p.rating})`} style={{ display: "contents", fontWeight: p.me ? 700 : 400 }}>
          <span style={{ color: t.sub, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{from + i * step}</span>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: "22px" }}>{p.x}</span>
          <span aria-hidden="true" style={{ height: 12, borderRadius: 4, background: t.track }}><span className="lk-bar" style={{ display: "block", transformOrigin: "left", height: "100%", width: `${Math.min(100, Math.max(0, p.percent))}%`, borderRadius: 4, background: look(t, p.rating)[0] }} /></span>
          <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{p.s}</span>
        </div>
      ))}
    </div>
  );
}
const Key = ({ t }) => (
  <div style={{ display: "flex", flexWrap: "wrap", gap: "2px 12px", marginTop: 8, fontSize: 11.5, color: t.sub }}>
    {[[t.success, "Good 75%+"], [t.warning, "Average 60-74%"], [t.danger, "Poor < 60%"]].map(([c, l]) => <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 3, background: c }} />{l}</span>)}
  </div>
);

function Donut({ t, w, total }) {
  const data = [[w.onTime, total.onTime, t.success], [w.late, total.late, t.warning], [w.pending, total.pending, t.danger]].map(([name, v, color]) => ({ name, value: Math.max(0, v), color }));
  const sum = data.reduce((s, d) => s + d.value, 0) || 1, pct = (v) => `${((v / sum) * 100).toFixed(1)}%`;
  const tip = ({ active, payload }) => (active && payload?.length ? <div style={{ padding: "6px 10px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 12 }}><b>{n(payload[0].value)}</b> <span style={{ color: t.sub }}>{payload[0].name} · {pct(payload[0].value)}</span></div> : null);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <div aria-hidden="true" style={{ width: 130, height: 130, flex: "none" }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={40} outerRadius={62} startAngle={90} endAngle={-270} stroke={t.card} strokeWidth={2} isAnimationActive={!calm()} animationDuration={600}>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip content={tip} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div style={{ flex: 1, minWidth: 0, display: "grid", gap: 7, fontSize: 12.5 }}>
        {data.map((d) => (
          <div key={d.name} style={{ display: "flex", alignItems: "baseline", gap: 7 }}>
            <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 3, background: d.color }} />
            <span style={{ flex: 1 }}>{d.name}</span>
            <span style={{ fontVariantNumeric: "tabular-nums" }}><b>{n(d.value)}</b> <span style={{ color: t.sub }}>{pct(d.value)}</span></span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Filters({ t, w, report, apiUrl, onChange }) {
  const [state, setState] = useState({}), turn = useRef(0);
  const { sel, options } = report;
  const pick = async (change) => {
    const next = { ...sel, ...change }, mine = ++turn.current;
    if (change.year === "") next.month = "";
    if (next.year || next.month || "year" in change) next.start = next.end = "";
    setState({ busy: true });
    try {
      const r = await fetchReport(apiUrl, { ...next, lang: report.lang });
      if (mine === turn.current) { setState({}); onChange(r); }
    } catch (e) { if (mine === turn.current) setState({ error: e instanceof TypeError || e instanceof SyntaxError ? "Could not reach the server. Please try again." : e.message }); }
  };
  const list = [
    ["year", w.year, options.years.map((y) => [y, y]), sel.start || sel.end ? report.period : w.all],
    ["month", w.month, MONTHS.map((m, i) => [i + 1, m]), w.all],
    ...(options.depts ? [["dept", w.dept, options.depts.map((d) => [d, d]), w.all]] : []),
    ["doer", w.doer, options.doers.map((d) => [d, d]), w.all],
  ];
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 8 }}>
        {list.map(([key, label, opts, none]) => (
          <label key={key} style={{ minWidth: 0, fontSize: 11.5, color: t.sub }}>{label}
            <select value={sel[key]} onChange={(e) => pick({ [key]: e.target.value })} style={{ display: "block", width: "100%", height: 36, marginTop: 3, padding: "0 6px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontFamily: "inherit" }}>
              <option value="">{none}</option>
              {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div role="status" style={{ fontSize: 12, color: state.error ? t.danger : t.sub }}>{state.busy ? w.loading : state.error || ""}</div>
    </>
  );
}

function Dashboard({ t, w, report: r }) {
  const [all, setAll] = useState(false);
  const s = r.total, pts = r.ranking.points, mine = pts.findIndex((p) => p.me);
  const cards = [[w.tasks, n(s.planned)], [w.onTime, n(s.onTime), t.success], [w.late, n(s.late), t.warning], [w.pending, n(s.pending), t.danger]];
  const card = { minWidth: 0, padding: "9px 12px", border: `1px solid ${t.border}`, borderRadius: 8, background: t.card };
  const low = pts.slice(Math.max(5, pts.length - 5)).reverse();
  return (
    <>
      <div style={{ ...card, display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 12px" }}>
        <span style={{ fontSize: 12, color: t.sub, width: "100%" }}>{w.score} · {r.who}</span>
        <span style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.2 }}>{s.score.toFixed(2)}</span>
        <span style={{ color: t.sub }}>{s.percent.toFixed(1)}%</span><Rating t={t} rating={s.rating} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
        {cards.map(([l, v, c]) => <div key={l} style={card}><div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: t.sub }}>{c && <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 3, background: c }} />}{l}</div><div style={{ fontSize: 18, fontWeight: 700 }}>{v}</div></div>)}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 8, alignItems: "start" }}>
        {r.trend.points.length > 1 && <Box t={t} title={r.trend.title} note={w.closer}><Trend t={t} chart={{ metric: "Score", points: r.trend.points }} /></Box>}
        <Box t={t} title={w.split}><Donut t={t} w={w} total={s} /></Box>
        {pts.length > 5 && <Box t={t} title={w.top}><Ranks t={t} points={pts.slice(0, 5)} /></Box>}
        {pts.length > 5 && <Box t={t} title={w.bottom}><Ranks t={t} points={low} from={pts.length} step={-1} /></Box>}
        {pts.length > 1 && (
          <Box t={t} title={r.ranking.title} note={mine >= 0 ? `${mine + 1} / ${pts.length}` : w.closer}>
            <Ranks t={t} points={all ? pts : pts.slice(0, FIRST)} />
            {!all && mine >= FIRST && <div style={{ marginTop: 6, paddingTop: 6, borderTop: `1px solid ${t.border}` }}><Ranks t={t} points={[pts[mine]]} from={mine + 1} /></div>}
            <Key t={t} />
            {pts.length > FIRST && <button onClick={() => setAll(!all)} aria-expanded={all} style={{ marginTop: 8, minHeight: 32, padding: "0 10px", border: `1px solid ${t.border}`, borderRadius: 8, background: "transparent", color: t.text, fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>{all ? w.less : `${w.more} (${pts.length})`}</button>}
          </Box>
        )}
      </div>
    </>
  );
}

// Order: total score (the message text above), table, reasons, actions, dashboard.
export default function ReportView({ t, report: r, apiUrl, onChange, Table }) {
  const w = titles(r);
  return (
    <div style={{ whiteSpace: "normal" }}>
      {!r.empty && r.table && <Table t={t} table={r.table} />}
      {!r.empty && (
        <>
          <Reasons t={t} title={w.good} items={r.good} color={t.success} />
          <Reasons t={t} title={w.bad} items={r.bad} color={t.danger} />
          {r.unknown && <p style={{ margin: "8px 0 0", fontSize: 12.5, color: t.sub }}>{r.unknown}</p>}
          <Reasons t={t} title={w.act} items={r.actions} color={t.primary} />
          <Reasons t={t} title={w.issues} items={r.issues} color={t.warning} />
        </>
      )}
      {r.type === "compare" ? r.items.length > 0 && <div style={{ marginTop: 14 }}><Box t={t} title="Score" note={w.closer}><Ranks t={t} points={r.items} /><Key t={t} /></Box></div> : (
        <section aria-label={w.dash} style={{ marginTop: 16, display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 8 }}>
          <h4 style={{ margin: 0, fontSize: 13.5, fontWeight: 700 }}>{w.dash}</h4>
          <Filters t={t} w={w} report={r} apiUrl={apiUrl} onChange={onChange} />
          {r.type === "checklist" ? <ChecklistDashboard t={t} dashboard={r.dashboard} Table={Table} /> : !r.empty && <Dashboard t={t} w={w} report={r} />}
        </section>
      )}
    </div>
  );
}

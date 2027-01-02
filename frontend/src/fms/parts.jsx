// Building blocks of the FMS pages: loading, the period bar, the tables and the list of jobs behind a number.
import { Fragment, useContext, createContext, useEffect, useRef, useState } from "react";
import { ArrowUpDown, ChevronDown, ChevronUp, RefreshCw, X } from "lucide-react";
import { Bones, Expand, Reveal, Score, SlideRows, Spin } from "../motion";
import { ExtLink, useBoxWidth } from "../DepartmentSystems";
import { PERIODS, datesOf, day, delayOf, level, plural, todayIst, two } from "./numbers";

export const Fms = createContext(null); // { t, ui, api, isAdmin, onLogin, showJobs, view, setView }

/* ---- loading: every answer is kept until the sheets were read again ---- */
const kept = new Map(), waiting = new Set();
let version = 0;
export const forget = () => { version++; kept.clear(); waiting.forEach((f) => f(version)); };
export function useCall(fn, args, on = true) {
  const { api } = useContext(Fms), key = JSON.stringify([fn, args]), [v, setV] = useState(version);
  const [state, setState] = useState(() => ({ key, data: kept.get(key) })), shown = state.key === key ? state : { ...state, busy: true };
  useEffect(() => { waiting.add(setV); return () => { waiting.delete(setV); }; }, []);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    if (!on) return;
    if (kept.has(key)) { setState({ key, data: kept.get(key) }); return; }
    let gone = false; const asked = version;
    setState((s) => ({ key, data: s.data, busy: true }));
    api("fms/call", { fn, args }).then((r) => {
      if (r?.ok && asked === version) kept.set(key, r.data);
      if (!gone) setState((s) => (r?.ok ? { key, data: r.data } : { key, data: s.data, error: r?.error || "The FMS numbers could not be loaded." }));
    });
    return () => { gone = true; };
  }, [key, v, on, again]);
  return { ...shown, retry: () => setAgain(again + 1) };
}

/* ---- small things ---- */
export const button = (t, on) => ({ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minHeight: 40, padding: "8px 15px", borderRadius: 22, border: `1px solid ${on ? t.primary : t.border}`, background: on ? `${t.primary}14` : t.card, color: on ? t.primary : t.text, fontSize: 13, fontWeight: on ? 600 : 500, fontFamily: "inherit", cursor: "pointer", whiteSpace: "nowrap" });
export const field = (t) => ({ minHeight: 40, boxSizing: "border-box", padding: "8px 14px", borderRadius: 22, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontFamily: "inherit", minWidth: 0 });
export const Note = ({ children, style }) => { const { t } = useContext(Fms); return <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.55, color: t.sub, ...style }}>{children}</p>; };
export const Row = ({ children, style }) => <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", ...style }}>{children}</div>;
export function Failed({ call }) {
  const { t } = useContext(Fms);
  return <div role="alert" style={{ fontSize: 13.5, color: t.danger }}>{call.error} <button onClick={call.retry} style={{ border: "none", background: "none", padding: "8px 4px", color: t.primary, fontWeight: 600, fontSize: 13.5, fontFamily: "inherit", cursor: "pointer" }}>Try again</button></div>;
}
// Shows `children(data)` as soon as there is data; old numbers stay in view, a little paler, while new ones load.
export function Wait({ call, children, label = "Loading FMS numbers…" }) {
  const { ui: { Panel }, t } = useContext(Fms);
  if (!call.data) return <Panel t={t}>{call.error ? <Failed call={call} /> : <Bones label={label} />}</Panel>;
  return <div className="lk-page-part" aria-busy={!!call.busy} style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0, opacity: call.busy ? 0.6 : 1, transition: "opacity var(--lk-fast) ease" }}>{call.error && <Failed call={call} />}{children(call.data)}</div>;
}
export function Badge({ value }) {
  const { ui } = useContext(Fms), l = level(value);
  return l ? <span style={{ padding: "2px 9px", borderRadius: 20, fontSize: 11.5, fontWeight: 700, background: ui.tone[l].bg, color: ui.tone[l].fg }}>{l}</span> : "–";
}
export const toneOf = (ui, s) => (s == null ? null : { background: ui.tone[level(s)].bg, color: ui.tone[level(s)].fg });
export function Num({ n, open, color }) { // a number; pressing it shows the jobs behind it
  const text = n.toLocaleString("en-IN");
  return n && open ? <button className="lk-jobs" onClick={(e) => { e.stopPropagation(); open(); }} title="Show these jobs" style={{ color: color || "inherit" }}>{text}</button> : <span style={n && color ? { color, fontWeight: 600 } : undefined}>{text}</span>;
}

/* ---- the bar on top of the pages: period, department, reading the sheets ---- */
const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60_000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`; };
function Reading() {
  const { t, api } = useContext(Fms), [s, setS] = useState(null), last = useRef(null), news = useRef(0), [pressed, setPressed] = useState("");
  const ask = (fn) => api("fms/call", { fn, args: [] }).then((r) => {
    if (!r?.ok) return null;
    const done = r.data.reading?.done || 0;
    if (last.current && r.data.readAt !== last.current.readAt) { news.current = 0; forget(); }
    else if (done >= news.current + 12) { news.current = done; forget(); } // while the sheets are read, the numbers come in bit by bit
    last.current = r.data; setS(r.data); return r.data;
  });
  useEffect(() => { ask("status"); }, []);
  useEffect(() => { const id = setInterval(() => { if (!document.hidden) ask("status"); }, s?.reading ? 5000 : 120_000); return () => clearInterval(id); }, [!!s?.reading]);
  const read = async () => { setPressed(""); const r = await ask("read"); setPressed(!r ? "The server did not answer. Try again." : r.reading ? "" : "Read only a few minutes ago."); };
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
      <button className="lk-hover" onClick={read} disabled={!!s?.reading} style={{ ...button(t), cursor: s?.reading ? "wait" : "pointer" }}><Spin busy={!!s?.reading}><RefreshCw size={15} /></Spin> {s?.reading ? "Reading sheets…" : "Read sheets now"}</button>
      <span role="status" style={{ fontSize: 12.5, color: t.sub }}>{s?.reading ? (s.reading.total ? `${s.reading.done} of ${s.reading.total}` : "Starting…") : pressed || (s?.readAt ? `Sheets read ${ago(s.readAt)}` : "")}</span>
    </span>
  );
}
export function Bar({ depts, period = true, children }) {
  const { t, view, setView } = useContext(Fms), today = todayIst();
  const set = (x) => setView({ ...view, ...x });
  const choose = (kind) => { if (kind === "own") return set({ kind }); const [start, end] = datesOf(kind, today); set({ kind, start, end }); };
  const wrong = !view.start || !view.end ? "Choose both dates." : view.start > view.end ? "The From date is after the To date." : view.end > today ? "The To date can't be after today." : "";
  return (
    <div className="lk-fms-bar" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
      {period && <select className="lk-hover" aria-label="Period" value={view.kind} onChange={(e) => choose(e.target.value)} style={field(t)}>{PERIODS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>}
      {period && view.kind === "own" && [["From", "start"], ["To", "end"]].map(([label, k]) => (
        <label key={k} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: t.sub }}>{label}<input type="date" value={view[k]} max={today} onChange={(e) => set({ [k]: e.target.value })} style={field(t)} /></label>
      ))}
      {depts && <select className="lk-hover" aria-label="Department" value={view.dept} onChange={(e) => set({ dept: e.target.value })} style={{ ...field(t), maxWidth: 220 }}><option value="">All departments</option>{depts.map((d) => <option key={d}>{d}</option>)}</select>}
      {children}
      <Reading />
      {period && (wrong && view.kind === "own" ? <span role="alert" style={{ fontSize: 12.5, color: t.danger }}>{wrong}</span> : <span style={{ fontSize: 12.5, color: t.sub }}>{day(view.start)} to {day(view.end)}</span>)}
    </div>
  );
}

/* ---- tables ---- */
let exported = null; // what "Export Report" saves: the first table of the page that is open
export const fmsExport = () => exported?.() || { title: "FMS Report", cols: ["FMS"], rows: [] };

// cols: { key, label, value(row), show(row), num, style(row), tip }. detail(row): what opens below a row.
export function Table({ cols, rows, label, detail, empty = "Nothing to show.", limit = 50, order, main, inner }) {
  const { t } = useContext(Fms), box = useRef(null), width = useBoxWidth(box);
  const [sort, setSort] = useState(order || null), [open, setOpen] = useState(null), [all, setAll] = useState(false);
  const value = (c, r) => (c.value ? c.value(r) : r[c.key]);
  const by = sort && cols.find((c) => c.key === sort.key);
  const list = by ? [...rows].sort((a, b) => { const x = value(by, a), y = value(by, b); return x == null || x === "" ? (y == null || y === "" ? 0 : 1) : y == null || y === "" ? -1 : (typeof x === "number" ? x - y : String(x).localeCompare(String(y))) * (sort.down ? -1 : 1); }) : rows;
  const shown = all ? list : list.slice(0, limit);
  const plain = (v) => (v == null ? "" : typeof v === "number" ? Math.round(v * 100) / 100 : v);
  useEffect(() => {
    if (!main) return;
    const mine = () => ({ title: `FMS: ${label}`, cols: cols.map((c) => c.label), rows: list.map((r) => cols.map((c) => plain(value(c, r)))) });
    exported = mine;
    return () => { if (exported === mine) exported = null; };
  });
  const cell = { padding: "9px 12px", borderTop: `1px solid ${t.border}`, whiteSpace: "nowrap", fontSize: 12.5 };
  const head = { ...cell, borderTop: "none", fontSize: 11.5, fontWeight: 700, color: t.header, background: t.hover, position: "sticky", top: 0 };
  const sticky = { position: "sticky", left: 0, zIndex: 1, background: t.card, boxShadow: `1px 0 0 ${t.border}` };
  const name = { width: "max-content", maxWidth: "min(38vw, 300px)", whiteSpace: "normal", overflowWrap: "anywhere" };
  const press = (c) => setSort(sort?.key === c.key ? { key: c.key, down: !sort.down } : { key: c.key, down: !!c.num && c.key !== "score" });
  const line = (r) => {
    const on = open === r.key, toggle = detail && (() => setOpen(on ? null : r.key));
    return (
      <Fragment key={r.key}>
        <tr className="lk-row" onClick={toggle || undefined} style={toggle ? { cursor: "pointer" } : undefined}>
          {cols.map((c, i) => {
            const v = c.show ? c.show(r) : value(c, r) ?? "–";
            return <td key={c.key} style={{ ...cell, textAlign: c.num ? "right" : "left", ...(i === 0 && { ...sticky, fontWeight: 600 }), ...c.style?.(r) }}>
              {i === 0 ? (toggle ? <button className="lk-open" aria-expanded={on} onClick={(e) => { e.stopPropagation(); toggle(); }} style={name}><span aria-hidden="true" style={{ display: "inline-block", marginRight: 7, color: t.sub, fontSize: 10, transition: "transform var(--lk-base) var(--lk-move)", transform: on ? "rotate(90deg)" : "none" }}>▶</span>{v}</button> : <div style={name}>{v}</div>) : v}
            </td>;
          })}
        </tr>
        {detail && <Expand open={on} wrap={(x) => <tr><td className="lk-unfold-cell" colSpan={cols.length}>{x}</td></tr>}>{on ? <Inside>{detail(r)}</Inside> : null}</Expand>}
      </Fragment>
    );
  };
  const body = <>{!shown.length && <tr><td colSpan={cols.length} style={{ ...cell, borderTop: "none", color: t.sub, whiteSpace: "normal" }}>{empty}</td></tr>}{shown.map(line)}</>;
  return (
    <div ref={box} style={{ minWidth: 0, ...(inner && width && { maxWidth: width }) }}>
      <div className="lk-scroll lk-systems" role="region" aria-label={label} tabIndex={0} style={{ overflowX: "auto", border: `1px solid ${t.border}`, borderRadius: 10, background: t.card }}>
        <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", color: t.text }}>
          <thead><tr>{cols.map((c, i) => (
            <th key={c.key} className={i ? undefined : "lk-corner"} scope="col" title={c.tip} aria-sort={sort?.key === c.key ? (sort.down ? "descending" : "ascending") : undefined} style={{ ...head, textAlign: c.num ? "right" : "left", ...(i === 0 && { ...sticky, background: t.hover, zIndex: 2, position: "sticky" }) }}>
              <button className="lk-sort" onClick={() => press(c)}>{c.label}{sort?.key === c.key ? (sort.down ? <ChevronDown size={13} /> : <ChevronUp size={13} />) : <ArrowUpDown size={11} style={{ opacity: 0.4 }} />}</button>
            </th>
          ))}</tr></thead>
          {inner ? <tbody>{body}</tbody> : <SlideRows order={shown.map((r) => r.key).join("|")}>{body}</SlideRows>}
        </table>
      </div>
      {list.length > limit && <button onClick={() => setAll(!all)} style={{ ...button(t), marginTop: 10 }}>{all ? `Show the first ${limit}` : `Show all ${list.length.toLocaleString("en-IN")}`}</button>}
    </div>
  );
}
// Keeps what is opened below a row as wide as the visible part of the table.
function Inside({ children }) {
  const { t } = useContext(Fms), box = useRef(null), width = useBoxWidth(box);
  return <div ref={box} onClick={(e) => e.stopPropagation()} style={{ position: "sticky", left: 0, width: width ? `${width}px` : "100%", maxWidth: "100%", boxSizing: "border-box", padding: "12px 14px 16px", background: t.bg, borderTop: `1px solid ${t.border}`, display: "flex", flexDirection: "column", gap: 12, cursor: "default" }}>{children}</div>;
}

// Score, change and counts: the same columns in every table. pick(row) tells whose jobs a pressed number shows.
export function useNumbers(pick) {
  const { t, ui, showJobs } = useContext(Fms);
  const count = (key, label, i, what, color, tip) => ({ key, label, num: true, tip, value: (r) => r.line[i], show: (r) => <Num n={r.line[i]} color={color} open={pick && (() => showJobs({ ...pick(r), what }, `${r.name}: ${label.toLowerCase()}`, r.line[i]))} /> });
  return [
    { key: "score", label: "Score", num: true, tip: "0 is the best", value: (r) => r.score, show: (r) => <Score value={r.score == null ? null : two(r.score)} />, style: (r) => ({ ...toneOf(ui, r.score), fontWeight: 700 }) },
    { key: "change", label: "Change", num: true, tip: "Against the same number of days before", value: (r) => r.change, show: (r) => <Change v={r.change} /> },
    count("planned", "Planned", 0, "planned"), count("onTime", "On time", 1, "onTime"), count("late", "Late", 2, "late"), count("pending", "Pending", 3, "pending"),
    { key: "delay", label: "Average delay", num: true, tip: "Days, of the jobs that are behind their plan", value: (r) => delayOf(r.line), show: (r) => { const d = delayOf(r.line); return d == null ? "–" : `${d.toFixed(1)} days`; } },
    count("overdue", "Late now", 4, "overdue", t.danger, "Open jobs whose Plan date has passed, from any week"),
  ];
}
export function Change({ v }) {
  const { t, ui } = useContext(Fms);
  if (v == null) return <span style={{ color: t.sub }}>–</span>;
  const same = Math.abs(v) < 0.005;
  return <span style={{ color: same ? t.sub : ui.tone[v > 0 ? "Good" : "Poor"].ink, fontWeight: 600 }}>{same ? "0.00" : `${v > 0 ? "▲ +" : "▼ "}${v.toFixed(2)}`}</span>;
}
export const worstCol = { key: "worst", label: "Most delayed open job", value: (r) => r.worst?.days ?? null, show: (r) => (r.worst ? <><RowLink w={r.worst} /> <span style={{ opacity: 0.75 }}>{r.worst.stage?.name?.slice(0, 40)}</span></> : "–") };
export function RowLink({ w }) {
  const { t } = useContext(Fms);
  return <ExtLink t={t} href={`https://docs.google.com/spreadsheets/d/${w.id}/edit${w.stage?.gid != null ? `#gid=${w.stage.gid}&range=${w.stage.planned}${w.row}` : ""}`}>{plural(w.days, "day")}</ExtLink>;
}

/* ---- the jobs behind a number ---- */
export function Jobs({ ask, onClose }) {
  const { t } = useContext(Fms), call = useCall("jobs", [ask?.filter], !!ask), close = useRef(null);
  useEffect(() => {
    if (!ask) return;
    const back = document.activeElement, esc = (e) => { if (e.key === "Escape") onClose(); };
    close.current?.focus(); addEventListener("keydown", esc);
    return () => { removeEventListener("keydown", esc); back?.focus?.(); };
  }, [ask]);
  const late = ask?.filter.what === "overdue";
  const cols = [
    { key: "system", label: "System" }, { key: "stage", label: "Stage", show: (r) => <div style={{ maxWidth: 260, whiteSpace: "normal" }}>{r.stage}</div> }, { key: "doer", label: "Doer", show: (r) => r.doer || "–" },
    { key: "planned", label: "Plan date", show: (r) => day(r.planned) }, ...(late ? [] : [{ key: "actual", label: "Actual date", show: (r) => day(r.actual) }]),
    { key: "days", label: late ? "Late by (days)" : "Delay (days)", num: true }, { key: "row", label: "In the sheet", num: true, show: (r) => <ExtLink t={t} href={r.url}>Row {r.row}</ExtLink> },
  ];
  return (
    <Reveal open={!!ask}>{ask && (
      <div className="lk-modal-backdrop" onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", padding: 20 }}>
        <div className="lk-admin-modal" role="dialog" aria-modal="true" aria-label={ask.title} onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 980, maxHeight: "86dvh", overflowY: "auto", boxSizing: "border-box", background: t.card, color: t.text, borderRadius: 16, padding: 20 }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
            <h3 style={{ margin: 0, flex: 1, fontSize: 16, fontWeight: 600 }}>{ask.title}</h3>
            <button ref={close} onClick={onClose} aria-label="Close" style={{ ...button(t), width: 40, padding: 0, borderRadius: "50%" }}><X size={17} /></button>
          </div>
          {call.error ? <Failed call={call} /> : !call.data || call.busy ? <Bones label="Finding the jobs…" /> : <>
            <Table inner label={ask.title} cols={cols} rows={call.data.rows.map((r, i) => ({ ...r, key: i }))} empty="The work tabs of the sheet give no single jobs for this number." />
            <Note style={{ marginTop: 10 }}>{call.data.total > call.data.rows.length ? `The first ${call.data.rows.length} of ${call.data.total.toLocaleString("en-IN")} jobs. ` : ""}{ask.count != null && ask.count !== call.data.total && call.data.total > 0 ? `The number was ${ask.count.toLocaleString("en-IN")}: the sheet's own total and its work tabs do not count exactly the same jobs. ` : ""}A press on the row number opens that row in the Google Sheet.</Note>
          </>}
        </div>
      </div>
    )}</Reveal>
  );
}
export const fmsCss = (t) => `
  .lk-scroll.lk-systems{margin:0!important;padding:0!important}.lk-systems thead th.lk-corner{z-index:21!important}
  .lk-jobs{border:none;background:none;margin:-9px -6px;padding:9px 6px;min-width:36px;min-height:36px;font:inherit;text-align:right;text-decoration:underline dotted;text-underline-offset:3px;cursor:pointer}
  .lk-open{border:none;background:none;padding:4px 0;min-height:32px;color:inherit;font:inherit;text-align:left;cursor:pointer}
  .lk-sort{display:inline-flex;align-items:center;gap:4px;border:none;background:none;padding:0;color:inherit;font:inherit;white-space:nowrap;cursor:pointer}
  @media(hover:hover){.lk-systems .lk-row:hover>td:not([style*="rgba("]){background:${t.hover}!important}.lk-jobs:hover{text-decoration-style:solid}}
  .lk-fms-two{display:grid;gap:20px;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr))}
  .lk-fms-two>*{min-width:0}
  @media(max-width:640px){.lk-fms-bar>*{flex:1 1 140px}.lk-sort{min-height:36px}.lk-open{min-height:36px}}
`;

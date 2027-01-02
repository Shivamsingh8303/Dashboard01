// Work in a Checklist or FMS without opening the Google Sheet. It opens with the work of this month, today
// first. "Sheet view" has the columns of the sheet; "Short view" has the main columns of one step. The pencil opens the row. The server (backend/work) writes changes into that sheet.
import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, ExternalLink, Pencil, RefreshCw } from "lucide-react";
import { ButtonSpin, Spin, Toast } from "./motion";
import { Button, ErrorState, Field, SearchBox, SidePanel, Skeleton } from "./ui/kit";
import "./work.css";
import ShareAddress from "./ShareAddress";

const VIEWS = [["due", "Due till today"], ["open", "All pending"], ["all", "Everything"]];
const PAGE = 40, CHIPS = 7;
const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const nowIso = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth(), d.getDate()); };
const start = () => ({ view: "all", name: "", step: 0, q: "", from: 0, span: "month", day: nowIso() });
const SPANS = [["day", "Today"], ["month", "This month"], ["year", "This year"], ["all", "All dates"]];
// The first and last day of the chosen day, month or year; `move` steps to the one before or after.
function range(span, day, move = 0) {
  const [y, m, d] = day.split("-").map(Number);
  if (span === "all") return {};
  if (span === "day") return { start: iso(y, m - 1, d + move), end: iso(y, m - 1, d + move) };
  return span === "month" ? { start: iso(y, m - 1 + move, 1), end: iso(y, m + move, 0) } : { start: iso(y + move, 0, 1), end: iso(y + move, 11, 31) };
}
const nameOf = (span, day) => (span === "all" ? "All dates" : new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", year: "numeric", ...(span !== "year" && { month: "long" }), ...(span === "day" && { day: "numeric" }) }));
// The part of a row in the totals above the list. The same rules as on the server.
function part(row, step, { start: a, end: b }) {
  const [plan, actual] = row.days[step.n], isOpen = row.open.includes(step.n), now = nowIso(), out = { total: 0, done: 0, late: 0, pending: 0, onTime: 0, lateDone: 0, counted: 0 };
  if (!plan || (a && plan < a) || (b && plan > b)) return out;
  const tooLate = !!actual && actual > plan;
  out.total = 1; out.done = +!isOpen; out.late = +(isOpen ? plan < now : tooLate); out.pending = +(isOpen && plan <= now);
  if (plan <= now && !/^not required$/i.test(row.cells[step.status]?.v || "")) { out.counted = 1; if (!isOpen) out[tooLate ? "lateDone" : "onTime"] = 1; }
  return out;
}
const scoreOf = (s) => (s.counted ? ((s.onTime + s.lateDone / 2) / s.counted - 1) * 100 : null); // 0 is best, -100 is lowest
const FINISHED = /^(done|yes|true|completed?)$/i;
const num = (n) => Number(n || 0).toLocaleString("en-US");
const dayOf = (iso) => Date.parse(`${iso}T00:00:00Z`) / 864e5;
const today = () => { const d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
const nice = (iso) => { // "20 Sep", with the year when it is another one
  if (!iso) return "–";
  const d = new Date(`${iso}T00:00:00Z`), other = d.getUTCFullYear() !== new Date().getFullYear();
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC", ...(other && { year: "numeric" }) });
};
function timing([plan, actual], open) {
  if (!plan || (!actual && !open)) return { text: "–" };
  const n = (actual ? dayOf(actual) : today()) - dayOf(plan), days = `${Math.abs(n)} day${Math.abs(n) === 1 ? "" : "s"}`;
  if (actual) return n > 0 ? { text: `${days} late`, bad: true } : { text: n ? `${days} early` : "On time" };
  return n > 0 ? { text: `${days} late`, bad: true } : { text: n ? `in ${days}` : "Due today" };
}

// One value in the edit window. A value without `edit` is filled in by the sheet itself.
function Value({ cell, label, draft, onChange }) {
  const value = draft ?? (cell.edit === "date" ? cell.day || "" : cell.v);
  if (!cell.edit) return <div className="fu-fixed"><span>{label}</span>{cell.link ? <a className="ui-link" href={cell.link} target="_blank" rel="noopener noreferrer">{cell.v}</a> : cell.v || "–"}</div>;
  return <Field label={label}>{(p) => {
    const props = { ...p, value, onChange: (e) => onChange(e.target.value), className: draft !== undefined ? "changed" : undefined };
    return cell.edit === "list" ? <select {...props}><option value="">–</option>{(!value || cell.options.includes(value) ? cell.options : [value, ...cell.options]).map((o) => <option key={o}>{o}</option>)}</select>
      : cell.edit === "date" ? <input type="date" {...props} />
        : cell.v.length > 45 || /remark|task|description/i.test(label) ? <textarea rows={2} maxLength={2000} {...props} /> : <input maxLength={2000} {...props} />;
  }}</Field>;
}

function EditRow({ tab, steps, row, busy, error, onSave, onClose }) {
  const [draft, setDraft] = useState({}), count = Object.keys(draft).length;
  const set = (c, v) => setDraft((d) => { const n = { ...d, [c]: v }, x = row.cells[c]; if (v === (x.edit === "date" ? x.day || "" : x.v)) delete n[c]; return n; });
  const block = (title, from, to) => (
    <section className="fu-block"><h3>{title}</h3>
      <div className="fu-fields">{Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((c) => tab.labels[c]).map((c) => <Value key={c} cell={row.cells[c]} label={tab.labels[c]} draft={draft[c]} onChange={(v) => set(c, v)} />)}</div>
    </section>
  );
  return (
    <SidePanel title={row.cells[tab.main.item]?.v || "Edit"} text={`Row ${row.row} of the sheet`} onClose={onClose} before={() => !busy && (!count || window.confirm("Changes that are not saved will be lost. Close?"))}
      foot={(close) => <>{error && <p role="alert" className="fu-bad" style={{ flex: "1 1 100%", margin: 0 }}>{error}</p>}<Button onClick={close} disabled={busy}>Cancel</Button><Button look="main" busy={busy} disabled={!count} onClick={() => onSave(draft)}>Save</Button></>}>
      {steps.map((s) => <div key={s.n}>{block(s.what || "Work", s.start, s.end)}</div>)}
      {block("Details", 0, tab.base - 1)}
    </SidePanel>
  );
}

export default function WorkPage({ t, api, system, onExpired }) {
  const id = /\/spreadsheets\/d\/([\w-]+)/.exec(system.fileUrl)?.[1];
  const [tabs, setTabs] = useState(null), [at, setAt] = useState(0), [list, setList] = useState(null), [problem, setProblem] = useState(null);
  const [f, setF] = useState(start), [typed, setTyped] = useState("");
  const [saving, setSaving] = useState(0), [loading, setLoading] = useState(false), [note, setNote] = useState(null), [stepEdit, setStepEdit] = useState(null), [edit, setEdit] = useState(null), [editError, setEditError] = useState("");
  const [narrow, setNarrow] = useState(() => matchMedia("(max-width:760px)").matches);
  const [asSheet, setAsSheet] = useState(() => { try { const x = localStorage.getItem("lk-work-view"); if (x) return x === "sheet"; } catch { /* private window */ } return !matchMedia("(max-width:760px)").matches; });
  const chooseView = (x) => { setAsSheet(x); try { localStorage.setItem("lk-work-view", x ? "sheet" : "short"); } catch { /* only for this visit */ } };
  const turn = useRef(0), tab = tabs?.[at], step = tab?.steps[f.step] || tab?.steps[0];

  const call = async (fn, ...args) => {
    const r = await api("work/call", { fn, args: [id, ...args] });
    if (!r.ok && /^Please log in/.test(r.error || "")) onExpired();
    return r;
  };
  const say = (text, bad) => setNote({ text, bad });
  useEffect(() => { if (!note) return; const x = setTimeout(() => setNote(null), 5000); return () => clearTimeout(x); }, [note]);
  useEffect(() => { const m = matchMedia("(max-width:760px)"), on = () => setNarrow(m.matches); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  useEffect(() => { const x = setTimeout(() => setF((p) => (p.q === typed ? p : { ...p, q: typed, from: 0 })), 400); return () => clearTimeout(x); }, [typed]);

  const open = async () => { setProblem(null); setTabs(null); setList(null); const r = await call("openSystem"); if (r.ok) { setAt(0); setF(start()); setTabs(r.data); } else setProblem(r); };
  useEffect(() => { open(); }, [id]);
  const load = async () => {
    if (!tab) return;
    const mine = ++turn.current;
    setLoading(true);
    const r = await call("listRows", tab.title, { ...f, step: step.n, ...range(f.span, f.day) });
    if (mine !== turn.current) return; // a newer question is on its way
    setLoading(false);
    if (r.ok) setList(r.data); else { setList((l) => l || { rows: [], total: 0, counts: {}, stats: {}, stepDue: {}, names: [] }); say(r.error, true); }
  };
  useEffect(() => { load(); }, [tab?.title, f]);

  const filter = (x) => setF((p) => ({ ...p, from: 0, ...x }));
  const save = async (row, values, inWindow) => {
    setSaving(row.row); setEditError("");
    const r = await call("saveRow", tab.title, row.row, row.key, Object.fromEntries(Object.entries(values).map(([c, to]) => [c, { was: row.cells[c].v, to }])));
    setSaving(0);
    if (!r.ok) { if (inWindow && !r.stale) setEditError(r.error); else { setEdit(null); say(r.error, true); } if (r.stale) load(); return; }
    const days = range(f.span, f.day), was = part(row, step, days), is = part(r.data, step, days), stats = { ...list.stats };
    for (const k in is) stats[k] += is[k] - was[k];
    setList((l) => ({ ...l, rows: l.rows.map((x) => (x.row === row.row ? r.data : x)), stats }));
    setEdit(null); say("Saved in the sheet");
  };
  const saveStep = async () => {
    const { n, field, was, to } = stepEdit;
    setStepEdit((s) => ({ ...s, busy: true }));
    const r = await call("saveStep", tab.title, n, field, was, to);
    if (!r.ok) { say(r.error, true); setStepEdit((s) => s && { ...s, busy: false }); return; }
    setTabs((all) => all.map((x, i) => (i === at ? { ...x, steps: x.steps.map((s) => (s.n === n ? { ...s, [field]: r.data.text } : s)) } : x)));
    setStepEdit(null); say("Saved in the sheet");
  };

  // Who and When of the step, at the right of the dark bar.
  const stepInfo = (key, label) => step && step[key] !== null && (
    <div className="fu-info">{label}
      {stepEdit?.field === key ? (
        <span style={{ display: "flex", gap: 6, marginTop: 3 }}>
          <input autoFocus aria-label={`${label} of ${step.what}`} value={stepEdit.to} onChange={(e) => setStepEdit({ ...stepEdit, to: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") saveStep(); if (e.key === "Escape") setStepEdit(null); }} className="fu-in" style={{ width: 170 }} />
          <button onClick={saveStep} disabled={stepEdit.busy} aria-label="Save" className="ui-icon-btn"><Check size={18} /></button>
        </span>
      ) : <button className="fu-step" onClick={() => setStepEdit({ n: step.n, field: key, was: step[key], to: step[key] })} aria-label={`Change ${label} of ${step.what}`}>{step[key] || "–"} <Pencil size={12} style={{ opacity: .7, flexShrink: 0 }} /></button>}
    </div>
  );
  const isFms = tab?.kind === "fms", place = tab ? tab.steps.indexOf(step) + 1 : 0;
  const head = (
    <header className="ui-card fu-head">
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <h2>{(isFms && step.what) || system.name}</h2>
        <p>{!tab ? "" : isFms ? `Step ${place} of ${tab.steps.length}: ${system.name}` : tab.title.trim()}</p>
      </div>
      {isFms && stepInfo("who", "Who")}{isFms && stepInfo("when", "When")}
    </header>
  );
  const shell = (children) => <div className="fu">{head}{children}<Toast text={note?.text || ""} bad={!!note?.bad} /></div>;
  if (problem) return shell(<>
    <ErrorState title="This system could not be opened" text={problem.error} onRetry={open} />
    {problem.notShared && <ShareAddress t={t} api={api} />}
    <div className="fu-row"><a className="ui-btn" href={system.fileUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} /> Open in Google Sheets</a></div>
  </>);
  if (!tab || !list) return shell(<Skeleton cards={5} label="Opening the system…" />);

  const m = tab.main, label = (c) => tab.labels[c], text = (row, c) => (c >= 0 ? row.cells[c].v : ""), s = list.stats;
  const lead = m.id >= 0 ? m.id : m.date, sub = m.id >= 0 ? m.date : -1; // the first column: number with its date below
  const columns = [...(m.qty >= 0 ? [m.qty] : []), ...(m.group >= 0 ? [m.group] : []), ...m.more];
  const stats = [["Total work", s.total], ["Marked done", s.done], ["Late", s.late], m.qty >= 0 ? [/vacanc/i.test(label(m.qty)) ? "Total vacancies" : "Total quantity", s.qty] : ["Pending till today", s.pending]];
  const score = scoreOf(s), here = nameOf(f.span, f.day), unit = f.span === "day" ? "day" : f.span, isNow = range(f.span, f.day).start === range(f.span, nowIso()).start;
  const move = (n) => filter({ day: range(f.span, f.day, n).start });
  const names = list.names, shownNames = names.length > CHIPS + 1 ? names.slice(0, CHIPS) : names, moreNames = names.slice(shownNames.length);
  const clean = f.view === "all" && !f.name && !f.q && !typed && f.span === "month" && isNow;
  const status = (row, st = step) => {
    const x = row.cells[st.status], isOpen = row.open.includes(st.n), quick = isOpen && (!x?.v || /^pending$/i.test(x.v)) && x?.options?.find((o) => FINISHED.test(o));
    if (quick) return <button className="fu-done" disabled={!!saving} onClick={() => save(row, { [st.status]: quick })}>{saving === row.row ? <ButtonSpin /> : <Check size={14} />} Mark done</button>;
    const done = !isOpen && row.days[st.n][1], v = FINISHED.test(x?.v || "") || (!x?.v && done) ? "Done" : x?.v;
    return <span className={done ? "fu-pill ok" : "fu-pill"}>{v === "Done" && <Check size={13} />}{v || (isOpen ? "Pending" : "–")}</span>;
  };
  const when = (row) => { const x = timing(row.days[step.n], row.open.includes(step.n)); return <span style={{ color: x.bad ? "var(--ui-bad)" : t.sub, fontWeight: x.bad ? 600 : 400, whiteSpace: "nowrap" }}>{x.text}</span>; };
  const planOf = (row) => (row.days[step.n][0] ? nice(row.days[step.n][0]) : row.cells[step.planned].v || "–");
  const pen = (row) => <button className="ui-icon-btn fu-pen" aria-label={`Edit ${text(row, m.item) || text(row, lead)}`} onClick={() => { setEditError(""); setEdit(row); }}><Pencil size={15} /></button>;
  const small = (v) => v && <span className="fu-two">{v}</span>;

  const pager = (where) => list.total > PAGE && (
    <div className="fu-pager" style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, margin: where === "top" ? "0 0 11px" : "14px 0 0", fontSize: 13, color: t.sub }}>
      <span style={{ marginRight: where === "top" ? "auto" : 0 }}>{num(list.from + 1)}–{num(Math.min(list.from + PAGE, list.total))} of {num(list.total)}</span>
      <button className="ui-btn" disabled={!f.from || loading} onClick={() => filter({ from: f.from - PAGE })}><ChevronLeft size={15} /> Previous page</button>
      <button className="ui-btn" disabled={f.from + PAGE >= list.total || loading} onClick={() => filter({ from: f.from + PAGE })}>Next page <ChevronRight size={15} /></button>
    </div>
  );
  // Every column of the sheet, in the same order, with the row number it has there.
  const sheetTable = () => {
    const groups = [{ start: 0, end: tab.base - 1 }, ...tab.steps].map((g) => ({ ...g, cols: Array.from({ length: g.end - g.start + 1 }, (_, i) => g.start + i).filter(label) }));
    return (
      <div className="ui-card fu-scroll" tabIndex={0} role="region" aria-label="The sheet" style={{ overflow: "auto", maxHeight: "72vh" }}>
        <table>
          <thead style={{ position: "sticky", top: 0, zIndex: 2 }}>
            {isFms && tab.steps.length > 1 && <tr>{groups.map((g, i) => <th key={i} className={i ? "edge" : ""} colSpan={g.cols.length + (i ? 0 : 2)} style={{ borderBottom: `1px solid var(--ui-line)` }}>{i > 0 && <>{i}. {g.what}{small([g.who, g.when].filter(Boolean).join(" · "))}</>}</th>)}</tr>}
            <tr><th>Row</th><th>Edit</th>{groups.map((g, i) => g.cols.map((c, k) => <th key={c} className={i && !k ? "edge" : ""}>{label(c)}</th>))}</tr>
          </thead>
          <tbody>{list.rows.map((row) => (
            <tr key={row.row}>
              <td style={{ color: t.sub }}>{row.row}</td><td>{pen(row)}</td>
              {groups.map((g, i) => g.cols.map((c, k) => {
                const x = row.cells[c], long = x.v.length > 28;
                return <td key={c} className={i && !k ? "edge" : ""} style={{ minWidth: long ? 200 : 0, maxWidth: 340, whiteSpace: long ? "normal" : "nowrap", overflowWrap: "break-word" }}>
                  {i && c === g.status ? status(row, g) : x.link ? <a href={x.link} target="_blank" rel="noopener noreferrer" style={{ color: t.primary }}>{x.v || "Open"}</a> : x.v}
                  {i > 0 && c === g.planned && row.late.includes(g.n) && <span className="fu-two" style={{ color: "var(--ui-bad)", fontWeight: 700 }}>Late</span>}
                </td>;
              }))}
            </tr>
          ))}</tbody>
        </table>
      </div>
    );
  };

  return shell(<>
    <div className="fu-stats">{stats.map(([l, v]) => <div key={l} className="ui-card fu-stat">{l}<b>{num(v)}</b></div>)}
      <div className="ui-card fu-stat" title="On time counts full, late counts half, pending counts zero. 0 is best, -100 is lowest.">Score: {here}<b style={{ color: score === null ? t.sub : score >= -10 ? "var(--ui-good)" : score < -40 ? "var(--ui-bad)" : undefined }}>{score === null ? "–" : (Math.round(score * 10) / 10 || 0).toFixed(1)}</b></div>
    </div>
    <div className="fu-row" style={{ alignItems: "center" }}>
      <select className="fu-in" aria-label="Days" value={f.span} onChange={(e) => filter({ span: e.target.value, day: nowIso() })}>{SPANS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      {f.span !== "all" && <>
        <button className="ui-btn" disabled={loading} onClick={() => move(-1)}><ChevronLeft size={15} /> Previous {unit}</button>
        <strong aria-live="polite" style={{ padding: "0 4px", fontSize: 14 }}>{here}</strong>
        <button className="ui-btn" disabled={loading || isNow} onClick={() => move(1)}>Next {unit} <ChevronRight size={15} /></button>
      </>}
      {list.before > 0 && <button className="ui-btn" onClick={() => filter({ span: "all", view: "due" })} style={{ color: "var(--ui-bad)" }}>{num(list.before)} older pending</button>}
      <button className="ui-btn" onClick={load} disabled={loading} aria-label="Refresh"><Spin busy={loading}><RefreshCw size={15} /></Spin></button>
    </div>
    <div className="fu-row">
      {tabs.length > 1 && <select className="fu-in" aria-label="Tab" value={at} onChange={(e) => { setList(null); setTyped(""); setStepEdit(null); setAt(Number(e.target.value)); setF(start()); }}>{tabs.map((x, i) => <option key={x.title} value={i}>{x.title.trim()}</option>)}</select>}
      {tab.steps.length > 1 && <select className="fu-in" aria-label="Step" value={f.step} onChange={(e) => { setStepEdit(null); filter({ step: Number(e.target.value) }); }} style={{ flex: "0 1 230px", minWidth: 0 }}>{tab.steps.map((x, i) => <option key={x.n} value={i}>{i + 1}. {x.what || "Step"}{list.stepDue[x.n] ? ` (${num(list.stepDue[x.n])} due)` : ""}</option>)}</select>}
      <select className="fu-in" aria-label="Which work" value={f.view} onChange={(e) => filter({ view: e.target.value })}>{VIEWS.map(([v, l]) => <option key={v} value={v}>{l} ({num(list.counts[v])})</option>)}</select>
      <SearchBox label="Search in this list" value={typed} onChange={setTyped} />
      <div role="group" aria-label="View" style={{ display: "flex" }}>{[[true, "Sheet view"], [false, "Short view"]].map(([v, l], i) => <button key={l} className={asSheet === v ? "ui-btn main" : "ui-btn"} aria-pressed={asSheet === v} onClick={() => chooseView(v)} style={{ borderRadius: i ? "0 24px 24px 0" : "24px 0 0 24px" }}>{l}</button>)}</div>
      <button className="ui-btn" disabled={clean} onClick={() => { setTyped(""); filter({ view: "all", name: "", q: "", span: "month", day: nowIso() }); }}>Clear filters</button>
    </div>
    {names.length > 1 && (
      <div className="fu-row fu-chips" role="group" aria-label={label(m.group)}>
        {["", ...shownNames].map((n) => <button key={n} className={f.name === n ? "fu-chip on" : "fu-chip"} aria-pressed={f.name === n} onClick={() => filter({ name: n })}>{n || "All"}</button>)}
        {moreNames.length > 0 && <select className={moreNames.includes(f.name) ? "fu-chip on" : "fu-chip"} aria-label={`More: ${label(m.group)}`} value={moreNames.includes(f.name) ? f.name : ""} onChange={(e) => filter({ name: e.target.value })} style={{ maxWidth: 190 }}><option value="">{moreNames.length} more…</option>{moreNames.map((n) => <option key={n} style={{ background: t.card, color: t.text }}>{n}</option>)}</select>}
      </div>
    )}
    {pager("top")}
    <div style={{ opacity: loading ? .55 : 1, transition: "opacity var(--lk-fast)" }} aria-busy={loading}>
      {!list.rows.length ? <p style={{ margin: "22px 2px", fontSize: 14, color: t.sub }}>{f.q || f.name ? "Nothing found for this choice." : `No work here for ${here}.`} {list.latest && <button className="ui-btn" style={{ marginLeft: 8 }} onClick={() => filter({ day: list.latest })}>Show {nameOf(f.span, list.latest)}</button>}</p>
        : asSheet ? sheetTable() : narrow ? list.rows.map((row) => (
          <article key={row.row} className="ui-card fu-card">
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <div style={{ flex: 1, minWidth: 0, fontSize: 14.5, fontWeight: 700, overflowWrap: "anywhere" }}>{text(row, m.item) || text(row, lead) || "–"}{small([text(row, m.under), m.item >= 0 && lead >= 0 && text(row, lead) && `${label(lead)} ${text(row, lead)}`, text(row, sub)].filter(Boolean).join(" · "))}</div>{pen(row)}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: "9px 10px", margin: "11px 0", fontSize: 13.5, overflowWrap: "anywhere" }}>
              {columns.filter((c) => text(row, c)).map((c) => <div key={c}><span className="fu-two" style={{ margin: 0 }}>{label(c)}</span>{text(row, c)}</div>)}
              <div><span className="fu-two" style={{ margin: 0 }}>Planned</span>{planOf(row)}</div><div><span className="fu-two" style={{ margin: 0 }}>Actual</span>{nice(row.days[step.n][1])}</div><div><span className="fu-two" style={{ margin: 0 }}>Timing</span>{when(row)}</div>
            </div>
            {status(row)}
          </article>
        )) : (
          <div className="ui-card fu-scroll" tabIndex={0} role="region" aria-label="The list">
            <table>
              <thead><tr>
                {lead >= 0 && <th>{label(lead)}</th>}{m.item >= 0 && <th>{label(m.item)}{m.under >= 0 && ` and ${label(m.under).toLowerCase()}`}</th>}{columns.map((c) => <th key={c}>{label(c)}</th>)}
                <th className="edge">Planned</th><th>Actual</th><th>Timing</th><th>Status</th><th>Edit</th>
              </tr></thead>
              <tbody>{list.rows.map((row) => (
                <tr key={row.row}>
                  {lead >= 0 && <td style={{ whiteSpace: "nowrap", fontWeight: 700 }}>{text(row, lead) || "–"}{small(text(row, sub))}</td>}
                  {m.item >= 0 && <td style={{ minWidth: 170, maxWidth: 380, fontWeight: 700, overflowWrap: "break-word" }}>{text(row, m.item) || "–"}{small(text(row, m.under))}</td>}
                  {columns.map((c) => <td key={c} style={{ minWidth: text(row, c).length > 14 ? 105 : 0, maxWidth: 220, overflowWrap: "break-word" }}>{text(row, c) || "–"}</td>)}
                  <td className="edge" style={{ whiteSpace: "nowrap" }}>{planOf(row)}</td><td style={{ whiteSpace: "nowrap" }}>{nice(row.days[step.n][1])}</td><td>{when(row)}</td><td>{status(row)}</td><td>{pen(row)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
    </div>
    {pager("bottom")}
    {edit && <EditRow tab={tab} steps={asSheet ? tab.steps : [step]} row={edit} busy={!!saving} error={editError} onSave={(d) => save(edit, d, true)} onClose={() => setEdit(null)} />}
  </>);
}

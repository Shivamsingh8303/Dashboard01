// Work in a Checklist or FMS without opening the Google Sheet. It opens with the work of this month, today
// first. "Sheet view" has the columns of the sheet; "Short view" has the main columns of one step. The pencil opens the row. The server (backend/work) writes changes into that sheet.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, ExternalLink, Pencil, RefreshCw, Search, X } from "lucide-react";
import { Bones, ButtonSpin, Reveal, Spin, Toast } from "./motion";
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
const NAVY = "#16304D", GOLD = "#C08A3E", SERIF = '"Source Serif 4", Georgia, "Times New Roman", serif';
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
function Field({ t, cell, label, step, draft, onChange }) {
  const value = draft ?? (cell.edit === "date" ? cell.day || "" : cell.v), id = `fu-${label}${step > 0 ? step : ""}`;
  const box = { width: "100%", minHeight: 42, padding: "9px 11px", borderRadius: 8, border: `1px solid ${draft !== undefined ? t.primary : t.border}`, background: t.card, color: t.text, fontSize: 14, fontFamily: "inherit", boxSizing: "border-box" };
  const props = { id, value, onChange: (e) => onChange(e.target.value), style: box };
  return (
    <div style={{ marginBottom: 13, minWidth: 0 }}>
      <label htmlFor={cell.edit ? id : undefined} style={{ display: "block", marginBottom: 5, fontSize: 12.5, color: t.sub }}>{label}</label>
      {!cell.edit ? <div style={{ padding: "3px 0 6px", fontSize: 14, color: cell.v ? t.text : t.sub, overflowWrap: "anywhere" }}>{cell.link ? <a href={cell.link} target="_blank" rel="noopener noreferrer" style={{ color: t.primary }}>{cell.v}</a> : cell.v || "–"}</div>
        : cell.edit === "list" ? <select {...props}><option value="">–</option>{(!value || cell.options.includes(value) ? cell.options : [value, ...cell.options]).map((o) => <option key={o}>{o}</option>)}</select>
          : cell.edit === "date" ? <input type="date" {...props} />
            : cell.v.length > 45 || /remark|task|description/i.test(label) ? <textarea rows={2} maxLength={2000} {...props} /> : <input maxLength={2000} {...props} />}
    </div>
  );
}

function EditRow({ t, tab, steps, row, busy, error, onSave, onClose }) {
  const [draft, setDraft] = useState({}), card = useRef(null), count = Object.keys(draft).length;
  const close = () => { if (!busy && (!count || window.confirm("Changes that are not saved will be lost. Close?"))) onClose(); };
  const last = useRef(close); last.current = close;
  useEffect(() => {
    const before = document.activeElement, key = (e) => {
      if (e.key === "Escape") last.current();
      if (e.key !== "Tab") return;
      const all = [...card.current.querySelectorAll("button,input,select,textarea,a[href]")].filter((x) => !x.disabled), to = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement === to) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
    };
    card.current.focus(); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); before?.focus?.(); };
  }, []);
  const set = (c, v) => setDraft((d) => { const n = { ...d, [c]: v }, x = row.cells[c]; if (v === (x.edit === "date" ? x.day || "" : x.v)) delete n[c]; return n; });
  const block = (title, from, to) => (
    <section>
      <h4 style={{ margin: "4px 0 12px", paddingBottom: 7, borderBottom: `2px solid ${GOLD}`, fontSize: 14, fontWeight: 700 }}>{title}</h4>
      <div className="fu-fields">{Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((c) => tab.labels[c]).map((c) => <Field key={c} step={tab.steps.findIndex((s) => c >= s.start && c <= s.end)} t={t} cell={row.cells[c]} label={tab.labels[c]} draft={draft[c]} onChange={(v) => set(c, v)} />)}</div>
    </section>
  );
  return (
    <div className="lk-modal-backdrop" onClick={close} style={{ position: "fixed", inset: 0, zIndex: 80, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", padding: 14, fontFamily: '"Inter", system-ui, sans-serif' }}>
      <div ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Edit" onClick={(e) => e.stopPropagation()} style={{ display: "flex", flexDirection: "column", width: "100%", maxWidth: 640, maxHeight: "calc(100dvh - 28px)", overflow: "hidden", outline: "none", borderRadius: 14, background: t.card, color: t.text, boxShadow: "0 24px 60px rgba(0,0,0,.35)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: NAVY, color: "#fff", borderBottom: `3px solid ${GOLD}` }}>
          <h3 style={{ margin: 0, flex: 1, minWidth: 0, fontFamily: SERIF, fontSize: 18, fontWeight: 700, color: "#fff", overflowWrap: "anywhere" }}>{row.cells[tab.main.item]?.v || "Edit"}</h3>
          <button onClick={close} aria-label="Close" style={{ display: "grid", placeItems: "center", width: 40, height: 40, margin: "-6px -8px -6px 0", border: "none", borderRadius: 8, background: "transparent", color: "#fff", cursor: "pointer" }}><X size={19} /></button>
        </div>
        <div style={{ overflowY: "auto", padding: "16px 18px 4px" }}>
          {steps.map((s) => <div key={s.n}>{block(s.what || "Work", s.start, s.end)}</div>)}
          {block("Details", 0, tab.base - 1)}
        </div>
        <div style={{ padding: "12px 18px", borderTop: `1px solid ${t.border}` }}>
          {error && <p role="alert" style={{ margin: "0 0 10px", fontSize: 13, color: t.danger }}>{error}</p>}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button className="fu-btn" onClick={close} disabled={busy}>Cancel</button>
            <button className="fu-btn main" onClick={() => onSave(draft)} disabled={busy || !count}>{busy && <ButtonSpin />} Save</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function WorkPage({ t, api, system, onBack, onExpired }) {
  const id = /\/spreadsheets\/d\/([\w-]+)/.exec(system.fileUrl)?.[1], dark = t.card !== "#FFFFFF";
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

  const line = dark ? t.border : "#DDE3EA", headBg = dark ? "#2E3540" : "#E8EDF3", headText = dark ? t.text : NAVY, okBg = dark ? "rgba(129,201,149,.16)" : "#E1F0E7", okText = dark ? "#A5DDB5" : "#1E6B45", badText = dark ? t.danger : "#B3261E", soft = dark ? t.hover : "#F8FAFB";
  const css = `
    .fu{overflow:hidden;border:1px solid ${line};border-radius:14px;background:${dark ? "#1F2125" : "#F4F6F8"};color:${t.text}}
    .fu-body{padding:20px 22px 24px}
    .fu-head{display:flex;flex-wrap:wrap;align-items:flex-end;gap:14px 28px;padding:18px 22px;background:${NAVY};color:#fff;border-bottom:3px solid ${GOLD}}
    .fu-head h2{margin:0;font:700 24px/1.25 ${SERIF};color:#fff;overflow-wrap:anywhere}
    .fu-head button.ghost{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:4px 10px;margin:0 0 6px -10px;border:0;border-radius:7px;background:transparent;color:#C9D6E4;font:500 13px inherit;font-family:inherit;cursor:pointer}
    .fu-head button.ghost:hover{background:rgba(255,255,255,.13);color:#fff}
    .fu-stats{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:12px}
    .fu-stat{padding:12px 14px;border:1px solid ${line};border-top:3px solid ${GOLD};border-radius:7px;background:${t.card};font-size:13px;color:${t.sub}}
    .fu-stat b{display:block;margin-top:5px;font:700 24px/1.2 ${SERIF};color:${dark ? t.text : NAVY}}
    .fu-row{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:11px}
    .fu-in,.fu-btn{min-height:40px;padding:8px 12px;border:1px solid ${dark ? t.border : "#C6CFD9"};border-radius:7px;background:${t.card};color:${t.text};font:500 13px inherit;font-family:inherit;max-width:100%;box-sizing:border-box}
    .fu-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;text-decoration:none;transition:background var(--lk-fast) ease}
    .fu-btn:hover:not(:disabled){background:${t.hover}}.fu-btn:disabled{opacity:.5;cursor:default}
    .fu-btn.main,.fu-btn.main:hover:not(:disabled){background:${dark ? "#2F5B8C" : NAVY};border-color:transparent;color:#fff;min-width:90px}
    .fu-chip{min-height:38px;padding:7px 15px;border:1px solid ${dark ? t.border : "#B9C7D5"};border-radius:20px;background:transparent;color:${t.text};font:500 13px inherit;font-family:inherit;cursor:pointer;transition:background var(--lk-fast) ease}
    .fu-chip:hover{background:${t.hover}}.fu-chip.on{background:${dark ? "#2F5B8C" : NAVY};border-color:transparent;color:#fff}
    .fu-scroll{overflow-x:auto;border:1px solid ${line};border-radius:8px;background:${t.card}}
    .fu-scroll table{width:100%;border-collapse:collapse;font-size:13.5px}
    .fu-scroll th{padding:12px 8px;background:${headBg};color:${headText};font-size:13px;font-weight:700;text-align:left;white-space:nowrap}
    .fu-scroll td{padding:10px 8px;border-top:1px solid ${line};vertical-align:middle}
    .fu-scroll tbody tr:nth-child(even){background:${soft}}
    .fu-scroll .edge{border-left:2px solid ${GOLD}}
    .fu-two{display:block;margin-top:3px;font-size:12px;font-weight:400;color:${t.sub}}
    .fu-pill{display:inline-flex;align-items:center;gap:5px;padding:5px 11px;border-radius:14px;font-size:13px;font-weight:700;white-space:nowrap;background:${headBg};color:${headText}}
    .fu-pill.ok{background:${okBg};color:${okText}}
    .fu-done{display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:6px 12px;border:1px solid ${okText};border-radius:18px;background:${t.card};color:${okText};font:700 13px inherit;font-family:inherit;white-space:nowrap;cursor:pointer}
    .fu-done:hover:not(:disabled){background:${okBg}}
    .fu-pen{display:inline-grid;place-items:center;width:40px;height:40px;margin:-6px 0;border:0;border-radius:8px;background:transparent;color:${headText};cursor:pointer}.fu-pen:hover{background:${t.hover}}
    .fu-card{margin-bottom:11px;padding:13px 14px;border:1px solid ${line};border-left:3px solid ${GOLD};border-radius:9px;background:${t.card}}
    .fu-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 16px}
    @media(max-width:760px){.fu-body{padding:14px 12px 18px}.fu-head{padding:14px 16px}.fu-head h2{font-size:21px}.fu-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.fu-stat:last-child{grid-column:1/-1}.fu-row>select{flex:1 1 calc(50% - 4px)!important;min-width:0}.fu-row>label{flex:1 1 100%!important}.fu-fields{grid-template-columns:minmax(0,1fr)}.fu-chips{flex-wrap:nowrap;overflow-x:auto;padding-bottom:4px}.fu-chips>*{flex:none!important}}`;

  // Who and When of the step, at the right of the dark bar.
  const stepInfo = (key, label) => step && step[key] !== null && (
    <div style={{ fontSize: 12.5, color: "#C9D6E4" }}>{label}
      {stepEdit?.field === key ? (
        <span style={{ display: "flex", gap: 6, marginTop: 3 }}>
          <input autoFocus aria-label={`${label} of ${step.what}`} value={stepEdit.to} onChange={(e) => setStepEdit({ ...stepEdit, to: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") saveStep(); if (e.key === "Escape") setStepEdit(null); }} style={{ width: 150, minHeight: 36, padding: "5px 9px", border: 0, borderRadius: 6, background: "#fff", color: "#16304D", fontSize: 14 }} />
          <button onClick={saveStep} disabled={stepEdit.busy} aria-label="Save" style={{ width: 38, border: 0, borderRadius: 6, background: GOLD, color: "#fff", cursor: "pointer" }}><Check size={16} /></button>
        </span>
      ) : <button className="ghost" onClick={() => setStepEdit({ n: step.n, field: key, was: step[key], to: step[key] })} aria-label={`Change ${label} of ${step.what}`} style={{ display: "flex", margin: "0 0 0 -8px", padding: "2px 8px", color: "#fff", fontWeight: 700, fontSize: 14, textAlign: "left" }}>{step[key] || "–"} <Pencil size={12} style={{ opacity: .7, flexShrink: 0 }} /></button>}
    </div>
  );
  const isFms = tab?.kind === "fms", place = tab ? tab.steps.indexOf(step) + 1 : 0;
  const head = (
    <header className="fu-head">
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <button className="ghost" onClick={onBack}><ArrowLeft size={14} /> All Systems</button>
        <h2>{(isFms && step.what) || system.name}</h2>
        <div style={{ marginTop: 4, fontSize: 13, color: "#C9D6E4", overflowWrap: "anywhere" }}>{!tab ? "" : isFms ? `Step ${place} of ${tab.steps.length}: ${system.name}` : tab.title.trim()}</div>
      </div>
      {isFms && stepInfo("who", "Who")}{isFms && stepInfo("when", "When")}
    </header>
  );
  const shell = (children) => <div className="fu lk-panel" style={{ padding: 0 }}><style>{css}</style>{head}<div className="fu-body">{children}</div><Toast text={note?.text || ""} bad={!!note?.bad} /></div>;
  if (problem) return shell(<>
    <p role="alert" style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.6, overflowWrap: "anywhere" }}>{problem.error}</p>
    {problem.notShared && <ShareAddress t={t} api={api} style={{ marginBottom: 16 }} />}
    <div className="fu-row"><button className="fu-btn" onClick={open}><RefreshCw size={15} /> Try again</button><a className="fu-btn" href={system.fileUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> Open in Google Sheets</a></div>
  </>);
  if (!tab || !list) return shell(<Bones label="Opening the system…" />);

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
  const when = (row) => { const x = timing(row.days[step.n], row.open.includes(step.n)); return <span style={{ color: x.bad ? badText : t.sub, fontWeight: x.bad ? 600 : 400, whiteSpace: "nowrap" }}>{x.text}</span>; };
  const planOf = (row) => (row.days[step.n][0] ? nice(row.days[step.n][0]) : row.cells[step.planned].v || "–");
  const pen = (row) => <button className="fu-pen" aria-label={`Edit ${text(row, m.item) || text(row, lead)}`} onClick={() => { setEditError(""); setEdit(row); }}><Pencil size={15} /></button>;
  const small = (v) => v && <span className="fu-two">{v}</span>;

  const pager = (where) => list.total > PAGE && (
    <div className="fu-pager" style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, margin: where === "top" ? "0 0 11px" : "14px 0 0", fontSize: 13, color: t.sub }}>
      <span style={{ marginRight: where === "top" ? "auto" : 0 }}>{num(list.from + 1)}–{num(Math.min(list.from + PAGE, list.total))} of {num(list.total)}</span>
      <button className="fu-btn" disabled={!f.from || loading} onClick={() => filter({ from: f.from - PAGE })}><ChevronLeft size={15} /> Previous page</button>
      <button className="fu-btn" disabled={f.from + PAGE >= list.total || loading} onClick={() => filter({ from: f.from + PAGE })}>Next page <ChevronRight size={15} /></button>
    </div>
  );
  // Every column of the sheet, in the same order, with the row number it has there.
  const sheetTable = () => {
    const groups = [{ start: 0, end: tab.base - 1 }, ...tab.steps].map((g) => ({ ...g, cols: Array.from({ length: g.end - g.start + 1 }, (_, i) => g.start + i).filter(label) }));
    return (
      <div className="fu-scroll" style={{ overflow: "auto", maxHeight: "72vh" }}>
        <table>
          <thead style={{ position: "sticky", top: 0, zIndex: 2 }}>
            {isFms && tab.steps.length > 1 && <tr>{groups.map((g, i) => <th key={i} className={i ? "edge" : ""} colSpan={g.cols.length + (i ? 0 : 2)} style={{ borderBottom: `1px solid ${line}` }}>{i > 0 && <>{i}. {g.what}{small([g.who, g.when].filter(Boolean).join(" · "))}</>}</th>)}</tr>}
            <tr><th>Row</th><th>Edit</th>{groups.map((g, i) => g.cols.map((c, k) => <th key={c} className={i && !k ? "edge" : ""}>{label(c)}</th>))}</tr>
          </thead>
          <tbody>{list.rows.map((row) => (
            <tr key={row.row}>
              <td style={{ color: t.sub }}>{row.row}</td><td>{pen(row)}</td>
              {groups.map((g, i) => g.cols.map((c, k) => {
                const x = row.cells[c], long = x.v.length > 28;
                return <td key={c} className={i && !k ? "edge" : ""} style={{ minWidth: long ? 200 : 0, maxWidth: 340, whiteSpace: long ? "normal" : "nowrap", overflowWrap: "break-word" }}>
                  {i && c === g.status ? status(row, g) : x.link ? <a href={x.link} target="_blank" rel="noopener noreferrer" style={{ color: t.primary }}>{x.v || "Open"}</a> : x.v}
                  {i > 0 && c === g.planned && row.late.includes(g.n) && <span className="fu-two" style={{ color: badText, fontWeight: 700 }}>Late</span>}
                </td>;
              }))}
            </tr>
          ))}</tbody>
        </table>
      </div>
    );
  };

  return shell(<>
    <div className="fu-stats">{stats.map(([l, v]) => <div key={l} className="fu-stat">{l}<b>{num(v)}</b></div>)}
      <div className="fu-stat" title="On time counts full, late counts half, pending counts zero. 0 is best, -100 is lowest.">Score: {here}<b style={{ color: score === null ? t.sub : score >= -10 ? okText : score < -40 ? badText : undefined }}>{score === null ? "–" : (Math.round(score * 10) / 10 || 0).toFixed(1)}</b></div>
    </div>
    <div className="fu-row" style={{ alignItems: "center" }}>
      <select className="fu-in" aria-label="Days" value={f.span} onChange={(e) => filter({ span: e.target.value, day: nowIso() })}>{SPANS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      {f.span !== "all" && <>
        <button className="fu-btn" disabled={loading} onClick={() => move(-1)}><ChevronLeft size={15} /> Previous {unit}</button>
        <strong aria-live="polite" style={{ padding: "0 4px", fontSize: 14 }}>{here}</strong>
        <button className="fu-btn" disabled={loading || isNow} onClick={() => move(1)}>Next {unit} <ChevronRight size={15} /></button>
      </>}
      {list.before > 0 && <button className="fu-btn" onClick={() => filter({ span: "all", view: "due" })} style={{ color: badText }}>{num(list.before)} older pending</button>}
    </div>
    <div className="fu-row">
      {tabs.length > 1 && <select className="fu-in" aria-label="Tab" value={at} onChange={(e) => { setList(null); setTyped(""); setStepEdit(null); setAt(Number(e.target.value)); setF(start()); }}>{tabs.map((x, i) => <option key={x.title} value={i}>{x.title.trim()}</option>)}</select>}
      {tab.steps.length > 1 && <select className="fu-in" aria-label="Step" value={f.step} onChange={(e) => { setStepEdit(null); filter({ step: Number(e.target.value) }); }} style={{ flex: "0 1 230px", minWidth: 0 }}>{tab.steps.map((x, i) => <option key={x.n} value={i}>{i + 1}. {x.what || "Step"}{list.stepDue[x.n] ? ` (${num(list.stepDue[x.n])} due)` : ""}</option>)}</select>}
      <select className="fu-in" aria-label="Which work" value={f.view} onChange={(e) => filter({ view: e.target.value })}>{VIEWS.map(([v, l]) => <option key={v} value={v}>{l} ({num(list.counts[v])})</option>)}</select>
      <label className="fu-in" style={{ display: "flex", alignItems: "center", gap: 8, flex: "1 1 210px" }}><Search size={15} color={t.sub} style={{ flexShrink: 0 }} /><input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search in this list" aria-label="Search in this list" style={{ width: "100%", minWidth: 0, border: 0, outline: "none", background: "transparent", color: t.text, font: "inherit" }} /></label>
      <div role="group" aria-label="View" style={{ display: "flex" }}>{[[true, "Sheet view"], [false, "Short view"]].map(([v, l], i) => <button key={l} className={asSheet === v ? "fu-btn main" : "fu-btn"} aria-pressed={asSheet === v} onClick={() => chooseView(v)} style={{ borderRadius: i ? "0 7px 7px 0" : "7px 0 0 7px" }}>{l}</button>)}</div>
      <button className="fu-btn" disabled={clean} onClick={() => { setTyped(""); filter({ view: "all", name: "", q: "", span: "month", day: nowIso() }); }}>Clear filters</button>
      <button className="fu-btn" onClick={load} disabled={loading} aria-label="Refresh"><Spin busy={loading}><RefreshCw size={15} /></Spin></button>
    </div>
    {names.length > 1 && (
      <div className="fu-row fu-chips" role="group" aria-label={label(m.group)}>
        {["", ...shownNames].map((n) => <button key={n} className={f.name === n ? "fu-chip on" : "fu-chip"} aria-pressed={f.name === n} onClick={() => filter({ name: n })}>{n || "All"}</button>)}
        {moreNames.length > 0 && <select className={moreNames.includes(f.name) ? "fu-chip on" : "fu-chip"} aria-label={`More: ${label(m.group)}`} value={moreNames.includes(f.name) ? f.name : ""} onChange={(e) => filter({ name: e.target.value })} style={{ maxWidth: 190 }}><option value="">{moreNames.length} more…</option>{moreNames.map((n) => <option key={n} style={{ background: t.card, color: t.text }}>{n}</option>)}</select>}
      </div>
    )}
    {pager("top")}
    <div style={{ opacity: loading ? .55 : 1, transition: "opacity var(--lk-fast)" }} aria-busy={loading}>
      {!list.rows.length ? <p style={{ margin: "22px 2px", fontSize: 14, color: t.sub }}>{f.q || f.name ? "Nothing found for this choice." : `No work here for ${here}.`} {list.latest && <button className="fu-btn" style={{ marginLeft: 8 }} onClick={() => filter({ day: list.latest })}>Show {nameOf(f.span, list.latest)}</button>}</p>
        : asSheet ? sheetTable() : narrow ? list.rows.map((row) => (
          <article key={row.row} className="fu-card">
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
          <div className="fu-scroll">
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
    {createPortal(<Reveal open={!!edit}>{edit && <EditRow t={t} tab={tab} steps={asSheet ? tab.steps : [step]} row={edit} busy={!!saving} error={editError} onSave={(d) => save(edit, d, true)} onClose={() => setEdit(null)} />}</Reveal>, document.body)}
  </>);
}

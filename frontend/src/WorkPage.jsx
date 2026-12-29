// Work in a Checklist or FMS without opening the Google Sheet. The table has the same columns, steps, Who and When as
// the sheet, and every change is written back into that sheet by the server (backend/work).
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ExternalLink, Pencil, RefreshCw, Search } from "lucide-react";
import { Bones, ButtonSpin, Spin, Toast } from "./motion";

const VIEWS = [["due", "Due till today"], ["open", "All pending"], ["all", "Everything"]];
const PAGE = 40;
const wide = (label) => (/\bid\b|^freq|dept/i.test(label) ? 60 : /task|remark|description/i.test(label) ? 190 : /^plan|actual|date|time/i.test(label) ? 104 : 90);

// One value of the sheet. Plain text until it is pressed, then a box of the right kind.
function Cell({ t, cell, draft, onChange, label, quick }) {
  const [open, setOpen] = useState(false), changed = draft !== undefined, shown = changed ? (cell.edit === "date" && draft ? draft.split("-").reverse().join("/") : draft) : cell.v;
  const box = { width: "100%", minWidth: cell.edit === "text" ? 150 : 120, minHeight: 36, padding: "6px 8px", borderRadius: 8, border: `1px solid ${changed ? t.primary : t.border}`, background: t.card, color: t.text, fontSize: 13, fontFamily: "inherit", boxSizing: "border-box" };
  if (!cell.edit) return cell.link ? <a href={cell.link} target="_blank" rel="noopener noreferrer" style={{ color: t.primary }}>{cell.v}</a> : <span style={{ display: "block", padding: "7px 0", color: cell.v ? t.text : t.sub }}>{cell.v || "–"}</span>;
  if (cell.edit === "list") {
    const options = cell.options.includes(shown) || !shown ? cell.options : [shown, ...cell.options];
    return (
      <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
        {quick && !shown && <button onClick={quick} style={{ display: "flex", alignItems: "center", gap: 5, minHeight: 36, padding: "6px 12px", borderRadius: 8, border: "none", background: "#188038", color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}><Check size={15} /> Done</button>}
        <select aria-label={label} value={shown} onChange={(e) => onChange(e.target.value)} style={{ ...box, minWidth: 96 }}>
          <option value="">–</option>
          {options.map((o) => <option key={o}>{o}</option>)}
        </select>
      </span>
    );
  }
  if (!open) return (
    <button className="lk-sys" onClick={() => setOpen(true)} aria-label={`Change ${label}`} style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", minWidth: "min-content", minHeight: 32, padding: "4px 6px", margin: "0 -6px", border: "none", borderRadius: 6, background: changed ? `${t.primary}1A` : "transparent", color: shown ? t.text : t.sub, font: "inherit", textAlign: "left", cursor: "pointer", overflowWrap: "break-word" }}>
      <span style={{ flex: 1 }}>{shown || "–"}</span><Pencil size={12} color={t.sub} style={{ flexShrink: 0, opacity: .6 }} />
    </button>
  );
  const props = { autoFocus: true, "aria-label": label, onBlur: () => setOpen(false), onChange: (e) => onChange(e.target.value), style: box };
  return cell.edit === "date" ? <input type="date" {...props} value={changed ? draft : cell.day || ""} /> : <textarea rows={2} maxLength={2000} {...props} value={shown} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }} />;
}

export default function WorkPage({ t, api, system, onBack, onExpired }) {
  const id = /\/spreadsheets\/d\/([\w-]+)/.exec(system.fileUrl)?.[1];
  const [tabs, setTabs] = useState(null), [at, setAt] = useState(0), [list, setList] = useState(null), [problem, setProblem] = useState(null);
  const [f, setF] = useState({ view: "due", name: "", step: "", q: "", from: 0 }), [typed, setTyped] = useState("");
  const [drafts, setDrafts] = useState({}), [saving, setSaving] = useState(0), [loading, setLoading] = useState(false), [note, setNote] = useState(null), [stepEdit, setStepEdit] = useState(null);
  const [narrow, setNarrow] = useState(() => matchMedia("(max-width:760px)").matches);
  const turn = useRef(0), tab = tabs?.[at];

  const call = async (fn, ...args) => {
    const r = await api("work/call", { fn, args: [id, ...args] });
    if (!r.ok && /^Please log in/.test(r.error || "")) onExpired();
    return r;
  };
  const say = (text, bad) => setNote({ text, bad });
  useEffect(() => { if (!note) return; const x = setTimeout(() => setNote(null), 5000); return () => clearTimeout(x); }, [note]);
  useEffect(() => { const m = matchMedia("(max-width:760px)"), on = () => setNarrow(m.matches); m.addEventListener("change", on); return () => m.removeEventListener("change", on); }, []);
  useEffect(() => { const x = setTimeout(() => setF((p) => (p.q === typed ? p : { ...p, q: typed, from: 0 })), 400); return () => clearTimeout(x); }, [typed]);

  const open = async () => { setProblem(null); setTabs(null); const r = await call("openSystem"); if (r.ok) { setTabs(r.data); setAt(0); } else setProblem(r); };
  useEffect(() => { open(); }, [id]);
  const load = async () => {
    if (!tab) return;
    const mine = ++turn.current;
    setLoading(true);
    const r = await call("listRows", tab.title, { ...f, step: f.step === "" ? null : Number(f.step) });
    if (mine !== turn.current) return; // a newer question is on its way
    setLoading(false);
    if (r.ok) { setList(r.data); setDrafts({}); } else { setList((l) => l || { rows: [], total: 0, counts: {}, names: [] }); say(r.error, true); }
  };
  useEffect(() => { load(); }, [tab, f]);

  const unsaved = Object.keys(drafts).length > 0;
  const leave = (go) => { if (!unsaved || window.confirm("Changes that are not saved will be lost. Continue?")) go(); };
  const filter = (x) => leave(() => setF((p) => ({ ...p, from: 0, ...x })));
  const change = (row, c, v) => setDrafts((d) => {
    const mine = { ...d[row.row], [c]: v }, old = row.cells[c];
    if (v === (old.edit === "date" ? old.day || "" : old.v)) delete mine[c];
    const next = { ...d, [row.row]: mine };
    if (!Object.keys(mine).length) delete next[row.row];
    return next;
  });
  const save = async (row, extra = {}) => {
    const mine = { ...drafts[row.row], ...extra };
    setSaving(row.row);
    const r = await call("saveRow", tab.title, row.row, row.key, Object.fromEntries(Object.entries(mine).map(([c, to]) => [c, { was: row.cells[c].v, to }])));
    setSaving(0);
    if (!r.ok) { say(r.error, true); if (r.stale) load(); return; }
    setDrafts((d) => { const n = { ...d }; delete n[row.row]; return n; });
    setList((l) => ({ ...l, rows: l.rows.map((x) => (x.row === row.row ? r.data : x)) }));
    say("Saved in the sheet");
  };
  const saveStep = async () => {
    const { n, field, was, to } = stepEdit;
    setStepEdit((s) => ({ ...s, busy: true }));
    const r = await call("saveStep", tab.title, n, field, was, to);
    if (!r.ok) { say(r.error, true); setStepEdit((s) => s && { ...s, busy: false }); return; }
    setTabs((all) => all.map((x, i) => (i === at ? { ...x, steps: x.steps.map((s) => (s.n === n ? { ...s, [field]: r.data.text } : s)) } : x)));
    setStepEdit(null); say("Saved in the sheet");
  };

  const box = { background: t.card, border: `1px solid ${t.border}`, borderRadius: 16, padding: narrow ? 14 : 20 };
  const field = { minHeight: 40, padding: "8px 12px", borderRadius: 22, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontWeight: 500, fontFamily: "inherit", maxWidth: "100%" };
  const link = { ...field, display: "inline-flex", alignItems: "center", gap: 7, textDecoration: "none", cursor: "pointer" };
  const head = (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 16 }}>
      <button className="lk-hover" onClick={() => leave(onBack)} style={link}><ArrowLeft size={15} /> All Systems</button>
      <h2 style={{ margin: 0, flex: "1 1 120px", fontSize: 17, fontWeight: 700, color: t.text, overflowWrap: "anywhere" }}>{system.name}</h2>
      {tab && <button className="lk-hover" onClick={() => leave(load)} disabled={loading} aria-label="Refresh" style={{ ...link, padding: "8px 11px" }}><Spin busy={loading}><RefreshCw size={15} /></Spin></button>}
    </div>
  );
  if (problem) return (
    <div className="lk-panel" style={box}>{head}
      <p role="alert" style={{ margin: "0 0 16px", fontSize: 14, lineHeight: 1.6, color: t.text }}>{problem.error}</p>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button className="lk-hover" onClick={open} style={link}><RefreshCw size={15} /> Try again</button>
        <a className="lk-hover" href={system.fileUrl} target="_blank" rel="noopener noreferrer" style={link}><ExternalLink size={15} /> Open in Google Sheets</a>
      </div>
    </div>
  );
  if (!tab || !list) return <div className="lk-panel" style={box}>{head}<Bones label="Opening the system…" /></div>;

  const groups = [{ start: 0, end: tab.base - 1 }, ...tab.steps], isFms = tab.kind === "fms", seen = (c) => tab.labels[c] && !/e-?mail/i.test(tab.labels[c]); // addresses are not needed for the work
  const cols = groups.map((g) => Array.from({ length: g.end - g.start + 1 }, (_, i) => g.start + i).filter(seen));
  const cellOf = (row, c, step) => {
    const x = row.cells[c], canDone = step && c === step.status && x.options?.includes("Done") && row.open.includes(step.n);
    return <Cell key={`${row.row}-${c}-${row.key}`} t={t} cell={x} label={tab.labels[c]} draft={drafts[row.row]?.[c]} onChange={(v) => change(row, c, v)} quick={canDone && saving !== row.row ? () => save(row, { [c]: "Done" }) : null} />;
  };
  const saveButton = (row) => drafts[row.row] && (
    <button className="lk-appear" onClick={() => save(row)} disabled={!!saving} style={{ display: "inline-flex", alignItems: "center", gap: 6, minHeight: 36, padding: "6px 14px", borderRadius: 8, border: "none", background: t.primary, color: t.onPrimary, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{saving === row.row && <ButtonSpin />} Save</button>
  );
  const stepInfo = (s, key, label) => s[key] !== null && (
    <span style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 28, fontSize: 12, fontWeight: 400 }}>
      <span style={{ opacity: .8 }}>{label}:</span>
      {stepEdit?.n === s.n && stepEdit.field === key ? (
        <><input autoFocus aria-label={`${label} of ${s.what}`} value={stepEdit.to} onChange={(e) => setStepEdit({ ...stepEdit, to: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") saveStep(); if (e.key === "Escape") setStepEdit(null); }}
          style={{ width: 130, minHeight: 32, padding: "4px 8px", borderRadius: 7, border: `1px solid ${t.primary}`, background: t.card, color: t.text, fontSize: 12.5 }} />
          <button onClick={saveStep} disabled={stepEdit.busy} aria-label="Save" style={{ width: 32, height: 32, border: "none", borderRadius: 7, background: t.primary, color: t.onPrimary, cursor: "pointer" }}><Check size={14} /></button></>
      ) : (
        <button className="lk-sys" onClick={() => setStepEdit({ n: s.n, field: key, was: s[key], to: s[key] })} aria-label={`Change ${label} of ${s.what}`} style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 28, padding: "2px 6px", border: "none", borderRadius: 6, background: "transparent", color: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer", textAlign: "left" }}>{s[key] || "–"} <Pencil size={11} style={{ opacity: .8 }} /></button>
      )}
    </span>
  );
  const edge = (i) => (i ? { borderLeft: `2px solid ${t.border}` } : {}), pad = { padding: "8px 10px", verticalAlign: "top" };
  const lateTag = <span style={{ padding: "2px 8px", borderRadius: 20, fontSize: 11, fontWeight: 700, background: `${t.danger}1F`, color: t.danger }}>Late</span>;

  return (
    <div className="lk-panel" style={box}>
      {head}
      <div className="lk-work-filters" style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
        {tabs.length > 1 && <select aria-label="Tab" value={at} onChange={(e) => leave(() => { setList(null); setTyped(""); setStepEdit(null); setAt(Number(e.target.value)); setF({ view: "due", name: "", step: "", q: "", from: 0 }); })} style={field}>{tabs.map((x, i) => <option key={x.title} value={i}>{x.title.trim()}</option>)}</select>}
        <select aria-label="Which work" value={f.view} onChange={(e) => filter({ view: e.target.value })} style={field}>{VIEWS.map(([v, l]) => <option key={v} value={v}>{l} ({(list.counts[v] ?? 0).toLocaleString("en-US")})</option>)}</select>
        {tab.hasNames && list.names.length > 0 && <select aria-label="Name" value={f.name} onChange={(e) => filter({ name: e.target.value })} style={field}><option value="">All names</option>{list.names.map((n) => <option key={n}>{n}</option>)}</select>}
        {tab.steps.length > 1 && <select aria-label="Stage" value={f.step} onChange={(e) => filter({ step: e.target.value })} style={field}><option value="">All stages</option>{tab.steps.map((s, i) => <option key={s.n} value={s.n}>{i + 1}. {(s.what || "Stage").slice(0, 40)}{s.who ? ` · ${s.who.slice(0, 24)}` : ""}</option>)}</select>}
        <label style={{ ...field, display: "flex", alignItems: "center", gap: 8, flex: "1 1 190px" }}><Search size={15} color={t.sub} /><input value={typed} onChange={(e) => (unsaved ? leave(() => { setDrafts({}); setTyped(e.target.value); }) : setTyped(e.target.value))} placeholder="Search in this list" aria-label="Search in this list" style={{ border: "none", outline: "none", background: "transparent", color: t.text, fontSize: 13, width: "100%", minWidth: 0 }} /></label>
      </div>

      <div style={{ opacity: loading ? .55 : 1, transition: "opacity var(--lk-fast)" }} aria-busy={loading}>
        {!list.rows.length ? <p style={{ margin: "20px 0", fontSize: 14, color: t.sub }}>{f.view === "due" && !f.q && !f.name && f.step === "" ? "Nothing is pending till today." : "Nothing found for this choice."}</p>
          : narrow ? (
            <>
              {isFms && tab.steps.length > 0 && <details style={{ marginBottom: 12, fontSize: 13 }}><summary style={{ cursor: "pointer", padding: "8px 0", fontWeight: 600, color: t.text }}>Stages: who and when</summary>{tab.steps.map((s, i) => <div key={s.n} style={{ padding: "8px 0", borderTop: `1px solid ${t.border}`, color: t.text }}><b>{i + 1}. {s.what}</b>{stepInfo(s, "who", "Who")}{stepInfo(s, "when", "When")}</div>)}</details>}
              {list.rows.map((row) => (
                <article key={row.row} style={{ border: `1px solid ${drafts[row.row] ? t.primary : t.border}`, borderRadius: 12, padding: 12, marginBottom: 12, color: t.text, fontSize: 13 }}>
                  {groups.map((g, i) => {
                    const step = i ? g : null, wanted = !step || !isFms || row.open.includes(step.n) || f.view === "all";
                    return wanted && (
                      <div key={i} style={i ? { marginTop: 10, paddingTop: 10, borderTop: `1px solid ${t.border}` } : undefined}>
                        {step && isFms && <div style={{ fontWeight: 700, marginBottom: 6 }}>{i}. {step.what} {step.who && <span style={{ fontWeight: 400, color: t.sub }}>· {step.who}</span>}</div>}
                        {step && row.late.includes(step.n) && lateTag}
                        {cols[i].filter((c) => step || row.cells[c].v || drafts[row.row]?.[c] !== undefined).map((c) => <div key={c} style={{ display: "grid", gridTemplateColumns: "104px minmax(0,1fr)", gap: 8, alignItems: "center", padding: "4px 0" }}><span style={{ color: t.sub, fontSize: 12 }}>{tab.labels[c]}</span><span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{cellOf(row, c, step)}</span></div>)}
                      </div>
                    );
                  })}
                  {drafts[row.row] && <div style={{ marginTop: 10 }}>{saveButton(row)}</div>}
                </article>
              ))}
            </>
          ) : (
            <div className="lk-scroll" style={{ overflow: "auto", maxHeight: "70vh", border: `1px solid ${t.border}`, borderRadius: 12 }}>
              <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", fontSize: 13, color: t.text }}>
                <thead style={{ position: "sticky", top: 0, zIndex: 3 }}>
                  {isFms && <tr>{groups.map((g, i) => <th key={i} colSpan={cols[i].length + (i ? 0 : 1)} style={{ ...pad, ...edge(i), textAlign: "left", background: t.card, borderBottom: `1px solid ${t.border}` }}>{i > 0 && <><span style={{ fontSize: 13 }}>{i}. {g.what}</span>{stepInfo(g, "who", "Who")}{stepInfo(g, "when", "When")}</>}</th>)}</tr>}
                  <tr><th style={{ ...pad, background: t.hover, width: 1 }} aria-label="Save" />{groups.flatMap((g, i) => cols[i].map((c, k) => <th key={c} style={{ ...pad, ...(k ? {} : edge(i)), textAlign: "left", whiteSpace: "nowrap", fontSize: 12, fontWeight: 700, color: t.header, background: t.hover }}>{tab.labels[c]}</th>))}</tr>
                </thead>
                <tbody>
                  {list.rows.map((row) => (
                    <tr key={row.row} style={{ background: drafts[row.row] ? `${t.primary}0D` : "transparent" }}>
                      <td style={{ ...pad, borderTop: `1px solid ${t.border}` }}>{saveButton(row)}</td>
                      {groups.flatMap((g, i) => cols[i].map((c, k) => <td key={c} style={{ ...pad, ...(k ? {} : edge(i)), borderTop: `1px solid ${t.border}`, minWidth: wide(tab.labels[c]), maxWidth: 320, overflowWrap: "break-word" }}>{cellOf(row, c, i ? g : null)}{i > 0 && c === g.planned && row.late.includes(g.n) && <div style={{ marginTop: 4 }}>{lateTag}</div>}</td>))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
      {list.total > PAGE && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 10, marginTop: 14, fontSize: 13, color: t.sub }}>
          {f.from + 1}–{Math.min(f.from + PAGE, list.total)} of {list.total.toLocaleString("en-US")}
          <button className="lk-hover" disabled={!f.from || loading} onClick={() => filter({ from: f.from - PAGE })} style={{ ...link, opacity: f.from ? 1 : .5 }}>Previous</button>
          <button className="lk-hover" disabled={f.from + PAGE >= list.total || loading} onClick={() => filter({ from: f.from + PAGE })} style={{ ...link, opacity: f.from + PAGE < list.total ? 1 : .5 }}>Next</button>
        </div>
      )}
      <Toast text={note?.text || ""} bad={!!note?.bad} />
      <style>{`.lk-sys{transition:background var(--lk-fast) ease}.lk-sys:hover{background:${t.hover}!important}th .lk-sys:hover{background:rgba(255,255,255,.16)!important}@media(max-width:760px){.lk-work-filters>*{flex:1 1 100%!important}}`}</style>
    </div>
  );
}

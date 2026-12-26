import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, Square, Copy, Check, RotateCcw, Trash2 } from "lucide-react";
import { askAssistant } from "./chatApi";

const SUGGESTIONS = ["Today's summary", "Lowest score department", "Total pending", "Top 5 employees"];
const MAX = 500;
let nextId = 1;

const asOfText = (iso) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "2-digit", year: "numeric", hour: "numeric", minute: "2-digit" });

function iconBtn(t, color) {
  return { border: "none", background: "transparent", color: color || t.sub, cursor: "pointer", minWidth: 32, height: 32, padding: "0 6px", borderRadius: 8, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, fontSize: 12, fontWeight: 600, fontFamily: "inherit" };
}

function Sources({ t, m }) {
  if (m.kind === "general") return <div style={{ fontSize: 11.5, color: t.sub, marginTop: 8 }}>General answer, not from dashboard data</div>;
  if (m.kind !== "data") return null;
  return (
    <div style={{ fontSize: 11.5, color: t.sub, marginTop: 8, paddingTop: 7, borderTop: `1px solid ${t.border}`, lineHeight: 1.5 }}>
      {m.sources.map((s, i) => (
        <div key={i}>
          <div>Source: {s.source}</div>
          <div>Period: {s.period} · Filters: {s.filters}</div>
          {s.note && <div>{s.note}</div>}
        </div>
      ))}
      <div>Data as of {asOfText(m.asOf)}</div>
    </div>
  );
}

function ResultTable({ t, table }) {
  const cell = { padding: "6px 9px", whiteSpace: "nowrap", borderBottom: `1px solid ${t.border}` };
  const numeric = (v) => /^-?[\d,.]+%?$/.test(String(v));
  return (
    <div tabIndex={0} role="region" aria-label="Result table" style={{ marginTop: 10, maxHeight: 260, overflow: "auto", border: `1px solid ${t.border}`, borderRadius: 8, background: t.card }}>
      <table style={{ borderCollapse: "collapse", fontSize: 12, minWidth: "100%" }}>
        <thead><tr>{table.columns.map((c, i) => (
          <th key={i} scope="col" style={{ ...cell, position: "sticky", top: 0, background: t.card, color: t.sub, fontWeight: 600, textAlign: numeric(table.rows[0]?.[i]) ? "right" : "left" }}>{c}</th>
        ))}</tr></thead>
        <tbody>{table.rows.map((r, i) => (
          <tr key={i}>{r.map((v, j) => <td key={j} style={{ ...cell, textAlign: numeric(v) ? "right" : "left", fontVariantNumeric: "tabular-nums" }}>{v}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default function ChatPanel({ t, apiUrl, page, name, filters, bottom }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]); // { id, role, text, state: "wait"|"stream"|"done"|"stopped"|"error", ... }
  const [input, setInput] = useState("");
  const [copied, setCopied] = useState(null);
  const ctrl = useRef(null), listRef = useRef(null), inputRef = useRef(null), fabRef = useRef(null), stick = useRef(true);
  const busy = msgs.some((m) => m.state === "wait" || m.state === "stream");

  const last = msgs.at(-1);
  const chips = last?.state === "done" && last.suggestions?.length ? last.suggestions : SUGGESTIONS;

  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => { // follow the answer unless the user scrolled up
    if (open && stick.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [msgs, open]);

  const close = () => { setOpen(false); setTimeout(() => fabRef.current?.focus(), 0); };

  const ask = async (question, before) => {
    const q = question.trim();
    if (!q || ctrl.current) return;
    const c = new AbortController(), id = nextId++;
    ctrl.current = c; stick.current = true;
    const patch = (p) => setMsgs((l) => l.map((m) => (m.id === id ? { ...m, ...(typeof p === "function" ? p(m) : p) } : m)));
    const history = before.filter((m) => m.text && m.state === "done").slice(-6).map((m) => ({ role: m.role, text: m.text }));
    setMsgs([...before, { id: nextId++, role: "user", text: q, state: "done" }, { id, role: "assistant", text: "", state: "wait", question: q }]);
    setInput("");
    try {
      await askAssistant({
        apiUrl, signal: c.signal, body: { question: q, history, page, filters, name },
        onEvent: (e) => {
          if (e.t === "text") patch((m) => ({ text: m.text + e.v, state: "stream" }));
          else if (e.t === "reset") patch({ text: "", state: "wait" });
          else if (e.t === "done") patch({ state: "done", kind: e.kind, sources: e.sources, asOf: e.asOf, table: e.table, suggestions: e.suggestions });
          else if (e.t === "error") patch({ state: "error", error: e.message });
        },
      });
    } catch {
      patch(c.signal.aborted ? { state: "stopped" } : { state: "error", error: "Could not reach the server. Please retry." });
    } finally {
      if (ctrl.current === c) ctrl.current = null;
    }
  };
  const stop = () => ctrl.current?.abort();
  const clear = () => { ctrl.current?.abort(); ctrl.current = null; setMsgs([]); inputRef.current?.focus(); };
  const retry = (m) => ask(m.question, msgs.slice(0, msgs.findIndex((x) => x.id === m.id) - 1));
  const copy = async (m) => {
    try { await navigator.clipboard.writeText(m.text); setCopied(m.id); setTimeout(() => setCopied(null), 1500); } catch { /* clipboard blocked: nothing to do */ }
  };

  if (!open) return (
    <button ref={fabRef} onClick={() => setOpen(true)} aria-label="Open BSM Assistant" title="Ask BSM Assistant" style={{
      position: "fixed", bottom, right: 24, zIndex: 41, width: 48, height: 48, borderRadius: "50%", border: "none",
      cursor: "pointer", background: t.primary, color: "#fff", boxShadow: "0 6px 20px rgba(26,115,232,.4)", display: "grid", placeItems: "center",
    }}><MessageCircle size={22} /></button>
  );

  return (
    <section className="lk-chat" role="dialog" aria-label="BSM Assistant" onKeyDown={(e) => { if (e.key === "Escape") close(); }} style={{
      position: "fixed", right: 24, bottom: 24, zIndex: 75, width: 390, height: "min(620px, calc(100dvh - 48px))",
      display: "flex", flexDirection: "column", background: t.card, color: t.text, border: `1px solid ${t.border}`,
      borderRadius: 16, boxShadow: "0 12px 40px rgba(60,64,67,.3)", overflow: "hidden",
    }}>
      <style>{`
        .lk-chat button:focus-visible,.lk-chat textarea:focus-visible{outline:2px solid ${t.primary};outline-offset:1px}
        .lk-chat button:disabled{opacity:.45;cursor:default!important}
        @media(max-width:640px){.lk-chat{inset:0!important;width:auto!important;height:100dvh!important;border:none!important;border-radius:0!important;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}}
      `}</style>
      <header style={{ display: "flex", alignItems: "center", gap: 4, padding: "10px 10px 10px 16px", borderBottom: `1px solid ${t.border}` }}>
        <h3 style={{ margin: 0, flex: 1, fontSize: 15, fontWeight: 600 }}>BSM Assistant</h3>
        <button onClick={clear} disabled={!msgs.length} style={iconBtn(t)}><Trash2 size={14} /> Clear</button>
        <button onClick={close} aria-label="Close chat" style={iconBtn(t)}><X size={18} /></button>
      </header>

      <div ref={listRef} aria-live="polite" aria-busy={busy}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}
        style={{ flex: 1, overflowY: "auto", overscrollBehavior: "contain", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
        {!msgs.length && <p style={{ margin: 0, fontSize: 13.5, color: t.sub, lineHeight: 1.6 }}>Ask about scores, pending work or people, in English, Hindi or Gujarati. Answers use the filters on your screen.</p>}
        {msgs.map((m) => m.role === "user" ? (
          <div key={m.id} style={{ alignSelf: "flex-end", maxWidth: "85%", padding: "9px 13px", borderRadius: 14, background: `${t.primary}22`, fontSize: 13.5, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.text}</div>
        ) : (
          <div key={m.id} style={{ alignSelf: "flex-start", maxWidth: "94%", minWidth: 0, ...(m.table ? { width: "94%" } : {}) }}>
            <div style={{ padding: "10px 13px", borderRadius: 14, background: t.hover, fontSize: 13.5, lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {m.state === "wait" ? <span style={{ color: t.sub }}>Checking data...</span> : m.text}
              {m.state === "error" && <div role="alert" style={{ color: t.danger, marginTop: m.text ? 8 : 0 }}>{m.error}</div>}
              {m.state === "stopped" && <div style={{ color: t.sub, marginTop: m.text ? 8 : 0 }}>Stopped</div>}
              {m.table && <ResultTable t={t} table={m.table} />}
              {m.state === "done" && <Sources t={t} m={m} />}
            </div>
            {m.state !== "wait" && m.state !== "stream" && (
              <div style={{ display: "flex", marginTop: 2 }}>
                {m.text && <button onClick={() => copy(m)} style={iconBtn(t)}>{copied === m.id ? <Check size={13} /> : <Copy size={13} />}{copied === m.id ? "Copied" : "Copy"}</button>}
                <button onClick={() => retry(m)} disabled={busy} style={iconBtn(t)}><RotateCcw size={13} /> Retry</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <div style={{ padding: "10px 12px 12px", borderTop: `1px solid ${t.border}` }}>
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 9 }}>
          {chips.map((s) => (
            <button key={s} disabled={busy} onClick={() => ask(s, msgs)} style={{
              flex: "none", padding: "7px 12px", borderRadius: 16, border: `1px solid ${t.border}`, background: t.card,
              color: t.text, fontSize: 12, fontFamily: "inherit", cursor: "pointer",
            }}>{s}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(input, msgs); }} style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea ref={inputRef} rows={1} value={input} maxLength={MAX} aria-label="Your question" placeholder="Type a question..."
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input, msgs); } }}
            style={{ flex: 1, minWidth: 0, boxSizing: "border-box", height: 42, resize: "none", padding: "10px 13px", borderRadius: 12, border: `1px solid ${t.border}`, background: t.bg, color: t.text, fontSize: 16, lineHeight: "20px", fontFamily: "inherit" }} />
          {busy
            ? <button type="button" onClick={stop} aria-label="Stop" title="Stop" style={{ ...iconBtn(t, "#fff"), background: t.danger, width: 42, height: 42, borderRadius: 12 }}><Square size={15} /></button>
            : <button type="submit" disabled={!input.trim()} aria-label="Send" title="Send" style={{ ...iconBtn(t, "#fff"), background: t.primary, width: 42, height: 42, borderRadius: 12 }}><Send size={16} /></button>}
        </form>
      </div>
    </section>
  );
}

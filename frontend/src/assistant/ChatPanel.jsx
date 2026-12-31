import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, Square, Copy, Check, RotateCcw, Mic, Volume2, VolumeX, Maximize2, Minimize2, History, SquarePen, SlidersHorizontal, Download } from "lucide-react";
import ChatChart from "./ChatChart";
import ReportView, { reportText } from "./ReportView";
import { Reveal, SPEED } from "../motion";
import { askAssistant } from "./chatApi";
import { VOICE_LANGS, canListen, inAppView, listen, createSpeaker, personaOf } from "./voice";
import { loadChats, saveChat } from "./history";
import { downloadCsv, matchCommands, suggestionsOf, tableOf } from "./modules";
import HistoryPane from "./HistoryPane";
import CustomizePane from "./CustomizePane";

const MAX = 500;
const HEAD = "linear-gradient(100deg,#1A73E8,#174EA6)"; // the dashboard's blue; white text is readable on it in both themes
let nextId = 1;
const saved = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, v) => { try { localStorage.setItem(key, v); } catch { /* storage blocked: keep it for this visit only */ } };

const newChatId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const readPrefs = () => {
  let p = {};
  try { p = JSON.parse(saved("bsm-chat-prefs")) || {}; } catch { /* damaged: use the defaults */ }
  const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  return { persona: personaOf(p.persona).id, offConnectors: ids(p.offConnectors), offPlugins: ids(p.offPlugins) };
};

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

const chatCss = (t) => `
  @keyframes lkMic{50%{box-shadow:0 0 0 6px ${t.danger}33}}
  @keyframes lkChatIn{from{opacity:0;clip-path:circle(24px at calc(100% - 24px) calc(100% + 36px));transform:translateY(16px)}30%{opacity:1}to{clip-path:circle(150% at calc(100% - 24px) calc(100% + 36px))}}
  @keyframes lkChatOut{from{clip-path:circle(150% at calc(100% - 24px) calc(100% + 36px))}70%{opacity:1}to{opacity:0;clip-path:circle(24px at calc(100% - 24px) calc(100% + 36px));transform:translateY(16px)}}
  @keyframes lkMsg{from{opacity:0;transform:translateY(10px) scale(.97)}}
  @keyframes lkDot{40%{opacity:1;transform:translateY(-3px)}}
  @keyframes lkHello{from{opacity:.55;transform:scale(1)}to{opacity:0;transform:scale(1.9)}}
  @keyframes lkGrow{from{transform:scaleX(0)}}
  .lk-fab{position:fixed;right:24px;bottom:24px;z-index:41;width:48px;height:48px;border:none;border-radius:50%;cursor:pointer;background:${t.primary};color:${t.onPrimary};box-shadow:0 6px 20px rgba(26,115,232,.4);display:grid;place-items:center;transition:transform var(--lk-base) var(--lk-ease),box-shadow var(--lk-fast) ease!important}
  .lk-fab.open{z-index:76}
  .lk-fab.raised:not(.open){transform:translateY(-56px)}
  .lk-fab::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:50%;background:${t.primary};opacity:0;animation:lkHello 1.2s ease-out 1.5s 2}
  .lk-fab span{grid-area:1/1;display:grid;transition:transform var(--lk-slow) var(--lk-spring),opacity var(--lk-fast) ease}
  .lk-fab-x,.lk-fab.open .lk-fab-chat{opacity:0}
  .lk-fab .lk-fab-x{transform:rotate(-135deg) scale(.3)}
  .lk-fab.open .lk-fab-x{opacity:1;transform:none}
  .lk-fab.open .lk-fab-chat{transform:rotate(135deg) scale(.3)}
  .lk-fab:active span{scale:.85}
  @media(hover:hover){.lk-fab:not(.open):hover .lk-fab-chat{transform:rotate(-12deg) scale(1.12)}}
  .lk-chat{position:fixed;right:24px;bottom:84px;z-index:75;width:390px;height:min(620px,calc(100dvh - 108px));border-radius:16px;box-shadow:0 12px 40px rgba(60,64,67,.3);overflow:hidden;animation:lkChatIn var(--lk-slow) var(--lk-move) backwards}
  .lk-chat.wide{width:min(960px,calc(100vw - 48px));height:calc(100dvh - 108px)}
  .lk-closing>.lk-chat{animation:lkChatOut var(--lk-base) cubic-bezier(.4,0,1,1) both}
  .lk-side{position:absolute;inset:0 auto 0 0;z-index:3;width:min(300px,100%);box-sizing:border-box;display:flex;flex-direction:column;box-shadow:8px 0 24px rgba(60,64,67,.25);animation:lkSide var(--lk-base) var(--lk-ease)}
  .lk-closing>.lk-side{animation:lkSideOut var(--lk-fast) ease-in both}
  @keyframes lkSideOut{to{transform:translateX(-24px);opacity:0}}
  @media(min-width:641px){.lk-chat.wide .lk-side{position:static;flex:none;width:260px;box-shadow:none}}
  @keyframes lkSide{from{transform:translateX(-24px);opacity:0}}
  .lk-custom{animation:lkMsg var(--lk-base) var(--lk-ease)}
  .lk-closing>.lk-custom{animation:lkFadeOut var(--lk-fast) ease-in both}
  .lk-chatrow{display:flex;align-items:center}
  .lk-chatrow:hover,.lk-cmd:hover,.lk-cmd.on{background:${t.hover}}
  .lk-rowbtns{display:flex;flex:none}
  @media(hover:hover){.lk-chatrow:not(:hover):not(:focus-within) .lk-rowbtns{position:absolute;opacity:0;pointer-events:none}}
  .lk-logo{position:absolute;left:50%;top:50%;width:min(320px,88%);height:auto;transform:translate(-50%,-43%);pointer-events:none;user-select:none;transition:opacity var(--lk-base) ease}
  .lk-msg,.lk-msg-me{animation:lkMsg var(--lk-base) var(--lk-ease) backwards}
  .lk-msg{transform-origin:bottom left}.lk-msg-me{transform-origin:bottom right}
  .lk-dots{display:inline-flex;gap:3px;margin-left:5px}
  .lk-dots i{width:4px;height:4px;border-radius:50%;background:currentColor;opacity:.35;animation:lkDot 1.1s ease-in-out infinite}
  .lk-dots i:nth-child(2){animation-delay:.15s}.lk-dots i:nth-child(3){animation-delay:.3s}
  .lk-bar{animation:lkGrow var(--lk-slow) var(--lk-ease) backwards}
  .lk-chat button:focus-visible,.lk-chat textarea:focus-visible,.lk-chat input:focus-visible,.lk-chat select:focus-visible{outline:2px solid ${t.primary};outline-offset:1px}
  .lk-chat header button:focus-visible,.lk-chat header select:focus-visible{outline:2px solid #FFFFFF;outline-offset:1px}
  .lk-chat header button:not(:disabled):hover{background:rgba(255,255,255,.18)!important}
  .lk-chat .lk-mic-on{animation:lkMic 1.4s ease-in-out infinite}
  .lk-chat button:disabled{opacity:.45;cursor:default!important}
  @media(max-width:640px){
    .lk-fab{right:12px;bottom:12px}
    .lk-fab.open{visibility:hidden} /* the chat fills the screen and has its own close button */
    .lk-chat .lk-wide{display:none!important}
    .lk-chat,.lk-chat.wide{inset:0;width:auto;height:100dvh;border:none!important;border-radius:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}
    @keyframes lkChatIn{from{opacity:.6;clip-path:circle(24px at calc(100% - 36px) calc(100% - 36px))}to{opacity:1;clip-path:circle(150% at calc(100% - 36px) calc(100% - 36px))}}
    @keyframes lkChatOut{from{clip-path:circle(150% at calc(100% - 36px) calc(100% - 36px))}to{opacity:.6;clip-path:circle(24px at calc(100% - 36px) calc(100% - 36px))}}
  }
`;

// A chart with a table view behind it, or just the table when there is nothing to draw.
function Result({ t, m }) {
  const [view, setView] = useState("Chart");
  if (!m.chart) return m.table ? <ResultTable t={t} table={m.table} /> : null;
  const table = m.table || { columns: ["Name", m.chart.metric], rows: m.chart.points.map((p) => [p.x, p.s]) };
  return (
    <>
      <div style={{ display: "flex", gap: 4, marginTop: 10 }}>
        {["Chart", "Table"].map((v) => (
          <button key={v} onClick={() => setView(v)} aria-pressed={view === v} style={{ ...iconBtn(t, view === v ? t.primary : t.sub), padding: "0 12px", background: view === v ? t.card : "transparent", border: `1px solid ${view === v ? t.border : "transparent"}` }}>{v}</button>
        ))}
      </div>
      {view === "Chart" ? <ChatChart t={t} chart={m.chart} /> : <ResultTable t={t} table={table} />}
    </>
  );
}

export default function ChatPanel({ t, apiUrl, page, name, user = "guest", filters, raised, question }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState([]); // { id, role, text, state: "wait"|"stream"|"done"|"stopped"|"error", ... }
  const [input, setInput] = useState("");
  const [copied, setCopied] = useState(null);
  const [wide, setWide] = useState(false);
  const shownReport = useRef(null);
  const ctrl = useRef(null), listRef = useRef(null), inputRef = useRef(null), fabRef = useRef(null), stick = useRef(true);
  const [chats, setChats] = useState(() => loadChats(user));
  const [chatId, setChatId] = useState(newChatId);
  const [saveFailed, setSaveFailed] = useState(false);
  const [side, setSide] = useState(false);     // chat history open
  const [custom, setCustom] = useState(null);  // open tab of Customize: "voice" | "connectors" | "plugins"
  const [prefs, setPrefs] = useState(readPrefs);
  const [cmdAt, setCmdAt] = useState(0);
  const opened = useRef(null); // messages of a chat just opened: nothing new to save yet
  const [voice] = useState(canListen);
  const [lang, setLang] = useState(() => VOICE_LANGS.find(([l]) => l === saved("bsm-voice-lang"))?.[0] || "en-IN");
  const [muted, setMuted] = useState(() => saved("bsm-voice-muted") === "1");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const mic = useRef(null), speaker = useRef(null), latest = useRef({});
  latest.current = { msgs, muted, persona: personaOf(prefs.persona) };
  const busy = msgs.some((m) => m.state === "wait" || m.state === "stream");

  const last = msgs.at(-1);
  const chips = last?.state === "done" && last.suggestions?.length ? last.suggestions : suggestionsOf(prefs.offPlugins);
  const commands = matchCommands(input, prefs.offPlugins), cmd = commands[Math.min(cmdAt, commands.length - 1)];
  const setPref = (key, v) => setPrefs((p) => { const next = { ...p, [key]: v }; save("bsm-chat-prefs", JSON.stringify(next)); return next; });

  useEffect(() => {
    speaker.current = createSpeaker({
      onSpeaking: setSpeaking, getPersona: () => latest.current.persona,
      onNoVoice: (l) => setVoiceNote(`This device has no ${l} voice, so the answer is shown as text only.`),
    });
    const quiet = () => { mic.current?.cancel(); speaker.current.stop(); };
    window.addEventListener("pagehide", quiet);
    return () => { window.removeEventListener("pagehide", quiet); quiet(); ctrl.current?.abort(); };
  }, []);
  useEffect(() => { // saved when a question is sent and again when its answer is complete
    if (!msgs.length || msgs === opened.current || msgs.at(-1).state === "stream") return;
    const list = saveChat(user, chatId, msgs);
    setSaveFailed(!list);
    if (list) setChats(list);
  }, [msgs, chatId, user]);
  useEffect(() => { // another tab changed the saved chats
    const sync = (e) => { if (e.key === `bsm-chats:${user}`) setChats(loadChats(user)); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [user]);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open]);
  useEffect(() => { // follow the answer unless the user scrolled up
    const m = msgs.at(-1);
    if (!open) shownReport.current = null;
    else if (m?.report) { // a report is long: start at its total score, then leave the scroll to the reader
      if (shownReport.current !== m.id) listRef.current.scrollTop = listRef.current.querySelector(`[data-id="${m.id}"]`).offsetTop - 12;
      shownReport.current = m.id;
    } else if (stick.current && listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [msgs, open]);

  const cancelMic = () => { mic.current?.cancel(); mic.current = null; setListening(false); };
  const close = () => { cancelMic(); speaker.current.stop(); setOpen(false); setTimeout(() => fabRef.current?.focus(), 0); };

  const ask = async (question, before, spoken = false) => {
    const q = question.trim();
    if (!q || ctrl.current) return;
    const c = new AbortController(), id = nextId++;
    ctrl.current = c; stick.current = true;
    cancelMic(); speaker.current.stop(); setVoiceNote("");
    setCustom(null); if (!wide || innerWidth <= 640) setSide(false); // the answer must be in view
    let answer = "";
    const speak = (done) => { if (spoken && !latest.current.muted && !c.signal.aborted) speaker.current.feed(answer, done); };
    const patch = (p) => setMsgs((l) => l.map((m) => (m.id === id ? { ...m, ...(typeof p === "function" ? p(m) : p) } : m)));
    const history = before.map((m, i) => (m.role === "user" && before[i + 1]?.asked ? { ...m, text: before[i + 1].asked } : m)) // as understood, so "aur uska?" can follow "aur uska?"
      .filter((m) => m.text && m.state === "done").slice(-12).map((m) => ({ role: m.role, text: m.text }));
    setMsgs([...before, { id: nextId++, role: "user", text: q, state: "done" }, { id, role: "assistant", text: "", state: "wait", question: q }]);
    setInput("");
    try {
      await askAssistant({
        apiUrl, signal: c.signal, body: { question: q, history, page, filters, name, off: prefs.offConnectors },
        onEvent: (e) => {
          if (e.t === "text") { answer += e.v; patch((m) => ({ text: m.text + e.v, state: "stream" })); speak(false); }
          else if (e.t === "asked") patch({ asked: e.v, askedLabel: e.label });
          else if (e.t === "reset") { answer = ""; speaker.current.stop(); patch({ text: "", state: "wait" }); }
          else if (e.t === "done") { patch({ state: "done", kind: e.kind, sources: e.sources, asOf: e.asOf, table: e.table, chart: e.chart, report: e.report, suggestions: e.suggestions }); speak(true); }
          else if (e.t === "error") { patch({ state: "error", error: e.message }); answer = answer ? `${answer}\n${e.message}` : e.message; speak(true); }
        },
      });
    } catch {
      patch(c.signal.aborted ? { state: "stopped" } : { state: "error", error: "Could not reach the server. Please retry." });
    } finally {
      if (ctrl.current === c) ctrl.current = null;
    }
  };
  useEffect(() => { if (question) { setOpen(true); ask(question.text, latest.current.msgs); } }, [question]); // asked on another page of the dashboard
  const stop = () => { ctrl.current?.abort(); speaker.current.stop(); };
  const tapMic = () => {
    if (mic.current) { mic.current.stop(); return; } // second tap: send what was heard
    stop(); setVoiceNote(""); setInput(""); setListening(true);
    mic.current = listen({
      lang, onText: (s) => setInput(s.slice(0, MAX)),
      onEnd: (s, error) => {
        mic.current = null; setListening(false);
        if (s) ask(s.slice(0, MAX), latest.current.msgs, true); else setVoiceNote(error);
      },
    });
  };
  const toggleMute = () => { if (!muted) speaker.current.stop(); setMuted(!muted); save("bsm-voice-muted", muted ? "0" : "1"); };
  const show = (id, list) => { // switch the panel to another chat
    cancelMic(); speaker.current.stop(); setVoiceNote(""); setInput("");
    ctrl.current?.abort(); ctrl.current = null; stick.current = true;
    opened.current = list; setChatId(id); setMsgs(list);
    setCustom(null); if (!wide || innerWidth <= 640) setSide(false);
    inputRef.current?.focus();
  };
  const newChat = () => show(newChatId(), []);
  const openChat = (c) => { if (c.id === chatId) setSide(wide && innerWidth > 640); else show(c.id, c.msgs.map((m) => ({ ...m, id: nextId++ }))); };
  const runCommand = (c) => { setCmdAt(0); ask(c.ask, msgs); };
  const preview = (p) => {
    cancelMic(); speaker.current.stop(); setVoiceNote(""); latest.current.persona = p; setPref("persona", p.id);
    speaker.current.feed({ "en-IN": `Hello, I am ${p.name}. I will read your answers.`, "hi-IN": `नमस्ते, मैं ${p.name} हूँ। मैं आपके जवाब पढ़कर ${p.gender === "male" ? "सुनाऊँगा" : "सुनाऊँगी"}।`, "gu-IN": `નમસ્તે, હું ${p.name} છું. હું તમારા જવાબ વાંચી સંભળાવીશ.` }[lang], true);
  };
  const readAloud = (m) => { cancelMic(); speaker.current.stop(); setVoiceNote(""); speaker.current.feed(m.text, true, 12); };
  const retry = (m) => ask(m.question, msgs.slice(0, msgs.findIndex((x) => x.id === m.id) - 1));
  const copy = async (m) => {
    try { await navigator.clipboard.writeText(m.report ? reportText(m) : m.text); setCopied(m.id); setTimeout(() => setCopied(null), 1500); } catch { /* clipboard blocked: nothing to do */ }
  };

  return (
    <>
      <style>{chatCss(t)}</style>
      <button ref={fabRef} className={`lk-fab${open ? " open" : ""}${raised ? " raised" : ""}`} onClick={() => (open ? close() : setOpen(true))}
        aria-label={open ? "Close BSM Assistant" : "Open BSM Assistant"} aria-expanded={open} title={open ? "Close" : "Ask BSM Assistant"}>
        <span className="lk-fab-chat"><MessageCircle size={22} /></span>
        <span className="lk-fab-x"><X size={22} /></span>
      </button>
      <Reveal open={open} ms={SPEED.base}>
    <section className={`lk-chat${wide ? " wide" : ""}`} role="dialog" aria-label="BSM Assistant" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); if (custom) setCustom(null); else if (side) setSide(false); else close(); } }} style={{
      display: "flex", flexDirection: "column", background: t.card, color: t.text, border: `1px solid ${t.border}`,
    }}>
      <header style={{ display: "flex", alignItems: "center", gap: 4, padding: "12px 10px", background: HEAD, color: "#FFFFFF" }}>
        <button onClick={() => { setCustom(null); setSide(!side); }} aria-expanded={side} aria-label="Chat history" title="Chat history" style={iconBtn(t, "#FFFFFF")}><History size={17} /></button>
        <h3 style={{ margin: 0, flex: 1, minWidth: 0, fontSize: 15.5, fontWeight: 700, color: "inherit", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>BSM Assistant</h3>
        {voice && <button onClick={toggleMute} aria-pressed={muted} aria-label="Mute spoken answers" title={muted ? "Spoken answers are off" : "Spoken answers are on"} style={iconBtn(t, "#FFFFFF")}>{muted ? <VolumeX size={17} /> : <Volume2 size={17} />}</button>}
        <button onClick={newChat} disabled={!msgs.length} aria-label="New chat" title="New chat" style={iconBtn(t, "#FFFFFF")}><SquarePen size={16} /></button>
        <button onClick={() => { setSide(false); setCustom(custom ? null : "voice"); }} aria-expanded={!!custom} aria-label="Customize: voice, connectors, plugins" title="Voice, connectors, plugins" style={iconBtn(t, "#FFFFFF")}><SlidersHorizontal size={16} /></button>
        <button onClick={() => setWide(!wide)} className="lk-wide" aria-pressed={wide} aria-label="Wide chat" title={wide ? "Make the chat smaller" : "Make the chat wider"} style={iconBtn(t, "#FFFFFF")}>{wide ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
        <button onClick={close} aria-label="Close chat" style={iconBtn(t, "#FFFFFF")}><X size={18} /></button>
      </header>

      <div style={{ flex: 1, minHeight: 0, position: "relative", display: "flex" }}>
      <Reveal open={side}>{side && <HistoryPane t={t} user={user} chats={chats} setChats={setChats} current={chatId} onOpen={openChat} onNew={newChat} onClose={() => setSide(false)} btn={iconBtn(t)} />}</Reveal>
      <Reveal open={!!custom}>{custom && <CustomizePane t={t} apiUrl={apiUrl} tab={custom} setTab={setCustom} prefs={prefs} setPref={setPref} onClose={() => setCustom(null)} btn={iconBtn(t)}
        lang={lang} setLang={(v) => { setLang(v); save("bsm-voice-lang", v); }} muted={muted} toggleMute={toggleMute} onPreview={preview} speaking={speaking} onStop={() => speaker.current.stop()} />}</Reveal>
      <div style={{ flex: 1, minWidth: 0, position: "relative", display: "flex" }}>
      {/* company logo behind the messages: full colour in an empty chat, faint once there is text to read */}
      <img src="/logo.webp" alt="" aria-hidden="true" className="lk-logo" style={{ opacity: msgs.length ? 0.16 : 1 }} />
      <div ref={listRef} aria-live="polite" aria-busy={busy}
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}
        style={{ flex: 1, minWidth: 0, position: "relative", overflowY: "auto", overscrollBehavior: "contain", padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
        {!msgs.length && <p style={{ margin: 0, fontSize: 13.5, color: t.sub, lineHeight: 1.6 }}>Ask about scores, pending work, people, FMS and systems, or how scoring works, in English, Hindi or Gujarati. Type / for commands. Score answers use the filters on your screen.</p>}
        {msgs.map((m) => m.role === "user" ? (
          <div key={m.id} className="lk-msg-me" style={{ alignSelf: "flex-end", maxWidth: "85%", padding: "9px 13px", borderRadius: 14, background: `${t.primary}22`, fontSize: 13.5, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.text}</div>
        ) : (
          <div key={m.id} data-id={m.id} className="lk-msg" style={{ alignSelf: "flex-start", maxWidth: m.report ? "100%" : "94%", minWidth: 0, ...(m.report ? { width: "100%" } : m.table || m.chart ? { width: "94%" } : {}) }}>
            <div style={{ padding: "10px 13px", borderRadius: 14, background: t.hover, fontSize: 13.5, lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {m.asked && m.state !== "wait" && <div style={{ fontSize: 12, color: t.sub, marginBottom: 6 }}>{m.askedLabel}: {m.asked}</div>}
              {m.state === "wait" ? <span style={{ color: t.sub }}>Checking data<span className="lk-dots" aria-hidden="true"><i /><i /><i /></span></span> : m.text}
              {m.state === "error" && <div role="alert" style={{ color: t.danger, marginTop: m.text ? 8 : 0 }}>{m.error}</div>}
              {m.state === "stopped" && <div style={{ color: t.sub, marginTop: m.text ? 8 : 0 }}>Stopped</div>}
              {m.report ? <ReportView t={t} report={m.report} apiUrl={apiUrl} Table={ResultTable}
                onChange={(r) => setMsgs((l) => l.map((x) => (x.id === m.id ? { ...x, text: r.report.text, report: r.report, sources: r.sources, asOf: r.asOf } : x)))} /> : <Result t={t} m={m} />}
              {m.state === "done" && <Sources t={t} m={m} />}
            </div>
            {m.state !== "wait" && m.state !== "stream" && (
              <div style={{ display: "flex", marginTop: 2 }}>
                {m.text && <button onClick={() => copy(m)} style={iconBtn(t)}>{copied === m.id ? <Check size={13} /> : <Copy size={13} />}{copied === m.id ? "Copied" : "Copy"}</button>}
                {m.text && <button onClick={() => readAloud(m)} title="Read this answer aloud" style={iconBtn(t)}><Volume2 size={13} /> Listen</button>}
                {m.state === "done" && !prefs.offPlugins.includes("excel") && !inAppView() && tableOf(m) && <button onClick={() => downloadCsv(m)} title="Download the table for Excel" style={iconBtn(t)}><Download size={13} /> Download</button>}
                <button onClick={() => retry(m)} disabled={busy} style={iconBtn(t)}><RotateCcw size={13} /> Retry</button>
              </div>
            )}
          </div>
        ))}
      </div>
      </div>
      </div>

      <div style={{ padding: "10px 12px 12px", borderTop: `1px solid ${t.primary}40`, background: `${t.primary}1C` }}>
        <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 9 }}>
          {chips.map((s) => (
            <button key={s} disabled={busy} onClick={() => ask(s, msgs)} style={{
              flex: "none", padding: "7px 12px", borderRadius: 16, border: `1px solid ${t.primary}55`, background: t.card,
              color: t.text, fontSize: 12, fontWeight: 500, fontFamily: "inherit", cursor: "pointer",
            }}>{s}</button>
          ))}
        </div>
        {speaking && <button onClick={() => speaker.current.stop()} style={{ ...iconBtn(t, t.danger), marginBottom: 8, border: `1px solid ${t.border}` }}><Square size={12} /> Stop speaking</button>}
        <div role="status">{voiceNote && <div style={{ fontSize: 12.5, color: t.sub, lineHeight: 1.5, paddingBottom: 8 }}>{voiceNote}</div>}</div>
        {saveFailed && <div role="alert" style={{ fontSize: 12.5, color: t.danger, paddingBottom: 8 }}>This chat could not be saved in this browser.</div>}
        {commands.length > 0 && !busy && (
          <div role="listbox" aria-label="Commands" style={{ maxHeight: 200, overflowY: "auto", marginBottom: 8, border: `1px solid ${t.border}`, borderRadius: 10, background: t.card }}>
            {commands.map((c) => (
              <button key={c.cmd} type="button" role="option" aria-selected={c === cmd} className={`lk-cmd${c === cmd ? " on" : ""}`} onClick={() => runCommand(c)} style={{ display: "flex", gap: 10, width: "100%", padding: "9px 12px", border: "none", ...(c === cmd ? {} : { backgroundColor: "transparent" }), color: t.text, fontSize: 13, fontFamily: "inherit", textAlign: "left", cursor: "pointer" }}>
                <span style={{ color: t.primary, fontWeight: 600 }}>/{c.cmd}</span><span style={{ color: t.sub }}>{c.ask}</span>
              </button>
            ))}
          </div>
        )}
        <form onSubmit={(e) => { e.preventDefault(); if (cmd) runCommand(cmd); else ask(input, msgs); }} style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <textarea ref={inputRef} rows={1} value={input} maxLength={MAX} aria-label="Your question" placeholder={listening ? `Listening in ${VOICE_LANGS.find(([l]) => l === lang)[1]}...` : "Type a question..."}
            onChange={(e) => { if (mic.current) cancelMic(); setCmdAt(0); setInput(e.target.value); }}
            onKeyDown={(e) => {
              if (commands.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setCmdAt((cmdAt + (e.key === "ArrowDown" ? 1 : commands.length - 1)) % commands.length); return; }
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (cmd) runCommand(cmd); else ask(input, msgs); }
            }}
            style={{ flex: 1, minWidth: 0, boxSizing: "border-box", height: 42, resize: "none", padding: "10px 13px", borderRadius: 12, border: `1px solid ${t.primary}55`, background: t.card, color: t.text, fontSize: 16, lineHeight: "20px", fontFamily: "inherit" }} />
          {voice && (
            <button type="button" onClick={tapMic} className={listening ? "lk-mic-on" : undefined} aria-label={listening ? "Stop listening and send" : "Ask by voice"} title={listening ? "Stop listening and send" : "Ask by voice"}
              style={{ ...iconBtn(t, listening ? t.onPrimary : t.primary), background: listening ? t.danger : t.card, width: 42, height: 42, borderRadius: 12, flex: "none" }}><Mic size={18} /></button>
          )}
          {busy
            ? <button type="button" onClick={stop} aria-label="Stop" title="Stop" style={{ ...iconBtn(t, t.onPrimary), background: t.danger, width: 42, height: 42, borderRadius: 12 }}><Square size={15} /></button>
            : <button type="submit" disabled={!input.trim()} aria-label="Send" title="Send" style={{ ...iconBtn(t, t.onPrimary), background: t.primary, width: 42, height: 42, borderRadius: 12 }}><Send size={16} /></button>}
        </form>
      </div>
    </section>
      </Reveal>
    </>
  );
}

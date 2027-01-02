import { useEffect, useState } from "react";
import { Blocks, Check, Mic, Play, Plug, Square, X } from "lucide-react";
import { fetchConnectors } from "./chatApi";
import { CONNECTORS, PLUGINS } from "./modules";
import { PERSONAS, VOICE_LANGS, voiceFor } from "./voice";

const TABS = [["voice", "Voice", Mic], ["connectors", "Connectors", Plug], ["plugins", "Plugins", Blocks]];
const time = (iso) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });

function Switch({ t, on, onChange, label }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} style={{ flex: "none", width: 40, height: 24, padding: 3, border: "none", borderRadius: 12, cursor: "pointer", background: on ? t.primary : t.sub, display: "flex", justifyContent: on ? "flex-end" : "flex-start" }}>
      <span style={{ width: 18, height: 18, borderRadius: 9, background: "var(--ui-on-hero)" }} />
    </button>
  );
}
const Row = ({ t, title, about, extra, children }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: `1px solid ${t.border}` }}>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 13.5, fontWeight: 600 }}>{title}</div>
      <div style={{ fontSize: 12.5, lineHeight: 1.5, color: t.sub }}>{about}</div>
      {extra}
    </div>
    {children}
  </div>
);

function VoiceTab({ t, prefs, setPref, lang, setLang, muted, toggleMute, onPreview, speaking, onStop }) {
  const [uses, setUses] = useState({});
  useEffect(() => {
    let live = true;
    Promise.all(PERSONAS.map(async (p) => [p.id, await voiceFor(lang, p)])).then((l) => live && setUses(Object.fromEntries(l)));
    return () => { live = false; };
  }, [lang]);
  const language = VOICE_LANGS.find(([l]) => l === lang)[1];
  const note = (p) => {
    const u = uses[p.id];
    if (u === undefined) return "";
    if (!u) return `No ${language} voice on this device`;
    return u.match ? u.voice.name : `No ${p.gender} ${language} voice here, so ${u.voice.name} in a changed tone`;
  };
  return (
    <>
      <div role="radiogroup" aria-label="Voice" style={{ display: "grid", gap: 8 }}>
        {PERSONAS.map((p) => {
          const on = prefs.persona === p.id;
          return (
            <div key={p.id} style={{ display: "flex", alignItems: "center", border: `1px solid ${on ? t.primary : t.border}`, borderRadius: 10, background: on ? `${t.primary}14` : t.card }}>
              <button role="radio" aria-checked={on} onClick={() => setPref("persona", p.id)} style={{ flex: 1, minWidth: 0, padding: "10px 12px", border: "none", background: "transparent", color: t.text, textAlign: "left", cursor: "pointer", fontFamily: "inherit" }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13.5, fontWeight: 600 }}>{p.name}<span style={{ fontWeight: 400, color: t.sub }}>{p.gender === "male" ? "Male" : "Female"}</span>{on && <Check size={14} color={t.primary} aria-hidden="true" />}</span>
                <span style={{ display: "block", fontSize: 12.5, color: t.sub }}>{p.about}</span>
                <span style={{ display: "block", fontSize: 11.5, lineHeight: 1.4, color: t.sub, overflowWrap: "anywhere" }}>{note(p)}</span>
              </button>
              <button onClick={() => onPreview(p)} aria-label={`Hear ${p.name}`} title={`Hear ${p.name}`} style={{ flex: "none", width: 40, height: 40, marginRight: 8, border: `1px solid ${t.border}`, borderRadius: 20, background: t.card, color: t.primary, cursor: "pointer", display: "grid", placeItems: "center" }}><Play size={15} /></button>
            </div>
          );
        })}
      </div>
      {speaking && <button onClick={onStop} style={{ marginTop: 10, height: 34, padding: "0 12px", display: "inline-flex", alignItems: "center", gap: 6, border: `1px solid ${t.border}`, borderRadius: 8, background: t.card, color: t.danger, fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer" }}><Square size={12} /> Stop speaking</button>}
      <Row t={t} title="Language you speak" about="The mic listens in this language">
        <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Voice language" style={{ height: 36, padding: "0 8px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontFamily: "inherit" }}>
          {VOICE_LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Row>
      <Row t={t} title="Speak answers" about="Questions asked by mic get a spoken answer"><Switch t={t} on={!muted} onChange={toggleMute} label="Speak answers" /></Row>
      <p style={{ fontSize: 12.5, lineHeight: 1.5, color: t.sub }}>Voices come from your browser. Hinglish answers use its Hindi voice. Microsoft Edge usually has both male and female voices for Hindi and Gujarati.</p>
    </>
  );
}

function ConnectorsTab({ t, apiUrl, prefs, toggle }) {
  const [state, setState] = useState(null); // null = checking, "error", or the server's answer
  useEffect(() => {
    let live = true;
    fetchConnectors(apiUrl).then((s) => live && setState(s), () => live && setState("error"));
    return () => { live = false; };
  }, [apiUrl]);
  const status = (c) => {
    if (prefs.offConnectors.includes(c.id)) return [t.sub, "Off"];
    if (!state) return [t.sub, "Checking..."];
    const s = state[c.id];
    if (state === "error" || !s) return [t.danger, "Could not check. The server did not answer."];
    if (!s.connected) return [t.danger, `Not connected: ${s.reason}`];
    return [t.success, ["Connected", s.count != null && `${s.count.toLocaleString("en-IN")} ${c.unit}`, s.asOf && `data of ${time(s.asOf)}`].filter(Boolean).join(" · ")];
  };
  return CONNECTORS.map((c) => {
    const [color, text] = status(c);
    return (
      <Row key={c.id} t={t} title={c.name} about={c.about} extra={<div role="status" style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4, fontSize: 12, color: t.text }}><span aria-hidden="true" style={{ flex: "none", width: 8, height: 8, borderRadius: 4, background: color }} />{text}</div>}>
        <Switch t={t} on={!prefs.offConnectors.includes(c.id)} onChange={() => toggle("offConnectors", c.id)} label={`${c.name} connector`} />
      </Row>
    );
  });
}

export default function CustomizePane({ t, apiUrl, tab, setTab, prefs, setPref, onClose, btn, ...voice }) {
  const toggle = (key, id) => setPref(key, prefs[key].includes(id) ? prefs[key].filter((x) => x !== id) : [...prefs[key], id]);
  return (
    <div className="lk-custom" role="region" aria-label="Customize" style={{ position: "absolute", inset: 0, zIndex: 3, display: "flex", flexDirection: "column", background: t.card }}>
      <div style={{ display: "flex", alignItems: "center", gap: 2, padding: "8px 10px", borderBottom: `1px solid ${t.border}` }}>
        <div role="tablist" aria-label="Customize" style={{ flex: 1, display: "flex", gap: 2 }}>
          {TABS.map(([id, label, Icon]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} style={{ ...btn, height: 36, padding: "0 9px", fontSize: 12.5, color: tab === id ? t.primary : t.sub, background: tab === id ? `${t.primary}1C` : "transparent" }}><Icon size={14} /> {label}</button>
          ))}
        </div>
        <button onClick={onClose} aria-label="Close customize" title="Close" style={{ ...btn, height: 36 }}><X size={16} /></button>
      </div>
      <div role="tabpanel" aria-label={TABS.find(([id]) => id === tab)[1]} style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 14 }}>
        <div style={{ maxWidth: 560, margin: "0 auto" }}>
          {tab === "voice" && <VoiceTab t={t} prefs={prefs} setPref={setPref} {...voice} />}
          {tab === "connectors" && <ConnectorsTab t={t} apiUrl={apiUrl} prefs={prefs} toggle={toggle} />}
          {tab === "plugins" && PLUGINS.map((p) => (
            <Row key={p.id} t={t} title={p.name} about={p.about} extra={p.commands.length > 0 && <div style={{ marginTop: 4, fontSize: 12, color: t.primary }}>{p.commands.map(([c]) => `/${c}`).join("  ")}</div>}>
              <Switch t={t} on={!prefs.offPlugins.includes(p.id)} onChange={() => toggle("offPlugins", p.id)} label={`${p.name} plugin`} />
            </Row>
          ))}
        </div>
      </div>
    </div>
  );
}

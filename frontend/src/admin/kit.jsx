// The small parts that every page of the Admin Panel is made of.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Bot, Briefcase, Calculator, CircleHelp, ClipboardCheck, Code, Crown, Factory, FileText, Gauge, Headphones, Keyboard, Layers, ListChecks, Package, Search, ShieldCheck, ShoppingCart, Star, Truck, User, Users, Workflow, Wrench, X } from "lucide-react";
import { Bones, ButtonSpin, SPEED, calm } from "../motion";
import "./admin.css";

export const ICONS = { User, Users, Crown, ShieldCheck, Code, Briefcase, ClipboardCheck, ListChecks, Keyboard, CircleHelp, Layers, Workflow, Gauge, Package, Truck, Factory, Wrench, Calculator, Bot, FileText, ShoppingCart, Headphones, Star };
export const Icon = ({ name, size = 18, other = "User" }) => { const I = ICONS[name] || ICONS[other]; return <I size={size} aria-hidden="true" />; };

export const Admin = createContext(null); // { api, say, me, go, path, look, dark, depts, employees }
export const useAdmin = () => useContext(Admin);

// Loads when the page opens; `reload` keeps what is shown until the new answer is there.
export function useLoad(action, body) {
  const { api } = useAdmin(), [data, setData] = useState(null), [error, setError] = useState(""), key = JSON.stringify(body || {}), turn = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++turn.current, r = await api(action, JSON.parse(key));
    if (mine !== turn.current) return;
    if (r.ok) { setData(r); setError(""); } else setError(r.error || "It could not be loaded.");
  }, [action, key]);
  useEffect(() => { reload(); return () => { turn.current++; }; }, [reload]);
  return { data, error, reload };
}
export function Load({ of, what, children }) {
  if (of.error && !of.data) return <div className="ad-card ad-error" role="alert"><span>{of.error}</span><Btn onClick={of.reload}>Try again</Btn></div>;
  if (!of.data) return <div className="ad-card" style={{ padding: 20 }}><Bones n={6} label={`Loading ${what}…`} /></div>;
  return children(of.data);
}

export const Btn = ({ look = "plain", icon: I, busy, children, className = "", ...p }) => (
  <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy || undefined} className={`ad-btn ${look} ${className}`}>{busy ? <ButtonSpin /> : I && <I size={16} aria-hidden="true" />}{children}</button>
);
export const IconBtn = ({ label, icon: I, look = "", ...p }) => <button type="button" {...p} aria-label={label} title={p.title || label} className={`ad-icon-btn ${look}`}><I size={17} aria-hidden="true" /></button>;
export const Switch = ({ on, onChange, label, disabled }) => <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="ad-switch"><i /></button>;
export const Pill = ({ tone = "plain", children, colour }) => <span className={`ad-pill ${tone}`} style={colour && { "--pill": colour }}>{children}</span>;
export const statusTone = (s) => ({ Active: "good", Live: "good", Pilot: "info", Planned: "warn", Blocked: "bad", Inactive: "bad" }[s] || "plain");

const TONES = ["#1A73E8", "#00838F", "#5F35AE", "#156105", "#C2267E", "#A03C00", "#945700"];
export function Avatar({ name, size = 42 }) {
  const words = String(name || "?").trim().split(/\s+/), text = ((words[0]?.[0] || "?") + (words.length > 1 ? words.at(-1)[0] : "")).toUpperCase(), n = [...String(name)].reduce((a, c) => a + c.charCodeAt(0), 0);
  return <span className="ad-avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.36, background: TONES[n % TONES.length] }}>{text}</span>;
}

export function Field({ label, hint, error, children }) { // children: (props for the input) => input
  const id = useId();
  return (
    <div className={`ad-field${error ? " wrong" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-more` : undefined })}
      {(error || hint) && <small id={`${id}-more`} role={error ? "alert" : undefined}>{error || hint}</small>}
    </div>
  );
}
export const Find = ({ value, onChange, label }) => (
  <label className="ad-find"><Search size={16} aria-hidden="true" /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} /></label>
);
export const Pick = ({ label, value, onChange, options }) => <select className="ad-pick" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select>;

// A panel from the side, or a small window in the middle. The browser keeps the keyboard inside and closes it with Esc.
// before: asked when it is closed without saving; false keeps it open.
export function Sheet({ title, hint, onClose, children, foot, wide, small, before }) {
  const { look } = useAdmin(), box = useRef(null), [closing, setClosing] = useState(false), head = useId(), close = () => { if (before && !before()) return; setClosing(true); setTimeout(onClose, calm() ? 0 : SPEED.fast); };
  useEffect(() => { const d = box.current, was = document.activeElement; d.showModal(); document.documentElement.classList.add("ad-still"); return () => { d.close(); document.documentElement.classList.remove("ad-still"); was?.focus?.(); }; }, []);
  return (
    <dialog ref={box} className={`ad ad-sheet${wide ? " wide" : ""}${small ? " small" : ""}${closing ? " closing" : ""}`} style={look} aria-labelledby={head}
      onCancel={(e) => { if (e.target !== box.current) return; e.preventDefault(); close(); }} /* React also brings the event of a window inside this one */ onMouseDown={(e) => { if (e.target === box.current) close(); }}>
      <div className="ad-sheet-in">
        <header><div><h2 id={head}>{title}</h2>{hint && <p>{hint}</p>}</div><IconBtn label="Close" icon={X} onClick={close} /></header>
        <div className="ad-sheet-body">{typeof children === "function" ? children(close) : children}</div>
        {foot && <footer>{typeof foot === "function" ? foot(close) : foot}</footer>}
      </div>
    </dialog>
  );
}

export const Changes = ({ list }) => <ul className="ad-changes">{list.map((c, i) => <li key={i}><strong>{c.field}</strong><span>{String(c.from || "–")}</span><em aria-label="changes to">→</em><span>{String(c.to || "–")}</span></li>)}</ul>;
export const Empty = ({ title, children }) => <div className="ad-card ad-empty"><strong>{title}</strong>{children}</div>;

const when = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const timeText = (v) => { const d = new Date(v || NaN); return Number.isNaN(d.getTime()) ? "Never" : when.format(d); };

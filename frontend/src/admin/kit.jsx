// The small parts that every page of the Admin Panel is made of.
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { Button, EmptyState, ErrorState, IconButton, SearchBox, SidePanel, Skeleton, Switch } from "../ui/kit";
import { faceOf } from "../ui/tokens";
import { Bot, Briefcase, Calculator, CircleHelp, ClipboardCheck, Code, Crown, Factory, FileText, Gauge, Headphones, Keyboard, Layers, ListChecks, Package, ShieldCheck, ShoppingCart, Star, Truck, User, Users, Workflow, Wrench } from "lucide-react";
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
  if (of.error && !of.data) return <ErrorState title={`${what[0].toUpperCase()}${what.slice(1)} could not be loaded`} text={of.error} onRetry={of.reload} />;
  if (!of.data) return <Skeleton label={`Loading ${what}…`} />;
  return children(of.data);
}

export const Btn = ({ look = "plain", ...p }) => <Button {...p} look={look.replace(" full", "")} className={look === "text" ? "text" : look === "bad" ? "soft" : ""} />;
export const IconBtn = ({ look = "", className, ...p }) => <IconButton {...p} className={look} />;
export { Switch };
export const Pill = ({ tone = "plain", children, colour }) => <span className={`ad-pill ${tone}`} style={colour && { "--pill": colour }}>{children}</span>;
export const statusTone = (s) => ({ Active: "good", Live: "good", Pilot: "info", Planned: "warn", Blocked: "bad", Inactive: "bad" }[s] || "plain");

export function Avatar({ name, size = 42 }) {
  const words = String(name || "?").trim().split(/\s+/), text = ((words[0]?.[0] || "?") + (words.length > 1 ? words.at(-1)[0] : "")).toUpperCase();
  return <span className="ad-avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: size * 0.36, background: faceOf(name) }}>{text}</span>;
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
export const Find = SearchBox;
export const Pick = ({ label, value, onChange, options }) => <select className="ui-select" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>{options.map((o) => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{l}</option>; })}</select>;

// The shared panel, with the gaps of the forms in here.
export const Sheet = ({ hint, children, ...p }) => <SidePanel {...p} text={hint}>{(close) => <div className="ad-form ad-sheet">{typeof children === "function" ? children(close) : children}</div>}</SidePanel>;

export const Changes = ({ list }) => <ul className="ad-changes">{list.map((c, i) => <li key={i}><strong>{c.field}</strong><span>{String(c.from || "–")}</span><em aria-label="changes to">→</em><span>{String(c.to || "–")}</span></li>)}</ul>;
export const Empty = EmptyState;

const when = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const timeText = (v) => { const d = new Date(v || NaN); return Number.isNaN(d.getTime()) ? "Never" : when.format(d); };

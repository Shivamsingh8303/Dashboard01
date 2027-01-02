import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { Check, Copy, User, X } from "lucide-react";
import type { PersonName } from "./shared/api.ts";
import { api } from "./api.ts";
import { silk } from "./cloth.tsx";

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

/** Loads something when the page opens and whenever `load` changes. Keeps the old data on screen while reloading. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const run = ++latest.current;
    try {
      const result = await load();
      if (run === latest.current) { setData(result); setError(null); }
    } catch (e) {
      if (run === latest.current) setError(messageOf(e));
    }
  }, [load]);
  useEffect(() => { void reload(); return () => { latest.current++; }; }, [reload]);
  return { data, error, reload, setData };
}

/** Runs `reload` again and again while the page is in view. */
export function useRepeat(reload: () => unknown, seconds: number, on = true) {
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => { if (!document.hidden) void reload(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [reload, seconds, on]);
}

/** Runs an action and keeps its error for the page to show. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    try { await action(); setError(null); return true; } catch (e) { setError(messageOf(e)); return false; } finally { setBusy(false); }
  }, []);
  return { error, busy, run, setError };
}

const loadTeam = () => api<PersonName[]>("GET", "/team/names");
export const useTeam = (): PersonName[] => useLoad(loadTeam).data ?? [];

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { look?: "main" | "plain" | "quiet" | "danger"; busy?: boolean };

export function Button({ look = "plain", busy, className = "", children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} aria-busy={busy || undefined} className={`btn btn-${look} ${className}`}>
      {children}
    </button>
  );
}

export function IconButton({ label, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return <button type="button" title={label} aria-label={label} {...rest} className={`icon-btn ${className}`}>{children}</button>;
}

export function Toggle({ on, label, busy, onChange }: { on: boolean; label: string; busy?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} disabled={busy} className="toggle" onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function ErrorNote({ children, retry }: { children: ReactNode; retry?: () => void }) {
  return (
    <div className="note note-error" role="alert">
      <span>{children}</span>
      {retry && <Button look="quiet" onClick={retry}>Try again</Button>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><h2>{title}</h2>{children}</div>;
}

export function Loading() {
  return <p className="loading" role="status">Loading…</p>;
}

export function Dialog({ title, wide, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Left alone, the browser goes to the Close button.
    (dialog.querySelector<HTMLElement>("[data-focus]") ?? dialog).focus();
  }, []);
  return (
    <dialog ref={ref} tabIndex={-1} className={wide ? "wide" : ""} aria-labelledby={id} onClose={onClose}>
      <header><h2 id={id}>{title}</h2><IconButton label="Close" onClick={() => ref.current?.close()}><X size={18} /></IconButton></header>
      {children}
    </dialog>
  );
}

/** Asks before something that cannot be taken back. */
export function Confirm({ title, action, keep = "Cancel", danger, onYes, onClose, children }: { title: string; action: string; keep?: string; danger?: boolean; onYes: () => void; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{children}</p>
      <div className="row"><Button look={danger ? "danger" : "main"} onClick={() => { onClose(); onYes(); }}>{action}</Button><Button onClick={onClose}>{keep}</Button></div>
    </Dialog>
  );
}

/** One of a few, side by side. */
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, ReactNode][]; onChange: (value: T) => void }) {
  return (
    <div className="choice" role="group" aria-label={label}>
      {options.map(([v, name]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{name}</button>)}
    </div>
  );
}

export type Period = "7" | "30" | "90";
export const PeriodChoice = ({ value, onChange }: { value: Period; onChange: (value: Period) => void }) => <Choice label="How long" value={value} options={[["7", "7 days"], ["30", "30 days"], ["90", "90 days"]]} onChange={onChange} />;

export function Pager({ page, more, onPage, back = "Back", next = "Next" }: { page: number; more: boolean; onPage: (page: number) => void; back?: string; next?: string }) {
  if (page === 0 && !more) return null;
  return <div className="row pad"><Button disabled={page === 0} onClick={() => onPage(page - 1)}>{back}</Button><Button disabled={!more} onClick={() => onPage(page + 1)}>{next}</Button></div>;
}

export function PersonSelect({ id, label, value, team, none, onChange }: { id?: string; label?: string; value: string | null; team: PersonName[]; none: string; onChange: (id: string | null) => void }) {
  return (
    <select id={id} aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{none}</option>
      {value && !team.some((p) => p.id === value) && <option value={value}>Someone who left</option>}
      {team.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
    </select>
  );
}

/** The first letters of a name, always on the same colour for the same name. */
export function Initials({ name }: { name: string }) {
  const letters = name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0] ?? "").join("").toUpperCase();
  const sum = [...name].reduce((n, c) => n + c.codePointAt(0)!, 0);
  return <span className="initials" style={{ "--colour": silk(sum) } as CSSProperties} aria-hidden>{letters || <User size={18} />}</span>;
}

/** `rows`: for a text of several lines. `secret`: shown as dots, and still copied. */
export function CopyText({ text, label, rows, secret }: { text: string; label: string; rows?: number; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={rows ? "copy copy-long" : "copy"}>
      {rows ? <textarea readOnly rows={rows} wrap="off" value={text} aria-label={label} /> : <input readOnly type={secret ? "password" : "text"} autoComplete="off" value={text} aria-label={label} onFocus={(e) => e.target.select()} />}
      <Button onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>
        {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

/** Calls `onChange` a moment after the typing stops. */
export function SearchBox({ label, onChange }: { label: string; onChange: (text: string) => void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <input type="search" className="search" aria-label={label} placeholder={label}
      onChange={(e) => { const text = e.target.value; clearTimeout(timer.current); timer.current = setTimeout(() => onChange(text), 300); }} />
  );
}

export function when(iso: string): string {
  const at = new Date(iso);
  const today = new Date().toDateString() === at.toDateString();
  return at.toLocaleString("en-IN", today ? { hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export const rupees = (amount: number) => `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;

/** "919800000001" as "+91 98000 00001". */
export function phoneText(phone: string | null): string {
  if (!phone) return "Number hidden by WhatsApp";
  return /^91\d{10}$/.test(phone) ? `+91 ${phone.slice(2, 7)} ${phone.slice(7)}` : `+${phone}`;
}

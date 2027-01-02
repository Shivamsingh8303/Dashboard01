// The parts that every page is made of. Their colours come from tokens.js, their look from ui.css.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, CircleAlert, Inbox, Search, X } from "lucide-react";
import { ButtonSpin, CountUp, SPEED, SlideRows, calm } from "../motion";
import "./ui.css";

export const Button = ({ look = "plain", icon: I, busy, children, className = "", ...p }) => (
  <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy || undefined} className={`ui-btn ${look} ${className}`}>{busy ? <ButtonSpin /> : I && <I size={17} aria-hidden="true" />}{children}</button>
);
export const IconButton = ({ label, icon: I, className = "", title = label, ...p }) => <button type="button" {...p} aria-label={label} title={title} className={`ui-icon-btn ${className}`}><I size={19} aria-hidden="true" /></button>;

// The heading of a page. Filters or the main button go in as children.
export const PageHeader = ({ title, text, onBack, children }) => (
  <div className="ui-head">
    <div className="ui-head-copy">
      {onBack && <IconButton label="Back" icon={ArrowLeft} className="line lk-back" onClick={onBack} />}
      <div><h1>{title}</h1>{text && <p>{text}</p>}</div>
    </div>
    {children && <div className="ui-head-side">{children}</div>}
  </div>
);

// share: 0 to 100 of the ring. tone: good, bad, accent, late.
export const Ring = ({ share, tone = "accent", size = 56, width = 6 }) => {
  const r = (size - width) / 2, p = { cx: size / 2, cy: size / 2, r, fill: "none", strokeWidth: width, pathLength: 100 }, n = Math.max(0, Math.min(100, share || 0));
  return <svg className="ui-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true"><circle {...p} className="track" />{n > 0 && <circle {...p} className={`fill ${tone}`} strokeDasharray="100 100" strokeDashoffset={100 - n} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}</svg>;
};
export function NumberCard({ label, value, note, tone = "", share, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag className={`ui-card ui-number${onClick ? " lift" : ""}`} {...(onClick && { type: "button", onClick })}>
      <span className="ui-label">{label}</span>
      <span className="ui-number-row"><b className={tone}><CountUp value={value} /></b>{share != null && <Ring share={share} tone={tone || "accent"} />}</span>
      {note && <small>{note}</small>}
    </Tag>
  );
}
export const Card = ({ title, side, children, className = "" }) => <section className={`ui-card ui-section ${className}`}>{title && <header><h2>{title}</h2>{side}</header>}{children}</section>;

// columns: { key, label, align: "right", value: (row) => what it is sorted by, show: (row) => what is drawn, fixed: true = cannot be sorted }
// own: true = the first cell brings its own button. `show` also gets the place of the row. Rows without a value stay at the end in both directions.
// sort and onSort: the page keeps the order itself, and the rows come in that order already. keep: the first column stays in view.
export function DataTable({ label, columns, rows, rowKey = "id", start, sort: given, onSort, selected, onSelect, size = 50, empty = "Nothing to show", keep }) {
  const [inner, setInner] = useState(start || null), [page, setPage] = useState(0), sort = onSort ? given : inner, setSort = onSort || setInner;
  const valueOf = (c, r) => (c.value ? c.value(r) : r[c.key]), idOf = (r) => (typeof rowKey === "function" ? rowKey(r) : r[rowKey]);
  const sorted = useMemo(() => {
    const c = !onSort && sort && columns.find((x) => x.key === sort.key);
    if (!c) return rows;
    const none = (v) => v == null || v === "" || Number.isNaN(v);
    return [...rows].sort((x, y) => {
      const a = valueOf(c, x), b = valueOf(c, y);
      if (none(a) || none(b)) return none(a) - none(b);
      return (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" })) * (sort.down ? -1 : 1);
    });
  }, [rows, columns, sort]);
  const last = Math.max(0, Math.ceil(sorted.length / size) - 1), at = Math.min(page, last), shown = sorted.slice(at * size, at * size + size);
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <div className={`ui-card ui-table${keep ? " keep" : ""}`}>
      <div className="ui-table-scroll" tabIndex={0} role="region" aria-label={label}>
        <table>
          <thead><tr>{columns.map((c) => {
            const on = sort?.key === c.key, I = on && !sort.down ? ArrowUp : ArrowDown;
            return <th key={c.key} scope="col" className={`${c.align || ""} ${c.className || ""}`} aria-sort={on ? (sort.down ? "descending" : "ascending") : undefined}>
              {c.fixed ? c.label : <button type="button" className={on ? "on" : ""} onClick={() => { setSort({ key: c.key, down: on ? !sort.down : c.align === "right" }); setPage(0); }}>{c.label}<I size={14} aria-hidden="true" /></button>}</th>;
          })}</tr></thead>
          <SlideRows order={shown.map(idOf).join("|")}>{shown.map((r, n) => {
            const id = idOf(r), on = selected != null && selected === id;
            return <tr key={id} data-slide={id} className={`${on ? "on" : ""}${onSelect ? " pick" : ""}`} onClick={onSelect && (() => onSelect(r))}>{columns.map((c, i) => {
              const inside = c.show ? c.show(r, at * size + n) : valueOf(c, r) ?? "–";
              return <td key={c.key} className={`${c.align || ""} ${c.className || ""}`}>{!i && onSelect && !c.own ? <button type="button" className="ui-row-btn" aria-pressed={on} onClick={(e) => { e.stopPropagation(); onSelect(r); }}>{inside}</button> : inside}</td>;
            })}</tr>;
          })}</SlideRows>
        </table>
      </div>
      {last > 0 && <nav className="ui-pages" aria-label={`Pages of ${label}`}><span>{at * size + 1} to {at * size + shown.length} of {sorted.length}</span><Button disabled={!at} onClick={() => setPage(at - 1)}>Previous</Button><Button disabled={at === last} onClick={() => setPage(at + 1)}>Next</Button></nav>}
    </div>
  );
}

export const FilterPills = ({ label, options, value, onChange }) => <div className="ui-pills" role="group" aria-label={label}>{options.map((o) => { const [v, text] = Array.isArray(o) ? o : [o, o]; return <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>; })}</div>;
export const SearchBox = ({ label, value, onChange }) => <label className="ui-search"><Search size={17} aria-hidden="true" /><input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} /></label>;
export const Chip = ({ tone = "", children }) => <span className={`ui-chip ${tone}`}>{children}</span>; // good, warn, poor
export const Switch = ({ on, onChange, label, disabled }) => <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className="ui-switch"><i /></button>;
export function Field({ label, hint, error, children }) { // children: (props for the input) => input
  const id = useId();
  return <div className={`ui-field${error ? " wrong" : ""}`}><label htmlFor={id}>{label}</label>{children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": error || hint ? `${id}-more` : undefined })}{(error || hint) && <small id={`${id}-more`} role={error ? "alert" : undefined}>{error || hint}</small>}</div>;
}

// A panel from the side, or a small window in the middle. The browser keeps the keyboard inside and closes it with Esc.
// before: asked when it is closed; false keeps it open.
export function SidePanel({ title, text, onClose, foot, small, wide, before, children }) {
  const box = useRef(null), head = useId(), [closing, setClosing] = useState(false), close = () => { if (before && !before()) return; setClosing(true); setTimeout(onClose, calm() ? 0 : SPEED.fast); };
  useEffect(() => { const d = box.current, was = document.activeElement; d.showModal(); document.documentElement.classList.add("ui-still"); return () => { d.close(); document.documentElement.classList.remove("ui-still"); was?.focus?.(); }; }, []);
  return (
    <dialog ref={box} className={`ui-panel${small ? " small" : ""}${wide ? " wide" : ""}${closing ? " closing" : ""}`} aria-labelledby={head} onMouseDown={(e) => { if (e.target === box.current) close(); }}
      onCancel={(e) => { if (e.target !== box.current) return; e.preventDefault(); close(); }}>
      <div className="ui-panel-in">
        <header><div><h2 id={head}>{title}</h2>{text && <p>{text}</p>}</div><IconButton label="Close" icon={X} onClick={close} /></header>
        {children && <div className="ui-panel-body">{typeof children === "function" ? children(close) : children}</div>}
        {foot && <footer>{typeof foot === "function" ? foot(close) : foot}</footer>}
      </div>
    </dialog>
  );
}
export const ConfirmDialog = ({ title, text, action, bad, busy, onConfirm, onClose }) => <SidePanel small title={title} text={text} onClose={onClose} foot={(close) => <><Button onClick={close} disabled={busy}>Cancel</Button><Button look={bad ? "bad" : "main"} busy={busy} onClick={onConfirm}>{action}</Button></>} />;
export const SaveBar = ({ changes, onUndo, onSave, busy, action = "Save" }) => (
  <div className={`ui-save${changes ? "" : " idle"}`}><span role="status">{changes ? `${changes} unsaved ${changes === 1 ? "change" : "changes"}` : "No unsaved changes"}</span><Button look="ghost" disabled={!changes || busy} onClick={onUndo}>Undo changes</Button><Button look="white" disabled={!changes} busy={busy} onClick={onSave}>{action}</Button></div>
);

export const Skeleton = ({ cards = 4, label = "Loading…" }) => <div className="ui-skeleton" role="status" aria-label={label}>{Array.from({ length: cards }, (_, i) => <i key={i} />)}<i className="wide" /></div>;
export const EmptyState = ({ title, text, children }) => <div className="ui-card ui-state"><Inbox size={28} aria-hidden="true" /><strong>{title}</strong>{text && <p>{text}</p>}{children}</div>;
export const ErrorState = ({ title, text, onRetry }) => <div className="ui-card ui-state bad" role="alert"><CircleAlert size={28} aria-hidden="true" /><strong>{title}</strong>{text && <p>{text}</p>}{onRetry && <Button onClick={onRetry}>Try again</Button>}</div>;

import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CircleAlert, Copy, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { BOX_NAMES, type BoxType, type FlowKind } from "../shared/flow.ts";
import { api, ApiFailure } from "../api.ts";
import { BOX_INFO } from "../builder/boxInfo.ts";
import { KINDS } from "../builder/kinds.ts";
import { Swatch } from "../cloth.tsx";
import { useMay } from "../session.ts";
import { Button, Dialog, Empty, ErrorNote, Field, IconButton, Loading, messageOf, plural, SearchBox, Toggle, useLoad, when } from "../ui.tsx";

type Row = { id: string; name: string; active: boolean; errors: number; uses: BoxType[]; updatedAt: string };
type Words<T> = {
  kind: FlowKind; title: string; add: string;
  /** What it is for, when there is none yet. */
  about: string;
  /** What happens when one that is on is deleted. */
  ifDeleted: string;
  /** Its colours in the sample book, one per way through it. */
  colours: (row: T) => string[];
  search: (row: T) => string;
  sample: (row: T) => ReactNode;
  column?: { name: string; cell: (row: T) => ReactNode };
  starts: [value: string, name: string, about: string][];
  /** One more way to add some, beside the main button. */
  more?: (reload: () => Promise<unknown>) => ReactNode;
};

/** All bots, or all workflows: switch them on, open them, copy them, make new ones. */
export function FlowPage<T extends Row>(words: Words<T>) {
  const { kind, title, add, about, ifDeleted, search, column, more } = words;
  const { noun, path, api: at, area } = KINDS[kind];
  const change = useMay()(area, "change");
  const { data, error, reload } = useLoad(useCallback(() => api<T[]>("GET", at), [at]));
  const [problem, setProblem] = useState<{ text: string; id?: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [removing, setRemoving] = useState<T | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function run(row: T, action: () => Promise<unknown>) {
    setBusy(row.id);
    setProblem(null);
    try { await action(); } catch (e) {
      setProblem({ text: `${row.name}: ${messageOf(e)}`, id: e instanceof ApiFailure && e.problems.length ? row.id : undefined });
    }
    await reload();
    setBusy(null);
  }
  return (
    <div className="page">
      <header className="page-head"><h1>{title}</h1>{change && <div className="row">{more?.(reload)}<Button look="main" onClick={() => setAdding(true)}><Plus size={17} aria-hidden /> {add}</Button></div>}</header>
      {problem && <div className="note note-error" role="alert"><span>{problem.text}</span>{problem.id && <Link to={`${path}/${problem.id}`}>Open the {noun}</Link>}</div>}
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      {!data ? !error && <Loading /> : data.length === 0 ? (
        <Empty title={`No ${noun}s yet`}><p>{about}</p>{change && <Button look="main" onClick={() => setAdding(true)}>Make the first {noun}</Button>}</Empty>
      ) : (
        <>
          <SearchBox label={`Search ${title.toLowerCase()}`} onChange={setQ} />
          <div className="scroll">
            <table className="bots">
              <thead><tr>{change && <th>On</th>}<th>{title.slice(0, -1)}</th><th className="wide-only">What it does</th>{column && <th className="wide-only">{column.name}</th>}<th className="wide-only">Changed</th><th><span className="sr">Actions</span></th></tr></thead>
              <tbody>{data.filter((r) => `${r.name} ${search(r)}`.toLowerCase().includes(q.trim().toLowerCase())).map((r) => <FlowLine key={r.id} row={r} words={words} change={change} busy={busy === r.id} onRun={(action) => run(r, action)} onDelete={() => setRemoving(r)} />)}</tbody>
            </table>
          </div>
        </>
      )}
      {adding && <NewFlow words={words} onClose={() => setAdding(false)} />}
      {removing && (
        <Dialog title={`Delete "${removing.name}"?`} onClose={() => setRemoving(null)}>
          <p>{removing.active ? `This ${noun} is on. ${ifDeleted} ` : ""}This cannot be undone.</p>
          <div className="row"><Button look="danger" onClick={() => { const r = removing; setRemoving(null); void run(r, () => api("DELETE", `${at}/${r.id}`)); }}>Delete {noun}</Button><Button onClick={() => setRemoving(null)}>Keep it</Button></div>
        </Dialog>
      )}
    </div>
  );
}

/** One of them, with a swatch woven from its lines as in a mill's sample book. */
function FlowLine<T extends Row>({ row, words: { kind, colours, sample, column }, change, busy, onRun, onDelete }: { row: T; words: Words<T>; change: boolean; busy: boolean; onRun: (action: () => Promise<unknown>) => void; onDelete: () => void }) {
  const go = useNavigate();
  const { path, api: at } = KINDS[kind];
  return (
    <tr>
      {change && <td><Toggle on={row.active} busy={busy} label={`${row.name} is ${row.active ? "on" : "off"}`} onChange={(active) => onRun(() => api("POST", `${at}/${row.id}/active`, { active }))} /></td>}
      <td>
        <div className="bot-line">
          <Swatch colours={colours(row)} />
          <div>
            <p><Link className="strong" to={`${path}/${row.id}`}>{row.name}</Link> {!change && <span className={`badge ${row.active ? "badge-on" : ""}`}>{row.active ? "On" : "Off"}</span>}</p>
            {sample(row)}
            {row.errors > 0 && <p className="bad small"><CircleAlert size={15} aria-hidden /> {plural(row.errors, "thing")} to fix before it can be on</p>}
          </div>
        </div>
      </td>
      <td className="wide-only"><ul className="sample-uses">{row.uses.map((t) => { const Icon = BOX_INFO[t].icon; return <li key={t}><Icon size={15} aria-hidden />{BOX_NAMES[t]}</li>; })}</ul></td>
      {column && <td className="wide-only">{column.cell(row)}</td>}
      <td className="nowrap wide-only">{when(row.updatedAt)}</td>
      <td className="actions"><div className="row tight">
        <IconButton label={`Open ${row.name}`} onClick={() => go(`${path}/${row.id}`)}>{change ? <Pencil size={16} /> : <Eye size={17} />}</IconButton>
        {change && <><IconButton label={`Copy ${row.name}`} disabled={busy} onClick={() => onRun(() => api("POST", `${at}/${row.id}/copy`))}><Copy size={16} /></IconButton><IconButton label={`Delete ${row.name}`} disabled={busy} onClick={onDelete}><Trash2 size={16} /></IconButton></>}
      </div></td>
    </tr>
  );
}

function NewFlow<T extends Row>({ words: { kind, starts }, onClose }: { words: Words<T>; onClose: () => void }) {
  const go = useNavigate();
  const { noun, path, api: at } = KINDS[kind];
  const [error, setError] = useState<string | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      go(`${path}/${(await api<{ id: string }>("POST", at, Object.fromEntries(new FormData(e.currentTarget)))).id}`);
    } catch (err) { setError(messageOf(err)); }
  }
  return (
    <Dialog title={`New ${noun}`} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Field label="Name" hint="Only your team sees it.">{(id) => <input id={id} name="name" required maxLength={100} data-focus />}</Field>
        <fieldset className="stack">
          <legend>Start with</legend>
          {starts.map(([value, name, about], i) => <label key={value} className="option"><input type="radio" name="start" value={value} defaultChecked={i === 0} /><span><strong>{name}</strong><br /><span className="muted">{about}</span></span></label>)}
        </fieldset>
        <Button look="main" type="submit">Make {noun}</Button>
      </form>
    </Dialog>
  );
}

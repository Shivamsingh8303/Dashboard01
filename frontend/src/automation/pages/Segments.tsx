import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Megaphone, Pencil, Plus, Trash2, X } from "lucide-react";
import type { ContactSetup, Segment } from "../shared/api.ts";
import { needsDays, needsValue, RULE_OPS, ruleFields, ruleProblem, type FieldKind, type Filter, type Rule, type RuleField, type RuleOp } from "../shared/contacts.ts";
import { api } from "../api.ts";
import { useMay } from "../session.ts";
import { Button, Confirm, Dialog, Empty, ErrorNote, Field, IconButton, Loading, plural, useAction, useLoad, when } from "../ui.tsx";
import { loadSetup } from "./Contacts.tsx";

export function SegmentsPage() {
  const change = useMay()("contacts", "change");
  const go = useNavigate();
  const { data, error, reload } = useLoad(loadSetup);
  const { error: failed, run } = useAction();
  const [editing, setEditing] = useState<Segment | "new" | null>(null);
  const [removing, setRemoving] = useState<Segment | null>(null);
  return (
    <div className="page">
      <header className="page-head"><h1>Segments</h1>{change && <Button look="main" onClick={() => setEditing("new")}><Plus size={17} aria-hidden /> New segment</Button>}</header>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {!data ? !error && <Loading /> : data.segments.length === 0 ? (
        <Empty title="No segments yet"><p>A segment is a list that keeps itself up to date, such as "Hot parties in Surat". Campaigns can go to a segment.</p>{change && <Button look="main" onClick={() => setEditing("new")}>Make the first segment</Button>}</Empty>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr><th>Segment</th><th>Who is in it</th><th className="num">Contacts</th><th>Made on</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>{data.segments.map((s) => (
              <tr key={s.id}>
                <td><Link className="strong" to={`/contacts?segment=${s.id}`}>{s.name}</Link></td><td>{describe(s.filter, ruleFields(data.fields, []))}</td><td className="num strong">{s.count.toLocaleString("en-IN")}</td><td className="nowrap">{when(s.createdAt)}</td>
                <td className="actions">{change && <div className="row tight">
                  <IconButton label={`New campaign to ${s.name}`} onClick={() => go(`/campaigns/new?segment=${s.id}`)}><Megaphone size={17} /></IconButton>
                  <IconButton label={`Edit ${s.name}`} onClick={() => setEditing(s)}><Pencil size={16} /></IconButton>
                  <IconButton label={`Delete ${s.name}`} onClick={() => setRemoving(s)}><Trash2 size={16} /></IconButton>
                </div>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {editing && data && <SegmentDialog segment={editing === "new" ? null : editing} setup={data} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
      {removing && <Confirm title={`Delete "${removing.name}"?`} action="Delete segment" keep="Keep it" danger onClose={() => setRemoving(null)} onYes={() => void run(async () => { await api("DELETE", `/contacts/segments/${removing.id}`); await reload(); })}>The contacts themselves stay.</Confirm>}
    </div>
  );
}

function describe({ match, rules }: Filter, fields: RuleField[]): string {
  return rules.map((r) => {
    const f = fields.find((x) => x.key === r.field);
    if (!f) return "a field that is gone";
    const op = RULE_OPS[f.kind][r.op] ?? "";
    return `${f.label} ${op.includes("…") ? op.replace("…", r.value) : `${op}${needsValue(r.op) ? ` ${r.value}` : ""}`}`;
  }).join(match === "all" ? " and " : " or ");
}

const FIRST: Rule = { field: "city", op: "is", value: "" };

function SegmentDialog({ segment, setup, onClose, onSaved }: { segment: Segment | null; setup: ContactSetup; onClose: () => void; onSaved: () => void }) {
  const fields = ruleFields(setup.fields, setup.tags);
  const [filter, setFilter] = useState<Filter>(segment?.filter ?? { match: "all", rules: [FIRST] });
  const { error, busy, run } = useAction();
  const complete = filter.rules.length > 0 && filter.rules.every((r) => !ruleProblem(r, fields));
  const wanted = JSON.stringify(filter);
  const { data: found } = useLoad(useCallback(async () => (complete ? api<{ count: number }>("POST", "/contacts/segments/count", { filter: JSON.parse(wanted) }) : null), [complete, wanted]));
  const rule = (at: number, change: Partial<Rule>) => setFilter({ ...filter, rules: filter.rules.map((r, i) => (i === at ? { ...r, ...change } : r)) });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = { name: new FormData(e.currentTarget).get("name"), filter };
    void run(async () => { await (segment ? api("PUT", `/contacts/segments/${segment.id}`, body) : api("POST", "/contacts/segments", body)); onSaved(); });
  }
  return (
    <Dialog title={segment ? segment.name : "New segment"} wide onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Field label="Name">{(id) => <input id={id} name="name" defaultValue={segment?.name} required maxLength={80} data-focus />}</Field>
        <fieldset>
          <legend>Who is in it</legend>
          {filter.rules.length > 1 && (
            <select aria-label="How the rules work together" value={filter.match} onChange={(e) => setFilter({ ...filter, match: e.target.value as Filter["match"] })}>
              <option value="all">Contacts that fit all of these</option><option value="any">Contacts that fit any of these</option>
            </select>
          )}
          {filter.rules.map((r, i) => <RuleRow key={i} at={i + 1} rule={r} fields={fields} onChange={(change) => rule(i, change)} onRemove={filter.rules.length > 1 ? () => setFilter({ ...filter, rules: filter.rules.filter((_, x) => x !== i) }) : undefined} />)}
          <Button onClick={() => setFilter({ ...filter, rules: [...filter.rules, FIRST] })}><Plus size={16} aria-hidden /> Add rule</Button>
        </fieldset>
        <p role="status" className="strong">{complete ? (found ? `${plural(found.count, "contact")} now` : "Counting") : "Fill in every rule to see how many contacts fit."}</p>
        <Button look="main" type="submit" busy={busy} disabled={!complete}>Save segment</Button>
      </form>
    </Dialog>
  );
}

function RuleRow({ at, rule, fields, onChange, onRemove }: { at: number; rule: Rule; fields: RuleField[]; onChange: (change: Partial<Rule>) => void; onRemove?: () => void }) {
  const field = fields.find((f) => f.key === rule.field);
  const ops = Object.entries(field ? RULE_OPS[field.kind] : {}) as [RuleOp, string][];
  return (
    <div className="rule">
      <select aria-label={`Field of rule ${at}`} value={rule.field} onChange={(e) => { const next = fields.find((f) => f.key === e.target.value)!; onChange({ field: next.key, op: Object.keys(RULE_OPS[next.kind])[0] as RuleOp, value: "" }); }}>
        {!field && <option value={rule.field}>A field that is gone</option>}
        {fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
      </select>
      <select aria-label={`How to compare in rule ${at}`} value={rule.op} onChange={(e) => onChange({ op: e.target.value as RuleOp })}>{ops.map(([op, name]) => <option key={op} value={op}>{name}</option>)}</select>
      {field && needsValue(rule.op) ? (field.choices.length > 0
        ? <select aria-label={`Value of rule ${at}`} value={rule.value} onChange={(e) => onChange({ value: e.target.value })}><option value="" disabled>Choose</option>{rule.value && !field.choices.includes(rule.value) && <option>{rule.value}</option>}{field.choices.map((c) => <option key={c}>{c}</option>)}</select>
        : <input aria-label={`Value of rule ${at}`} value={rule.value} inputMode={needsDays(rule.op) || field.kind === "number" ? "numeric" : undefined} placeholder={needsDays(rule.op) ? "Days" : "Value"} onChange={(e) => onChange({ value: e.target.value })} />) : <span />}
      {onRemove ? <IconButton label={`Remove rule ${at}`} onClick={onRemove}><X size={16} /></IconButton> : <span />}
    </div>
  );
}

const KINDS: Record<FieldKind, string> = { text: "Text", number: "Number", date: "Date", choice: "One of a few choices" };

/** Fields that the company adds to its contacts. */
export function FieldsPage() {
  const change = useMay()("contacts", "change");
  const { data, error, reload } = useLoad(loadSetup);
  const { error: failed, busy, run } = useAction();
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<FieldKind>("text");
  const [removing, setRemoving] = useState<ContactSetup["fields"][number] | null>(null);

  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const choices = String(form.get("choices") ?? "").split("\n").map((c) => c.trim()).filter(Boolean);
    void run(async () => { await api("POST", "/contacts/fields", { label: form.get("label"), kind, choices }); setAdding(false); await reload(); });
  }
  return (
    <div className="page">
      <header className="page-head"><h1>Custom fields</h1>{change && <Button look="main" onClick={() => setAdding(true)}><Plus size={17} aria-hidden /> New field</Button>}</header>
      {(error || (failed && !adding)) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      <p className="muted">Name, number, city, sales agent, engagement and tags are always there. Add a field for anything else you want to know about a party.</p>
      {!data ? !error && <Loading /> : data.fields.length > 0 && (
        <div className="scroll">
          <table>
            <thead><tr><th>Field</th><th>Kind</th><th>In bots and templates</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>{data.fields.map((f) => (
              <tr key={f.key}><td><strong>{f.label}</strong></td><td>{KINDS[f.kind]}{f.choices.length > 0 && <p className="muted small">{f.choices.join(", ")}</p>}</td><td><code>{`{{${f.key}}}`}</code></td>
                <td className="actions">{change && <IconButton label={`Remove ${f.label}`} onClick={() => setRemoving(f)}><Trash2 size={16} /></IconButton>}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {adding && (
        <Dialog title="New field" onClose={() => setAdding(false)}>
          <form onSubmit={add}>
            {failed && <ErrorNote>{failed}</ErrorNote>}
            <Field label="Name" hint="In English letters, such as Last order date.">{(id) => <input id={id} name="label" required maxLength={40} data-focus />}</Field>
            <Field label="Kind">{(id) => <select id={id} value={kind} onChange={(e) => setKind(e.target.value as FieldKind)}>{Object.entries(KINDS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>}</Field>
            {kind === "choice" && <Field label="Choices" hint="One in each line.">{(id) => <textarea id={id} name="choices" rows={4} required />}</Field>}
            <Button look="main" type="submit" busy={busy}>Add field</Button>
          </form>
        </Dialog>
      )}
      {removing && <Confirm title={`Remove "${removing.label}"?`} action="Remove field" keep="Keep it" danger onClose={() => setRemoving(null)} onYes={() => void run(async () => { await api("DELETE", `/contacts/fields/${removing.key}`); await reload(); })}>It no longer shows on contacts. Bots that use it still can.</Confirm>}
    </div>
  );
}

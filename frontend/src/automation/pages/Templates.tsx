import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, Megaphone, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { SavedReply, TemplateList, TemplateRow } from "../shared/api.ts";
import { LANGUAGES, type TemplateStatus } from "../shared/template.ts";
import { api } from "../api.ts";
import { useMay } from "../session.ts";
import { TemplatePreview } from "../TemplatePreview.tsx";
import { Button, Choice, Confirm, Dialog, Empty, ErrorNote, Field, IconButton, Loading, SearchBox, useAction, useLoad, useRepeat } from "../ui.tsx";

export const loadTemplates = () => api<TemplateList>("GET", "/templates");
export const CATEGORY_NAMES: Record<string, string> = { MARKETING: "Marketing", UTILITY: "Utility", AUTHENTICATION: "Login code" };
const STATUS: Record<TemplateStatus, [name: string, look: string]> = {
  Draft: ["Draft", ""], Pending: ["Meta is checking it", "badge-Warm"], Approved: ["Approved", "badge-on"], Rejected: ["Rejected by Meta", "badge-Stop"], Paused: ["Paused by Meta", "badge-Stop"], Disabled: ["Not usable", ""],
};
type Group = "All" | "Approved" | "Waiting" | "Drafts" | "Stopped";
const GROUPS: Record<Exclude<Group, "All">, TemplateStatus[]> = { Approved: ["Approved"], Waiting: ["Pending"], Drafts: ["Draft"], Stopped: ["Rejected", "Paused", "Disabled"] };
export const canEdit = (t: TemplateRow) => t.status === "Draft" || t.status === "Rejected" || t.status === "Paused";

export function TemplateBadge({ status }: { status: TemplateStatus }) {
  const [name, look] = STATUS[status];
  return <span className={`badge ${look}`}>{name}</span>;
}

export function TemplatesPage() {
  const may = useMay();
  const change = may("templates", "change");
  const go = useNavigate();
  const { data, error, reload } = useLoad(loadTemplates);
  const { error: failed, busy, run } = useAction();
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<Group>("All");
  const [removing, setRemoving] = useState<TemplateRow | null>(null);
  useRepeat(reload, 30, !!data?.items.some((t) => t.status === "Pending"));
  const shown = data?.items.filter((t) => (group === "All" || GROUPS[group].includes(t.status)) && `${t.name} ${t.content.body}`.toLowerCase().includes(q.trim().toLowerCase())) ?? [];
  return (
    <div className="page">
      <header className="page-head">
        <h1>Templates</h1>
        {change && (
          <div className="row">
            {data?.connected && <Button busy={busy} onClick={() => run(async () => { await api("POST", "/templates/sync"); await reload(); })}><RefreshCw size={16} aria-hidden /> Get from Meta</Button>}
            <Button look="main" onClick={() => go("/templates/new")}><Plus size={17} aria-hidden /> New template</Button>
          </div>
        )}
      </header>
      {data && !data.connected && <div className="note"><span>You can write templates now. Sending them to Meta for approval works once the WhatsApp Business account is connected.</span>{may("connections") && <Link to="/connections">Connect the number</Link>}</div>}
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {!data ? !error && <Loading /> : data.items.length === 0 ? (
        <Empty title="No templates yet"><p>WhatsApp needs an approved template whenever you write first, or more than 24 hours after a party's last message.</p>{change && <Button look="main" onClick={() => go("/templates/new")}>Write the first template</Button>}</Empty>
      ) : (
        <>
          <div className="row filters">
            <SearchBox label="Search templates" onChange={setQ} />
            <Choice label="State" value={group} options={(["All", ...Object.keys(GROUPS)] as Group[]).map((g) => [g, <>{g} <small>{g === "All" ? data.items.length : data.items.filter((t) => GROUPS[g].includes(t.status)).length}</small></>])} onChange={setGroup} />
          </div>
          {shown.length === 0 && <p className="muted">No template fits.</p>}
          <ul className="gallery">
            {shown.map((t) => (
              <li key={t.id}>
                <TemplatePreview content={t.content} values={t.content.samples} fileId={t.fileId} />
                <div className="gallery-about">
                  <h2>{change ? <Link to={`/templates/${t.id}`}>{t.name}</Link> : t.name}</h2>
                  <p className="row tight"><TemplateBadge status={t.status} /> <span className="muted small">{CATEGORY_NAMES[t.category] ?? t.category}, {LANGUAGES[t.language] ?? t.language}</span></p>
                  {t.reason && <p className="bad small">{t.reason}</p>}
                  {t.unsupported && <p className="warn small">{t.unsupported}</p>}
                  <div className="row tight">
                    {t.status === "Approved" && !t.unsupported && may("campaigns", "change") && <IconButton label={`New campaign with ${t.name}`} onClick={() => go(`/campaigns/new?template=${t.id}`)}><Megaphone size={18} /></IconButton>}
                    {change && canEdit(t) && <IconButton label={`Edit ${t.name}`} onClick={() => go(`/templates/${t.id}`)}><Pencil size={17} /></IconButton>}
                    {change && <IconButton label={`Copy ${t.name}`} onClick={() => go(`/templates/new?from=${t.id}`)}><Copy size={17} /></IconButton>}
                    {change && <IconButton label={`Delete ${t.name}`} onClick={() => setRemoving(t)}><Trash2 size={17} /></IconButton>}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {removing && (
        <Confirm title={`Delete "${removing.name}"?`} action="Delete template" keep="Keep it" danger onClose={() => setRemoving(null)} onYes={() => void run(async () => { await api("DELETE", `/templates/${removing.id}`); await reload(); })}>
          {removing.status === "Draft" ? "This cannot be undone." : "It is deleted at Meta too, and its name cannot be used again for 30 days."}
        </Confirm>
      )}
    </div>
  );
}

/** Texts that the team often writes in a chat. */
export function RepliesPage() {
  const change = useMay()("templates", "change");
  const { data, error, reload } = useLoad(useCallback(() => api<SavedReply[]>("GET", "/replies"), []));
  const { error: failed, busy, run } = useAction();
  const [editing, setEditing] = useState<SavedReply | "new" | null>(null);
  const [removing, setRemoving] = useState<SavedReply | null>(null);
  const known = editing === "new" ? null : editing;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = { name: form.get("name"), text: form.get("text") };
    void run(async () => { await (known ? api("PUT", `/replies/${known.id}`, body) : api("POST", "/replies", body)); setEditing(null); await reload(); });
  }
  return (
    <div className="page">
      <header className="page-head"><h1>Saved replies</h1>{change && <Button look="main" onClick={() => setEditing("new")}><Plus size={17} aria-hidden /> New saved reply</Button>}</header>
      {(error || (failed && !editing)) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {!data ? !error && <Loading /> : data.length === 0 ? (
        <Empty title="No saved replies yet"><p>Save texts that your team writes again and again, such as the mill's address. Anyone can then pick them in a chat.</p>{change && <Button look="main" onClick={() => setEditing("new")}>Save the first reply</Button>}</Empty>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr><th>Short name</th><th>Reply</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>{data.map((r) => (
              <tr key={r.id}><td className="strong">{r.name}</td><td><p className="clip">{r.text}</p></td>
                <td className="actions">{change && <div className="row tight"><IconButton label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Pencil size={16} /></IconButton><IconButton label={`Delete ${r.name}`} onClick={() => setRemoving(r)}><Trash2 size={16} /></IconButton></div>}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {editing && (
        <Dialog title={known ? known.name : "New saved reply"} onClose={() => setEditing(null)}>
          <form onSubmit={submit}>
            {failed && <ErrorNote>{failed}</ErrorNote>}
            <Field label="Short name" hint="Your team finds the reply by it.">{(id) => <input id={id} name="name" defaultValue={known?.name} required maxLength={60} data-focus />}</Field>
            <Field label="Reply">{(id) => <textarea id={id} name="text" defaultValue={known?.text} required rows={6} maxLength={4096} />}</Field>
            <Button look="main" type="submit" busy={busy}>Save reply</Button>
          </form>
        </Dialog>
      )}
      {removing && <Confirm title={`Delete "${removing.name}"?`} action="Delete reply" keep="Keep it" danger onClose={() => setRemoving(null)} onYes={() => void run(async () => { await api("DELETE", `/replies/${removing.id}`); await reload(); })}>This cannot be undone.</Confirm>}
    </div>
  );
}

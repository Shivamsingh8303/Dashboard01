import { useCallback, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { HOOK_EVENTS, type Hook, type HookEvent } from "../shared/api.ts";
import { api } from "../api.ts";
import { Button, Confirm, CopyText, Dialog, Empty, ErrorNote, Field, IconButton, Loading, plural, useAction, useLoad } from "../ui.tsx";

/** Other programs that want to know when something happens here. */
export function TriggersPage() {
  const { data, error, reload } = useLoad(useCallback(() => api<Hook[]>("GET", "/settings/hooks"), []));
  const { error: failed, run } = useAction();
  const [editing, setEditing] = useState<Hook | "new" | null>(null);
  const [removing, setRemoving] = useState<Hook | null>(null);
  return (
    <div className="page">
      <header className="page-head"><h1>Triggers</h1><Button look="main" onClick={() => setEditing("new")}><Plus size={17} aria-hidden /> New trigger</Button></header>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {!data ? !error && <Loading /> : data.length === 0 ? (
        <Empty title="No triggers yet"><p>A trigger tells another program of yours at once when something happens here, such as a new contact or a new complaint.</p><Button look="main" onClick={() => setEditing("new")}>Make the first trigger</Button></Empty>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr><th>Trigger</th><th>Tells about</th><th>State</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>{data.map((h) => (
              <tr key={h.id}>
                <td><strong>{h.name}</strong><p className="muted small wrap">{h.url}</p>{h.lastError && <p className="bad small">Last call failed: {h.lastError}{h.waiting > 0 && `. ${plural(h.waiting, "call")} will be tried again`}</p>}</td>
                <td>{h.events.map((e) => HOOK_EVENTS[e]).join(", ")}</td>
                <td><span className={`badge ${h.active ? "badge-on" : ""}`}>{h.active ? "On" : "Off"}</span></td>
                <td className="actions"><div className="row tight"><IconButton label={`Edit ${h.name}`} onClick={() => setEditing(h)}><Pencil size={16} /></IconButton><IconButton label={`Delete ${h.name}`} onClick={() => setRemoving(h)}><Trash2 size={16} /></IconButton></div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {editing && <TriggerDialog hook={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
      {removing && <Confirm title={`Delete "${removing.name}"?`} action="Delete trigger" keep="Keep it" danger onClose={() => setRemoving(null)} onYes={() => void run(async () => { await api("DELETE", `/settings/hooks/${removing.id}`); await reload(); })}>The program is told nothing from now on.</Confirm>}
    </div>
  );
}

function TriggerDialog({ hook, onClose, onSaved }: { hook: Hook | null; onClose: () => void; onSaved: () => void }) {
  const { error, busy, run } = useAction();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = { name: form.get("name"), url: form.get("url"), events: form.getAll("events"), active: !hook || form.get("active") === "on" };
    void run(async () => { await (hook ? api("PUT", `/settings/hooks/${hook.id}`, body) : api("POST", "/settings/hooks", body)); onSaved(); });
  }
  return (
    <Dialog title={hook ? hook.name : "New trigger"} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Field label="Name">{(id) => <input id={id} name="name" defaultValue={hook?.name} required maxLength={80} data-focus />}</Field>
        <Field label="Address of the program" hint="It must start with https:// and take a POST with JSON.">{(id) => <input id={id} name="url" type="url" defaultValue={hook?.url} required />}</Field>
        <fieldset><legend>Tell it about</legend>{(Object.entries(HOOK_EVENTS) as [HookEvent, string][]).map(([event, name]) => <label key={event} className="check"><input type="checkbox" name="events" value={event} defaultChecked={hook?.events.includes(event)} /> {name}</label>)}</fieldset>
        {hook && <><label className="check"><input type="checkbox" name="active" defaultChecked={hook.active} /> On</label><Field label="Secret key" hint="Each call is signed with it, in the heading X-Signature-256, so that the program can check the call is ours.">{() => <CopyText text={hook.secret} label="Secret key" />}</Field></>}
        <Button look="main" type="submit" busy={busy}>{hook ? "Save changes" : "Make trigger"}</Button>
      </form>
    </Dialog>
  );
}

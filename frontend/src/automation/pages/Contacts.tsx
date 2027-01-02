import { useCallback, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Download, Pencil, Plus, Upload } from "lucide-react";
import type { ContactList, ContactRow, ContactSetup } from "../shared/api.ts";
import { OWN_FIELDS } from "../shared/contacts.ts";
import { api } from "../api.ts";
import { useMay } from "../session.ts";
import { saveExcel } from "../sheetFile.ts";
import { Button, Confirm, Dialog, Empty, ErrorNote, Field, IconButton, Initials, Loading, Pager, PersonSelect, phoneText, plural, SearchBox, useAction, useLoad, useTeam, when } from "../ui.tsx";
import { ContactDialog } from "./ContactDialog.tsx";

export const loadSetup = () => api<ContactSetup>("GET", "/contacts/setup");

export function ContactsPage() {
  const may = useMay();
  const change = may("contacts", "change");
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const segment = params.get("segment") ?? "", tag = params.get("tag") ?? "";
  const query = new URLSearchParams({ q, ...(segment ? { segment } : {}), ...(tag ? { tag } : {}) }).toString();
  const { data, error, reload } = useLoad(useCallback(() => api<ContactList>("GET", `/contacts?${query}&page=${page}`), [query, page]));
  const { data: setup, reload: reloadSetup } = useLoad(loadSetup);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<ContactRow | "new" | null>(null);
  const [allowing, setAllowing] = useState<ContactRow | null>(null);
  const { error: failed, busy, run } = useAction();

  const show = (change: () => void) => { change(); setPage(0); setPicked(new Set()); };
  const after = async () => { await Promise.all([reload(), reloadSetup()]); };
  const pick = (id: string, on: boolean) => setPicked((p) => { const next = new Set(p); if (on) next.add(id); else next.delete(id); return next; });
  const shownIds = data?.items.map((c) => c.id) ?? [];

  const download = () => run(async () => {
    const all = await api<ContactRow[]>("GET", `/contacts/all?${query}`);
    const fields = [...OWN_FIELDS, ...(setup?.fields ?? [])];
    await saveExcel("Contacts", ["Number", ...fields.map((f) => f.label), "Tags", "No offers"], all.map((c) => [
      c.phone ?? "", ...fields.map((f) => String((c as unknown as Record<string, unknown>)[f.key] ?? c.custom[f.key] ?? "")), c.tags.join(", "), c.optedOut ? "Yes" : "",
    ]));
  });

  return (
    <div className="page">
      <header className="page-head">
        <h1>Contacts</h1>
        {change && (
          <div className="row">
            <Button busy={busy} onClick={download}><Download size={16} aria-hidden /> Excel</Button>
            <Button onClick={() => setEditing("new")}><Plus size={17} aria-hidden /> Add contact</Button>
            <Button look="main" onClick={() => go("/contacts/import")}><Upload size={16} aria-hidden /> Import a file</Button>
          </div>
        )}
      </header>
      <div className="row filters">
        <SearchBox label="Search name, number or city" onChange={(t) => show(() => setQ(t))} />
        <select aria-label="Segment" value={segment} onChange={(e) => show(() => setParams(e.target.value ? { segment: e.target.value } : {}))}>
          <option value="">All segments</option>{setup?.segments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select aria-label="Tag" value={tag} onChange={(e) => show(() => setParams(e.target.value ? { tag: e.target.value } : {}))}>
          <option value="">All tags</option>{setup?.tags.map((t) => <option key={t}>{t}</option>)}
        </select>
        {data && <p className="muted">{plural(data.total, "contact")}</p>}
      </div>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {picked.size > 0 && setup && <Bulk ids={[...picked]} tags={setup.tags} onDone={async () => { setPicked(new Set()); await after(); }} />}
      {!data ? !error && <Loading /> : data.items.length === 0 ? (
        <Empty title={q || segment || tag ? "No contact matches" : "No contacts yet"}>{!q && !segment && !tag && <p>Everyone who writes to the WhatsApp number is added by itself. You can also import a file.</p>}</Empty>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr>
              {change && <th className="tick"><input type="checkbox" aria-label="All on this page" checked={shownIds.every((id) => picked.has(id))} onChange={(e) => setPicked(new Set(e.target.checked ? [...picked, ...shownIds] : [...picked].filter((id) => !shownIds.includes(id))))} /></th>}
              <th>Name</th><th>Number</th><th>City</th><th>Tags</th><th>Engagement</th><th>Offers</th><th>Last message</th><th><span className="sr">Actions</span></th>
            </tr></thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id} className={picked.has(c.id) ? "picked" : ""}>
                  {change && <td className="tick"><input type="checkbox" aria-label={`Pick ${c.name || phoneText(c.phone)}`} checked={picked.has(c.id)} onChange={(e) => pick(c.id, e.target.checked)} /></td>}
                  <td><span className="who"><Initials name={c.name} /><Link className="strong" to={`/chats/${c.id}`}>{c.name || "No name"}</Link></span></td>
                  <td className="nowrap">{phoneText(c.phone)}</td>
                  <td>{c.city}</td>
                  <td><span className="tags">{c.tags.map((t) => <span key={t}>{t}</span>)}</span></td>
                  <td>{c.engagement && <span className={`badge badge-${c.engagement}`}>{c.engagement}</span>}</td>
                  <td>{c.optedOut ? <span className="row tight"><span className="bad">Never send</span>{change && <Button look="quiet" onClick={() => setAllowing(c)}>Allow</Button>}</span> : "Allowed"}</td>
                  <td className="nowrap">{c.lastMessageAt && when(c.lastMessageAt)}</td>
                  <td className="actions"><IconButton label={`Edit ${c.name || phoneText(c.phone)}`} onClick={() => setEditing(c)}><Pencil size={16} /></IconButton></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={page} more={data.more} onPage={setPage} />}
      {editing && setup && <ContactDialog contact={editing === "new" ? null : editing} setup={setup} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void after(); }} />}
      {allowing && (
        <Confirm title="Allow offers again?" action="Allow offers" keep="Leave it off" onClose={() => setAllowing(null)} onYes={() => void run(async () => { await api("PATCH", `/contacts/${allowing.id}`, { allowOffers: true }); await reload(); })}>
          {allowing.name || phoneText(allowing.phone)} asked not to get offers. Allow them again only if this person has told you so.
        </Confirm>
      )}
    </div>
  );
}

/** The same change for all picked contacts. */
function Bulk({ ids, tags, onDone }: { ids: string[]; tags: string[]; onDone: () => Promise<void> }) {
  const may = useMay();
  const team = useTeam();
  const { error, busy, run } = useAction();
  const [doing, setDoing] = useState<"tag" | "untag" | "assign" | "delete" | null>(null);
  const [tag, setTag] = useState("");
  const [person, setPerson] = useState<string | null>(null);
  const [kept, setKept] = useState(0);
  const go = (body: object) => run(async () => {
    const r = await api<{ kept?: number }>("POST", "/contacts/bulk", { ids, ...body });
    setDoing(null);
    if (r.kept) setKept(r.kept); else await onDone();
  });
  return (
    <div className="bulk" role="group" aria-label="Picked contacts">
      <strong>{ids.length} picked</strong>
      <Button onClick={() => setDoing("tag")}>Add a tag</Button>
      <Button onClick={() => setDoing("untag")}>Remove a tag</Button>
      {may("everyone") && <Button onClick={() => setDoing("assign")}>Give to someone</Button>}
      <Button look="danger" onClick={() => setDoing("delete")}>Delete</Button>
      {(doing === "tag" || doing === "untag") && (
        <Dialog title={doing === "tag" ? "Add a tag" : "Remove a tag"} onClose={() => setDoing(null)}>
          <form onSubmit={(e) => { e.preventDefault(); void go({ action: doing, tag }); }}>
            {error && <ErrorNote>{error}</ErrorNote>}
            <Field label="Tag" hint={`For ${plural(ids.length, "contact")}.`}>{(id) => <input id={id} required maxLength={40} list="bulk-tags" value={tag} onChange={(e) => setTag(e.target.value)} data-focus />}</Field>
            <datalist id="bulk-tags">{tags.map((t) => <option key={t} value={t} />)}</datalist>
            <Button look="main" type="submit" busy={busy}>{doing === "tag" ? "Add tag" : "Remove tag"}</Button>
          </form>
        </Dialog>
      )}
      {doing === "assign" && (
        <Dialog title="Give to someone" onClose={() => setDoing(null)}>
          <form onSubmit={(e) => { e.preventDefault(); void go({ action: "assign", userId: person }); }}>
            {error && <ErrorNote>{error}</ErrorNote>}
            <Field label="Person" hint="They see these contacts and their chats.">{(id) => <PersonSelect id={id} value={person} team={team} none="Nobody in particular" onChange={setPerson} />}</Field>
            <Button look="main" type="submit" busy={busy}>Give {plural(ids.length, "contact")}</Button>
          </form>
        </Dialog>
      )}
      {doing === "delete" && (
        <Confirm title={`Delete ${plural(ids.length, "contact")}?`} action="Delete" keep="Keep them" danger onClose={() => setDoing(null)} onYes={() => void go({ action: "delete" })}>
          Their chats are deleted too. This cannot be undone. Whoever asked for no offers stays in the list, so that they are not written to again by mistake.
        </Confirm>
      )}
      {error && !doing && <span className="bad">{error}</span>}
      {kept > 0 && (
        <Dialog title="Deleted" onClose={() => { setKept(0); void onDone(); }}><p>{plural(kept, "contact")} stayed, because they asked for no offers and that must not be forgotten.</p></Dialog>
      )}
    </div>
  );
}

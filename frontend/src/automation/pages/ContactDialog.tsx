import { useState, type FormEvent } from "react";
import type { ContactRow, ContactSetup } from "../shared/api.ts";
import { OWN_FIELDS, type FieldDef } from "../shared/contacts.ts";
import { api } from "../api.ts";
import { useMay } from "../session.ts";
import { Button, Dialog, ErrorNote, Field, PersonSelect, phoneText, useAction, useTeam } from "../ui.tsx";

/** Everything we know about a party, to read or to change. Without a contact it adds one. */
export function ContactDialog({ contact, setup, onClose, onSaved }: { contact: ContactRow | null; setup: ContactSetup; onClose: () => void; onSaved: (contact: ContactRow) => void }) {
  const may = useMay();
  const change = may("contacts", "change");
  const team = useTeam();
  const { error, busy, run } = useAction();
  const [tags, setTags] = useState(contact?.tags.join(", ") ?? "");
  const [assignedTo, setAssignedTo] = useState(contact?.assignedTo ?? null);
  const fields = [...OWN_FIELDS, ...setup.fields];
  const before = (f: FieldDef) => String((contact as Record<string, unknown> | null)?.[f.key] ?? contact?.custom[f.key] ?? "");

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values = Object.fromEntries(fields.map((f) => [f.key, String(form.get(f.key) ?? "")] as const).filter(([key, v]) => v !== before(fields.find((f) => f.key === key)!)));
    const tagList = [...new Set(tags.split(",").map((t) => t.trim()).filter(Boolean))];
    void run(async () => {
      onSaved(contact
        ? await api<ContactRow>("PATCH", `/contacts/${contact.id}`, { values, tags: tagList, ...(assignedTo === contact.assignedTo ? {} : { assignedTo }) })
        : await api<ContactRow>("POST", "/contacts", { phone: form.get("phone"), values, tags: tagList }));
    });
  }
  return (
    <Dialog title={contact ? contact.name || phoneText(contact.phone) : "Add contact"} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        {contact ? <p className="muted">{phoneText(contact.phone)}</p> : <Field label="WhatsApp number" hint="Ten digits, or + in front for another country.">{(id) => <input id={id} name="phone" type="tel" required data-focus />}</Field>}
        <div className="pairs">
          {fields.map((f) => <Field key={f.key} label={f.label}>{(id) => <Input id={id} field={f} value={before(f)} disabled={!change || (f.key === "engagement" && !!contact?.optedOut)} />}</Field>)}
        </div>
        <Field label="Tags" hint="Separate them with commas.">{(id) => <input id={id} value={tags} list="known-tags" disabled={!change} onChange={(e) => setTags(e.target.value)} />}</Field>
        <datalist id="known-tags">{setup.tags.map((t) => <option key={t} value={t} />)}</datalist>
        {contact && may("everyone") && change && <Field label="Whose party">{(id) => <PersonSelect id={id} value={assignedTo} team={team} none="Nobody in particular" onChange={setAssignedTo} />}</Field>}
        {change && <Button look="main" type="submit" busy={busy}>{contact ? "Save changes" : "Add contact"}</Button>}
      </form>
    </Dialog>
  );
}

function Input({ id, field, value, disabled }: { id: string; field: FieldDef; value: string; disabled: boolean }) {
  if (field.kind === "choice") return <select id={id} name={field.key} defaultValue={value} disabled={disabled}><option value="">Not set</option>{field.choices.map((c) => <option key={c}>{c}</option>)}</select>;
  return <input id={id} name={field.key} type={field.kind === "date" ? "date" : "text"} inputMode={field.kind === "number" ? "decimal" : undefined} defaultValue={value} disabled={disabled} maxLength={500} />;
}

import { type FormEvent } from "react";
import type { ContactRow } from "../shared/api.ts";
import { api } from "../api.ts";
import { Button, Dialog, ErrorNote, Field, phoneText, useAction } from "../ui.tsx";

/** Writes down a complaint that came by phone or in a chat. */
export function ComplaintDialog({ contact, onClose, onSaved }: { contact: Pick<ContactRow, "id" | "name" | "phone">; onClose: () => void; onSaved: (id: string) => void }) {
  const { error, busy, run } = useAction();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => { onSaved((await api<{ id: string }>("POST", "/complaints", { ...fields, contactId: contact.id })).id); });
  }
  return (
    <Dialog title="New complaint" onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <p className="muted">From {contact.name || phoneText(contact.phone)}. It gets the next number.</p>
        <Field label="What is wrong">{(id) => <textarea id={id} name="issue" rows={3} required maxLength={1000} data-focus />}</Field>
        <div className="pairs">
          <Field label="Area">{(id) => <input id={id} name="area" maxLength={200} />}</Field>
          <Field label="Machine number">{(id) => <input id={id} name="machineNo" maxLength={200} />}</Field>
          <Field label="Kind of problem">{(id) => <input id={id} name="category" maxLength={200} />}</Field>
        </div>
        <Button look="main" type="submit" busy={busy}>Register complaint</Button>
      </form>
    </Dialog>
  );
}

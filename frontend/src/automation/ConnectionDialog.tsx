import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { FileSpreadsheet, Globe, MessageCircle, type LucideIcon } from "lucide-react";
import { CONNECTIONS, KEY_PLACES, ONE_ONLY, type ConnectionKind, type ConnectionRow, type FoundNumber, type KeyPlace } from "./shared/connection.ts";
import { api, ApiFailure } from "./api.ts";
import { Button, Dialog, ErrorNote, Field, messageOf, phoneText } from "./ui.tsx";

export const KIND_ICONS: Record<ConnectionKind, LucideIcon> = { whatsapp: MessageCircle, google: FileSpreadsheet, key: Globe };
const KINDS = Object.entries(CONNECTIONS) as [ConnectionKind, { name: string; about: string }][];

/** Adds an account or changes one. `taken`: kinds that are connected already. `onSaved` gets the connection's ID. */
export function ConnectionDialog({ connection, only, taken = [], onClose, onSaved }: { connection: ConnectionRow | null; only?: ConnectionKind; taken?: ConnectionKind[]; onClose: () => void; onSaved: (id: string) => unknown }) {
  const [kind, setKind] = useState<ConnectionKind | null>(connection?.kind ?? only ?? null);
  if (kind) return <Dialog key={kind} title={connection?.name ?? CONNECTIONS[kind].name} onClose={onClose}><ConnectionForm kind={kind} connection={connection} onSaved={onSaved} /></Dialog>;
  return (
    <Dialog title="Add connection" onClose={onClose}>
      <ul className="kinds">
        {KINDS.map(([k, { name, about }]) => {
          const Icon = KIND_ICONS[k];
          const has = ONE_ONLY.includes(k) && taken.includes(k);
          return <li key={k}><button type="button" disabled={has} onClick={() => setKind(k)}><span className="kind-icon"><Icon size={20} aria-hidden /></span><span><strong>{name}</strong><span className="muted">{has ? "Connected already. Edit it in the list." : about}</span></span></button></li>;
        })}
      </ul>
    </Dialog>
  );
}

function ConnectionForm({ kind, connection, onSaved }: { kind: ConnectionKind; connection: ConnectionRow | null; onSaved: (id: string) => unknown }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<{ text: string; tested: boolean } | null>(null);
  const [number, setNumber] = useState<NumberChoice>(connection ? { from: "typed" } : { from: "keys" });
  const form = useRef<HTMLFormElement>(null);
  const fail = (err: unknown) => { setFailed({ text: messageOf(err), tested: err instanceof ApiFailure && err.status === 409 }); setBusy(false); };

  /** Asks Meta which numbers the token may use. One is taken at once; from several, the person chooses. */
  async function find(texts: Record<string, unknown>): Promise<FoundNumber | null> {
    const found = await api<FoundNumber[]>("POST", "/connections/whatsapp/numbers", { id: connection?.id, token: texts.token, appSecret: texts.appSecret });
    if (found.length === 1 && !connection) return found[0]!;
    setNumber(found.length ? { from: "list", found } : { from: "typed", why: "Meta did not say which numbers belong to this token. Copy the two IDs from the page API Setup." });
    return null;
  }
  async function change() {
    setBusy(true);
    setFailed(null);
    try { await find(Object.fromEntries(new FormData(form.current!))); setBusy(false); } catch (err) { fail(err); }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const anyway = (e.nativeEvent as SubmitEvent).submitter?.hasAttribute("data-anyway") ?? false;
    const { file, chosen, ...texts } = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setFailed(null);
    try {
      let ids: Partial<FoundNumber> = {};
      if (kind === "whatsapp" && number.from !== "typed") {
        const taken = number.from === "list" ? number.found[Number(chosen)] : await find(texts);
        if (!taken) { setBusy(false); return; }
        ids = { phoneNumberId: taken.phoneNumberId, businessId: taken.businessId };
      }
      const body = { kind, ...texts, ...ids, ...(kind === "google" ? { json: await (file as File).text() } : {}), ...(kind === "key" ? { anyway } : {}) };
      await onSaved((await (connection ? api<{ id: string }>("PUT", `/connections/${connection.id}`, body) : api<{ id: string }>("POST", "/connections", body))).id);
    } catch (err) { fail(err); }
  }
  const Fields = kind === "whatsapp" ? null : FIELDS[kind];
  return (
    <form ref={form} onSubmit={submit} autoComplete="off">
      <Field label="Name" hint="So that your team knows which account it is.">{(id) => <input id={id} name="name" defaultValue={connection?.name ?? (kind === "key" ? "" : CONNECTIONS[kind].name)} required maxLength={80} data-focus />}</Field>
      {Fields ? <Fields details={connection?.details ?? {}} saved={!!connection} />
        : <WhatsAppFields details={connection?.details ?? {}} saved={!!connection} number={number} busy={busy} onNumber={(n) => { setFailed(null); setNumber(n); }} onFind={change} />}
      <p className="hint">Keys are locked away on the server. After saving, nobody can read them here, not even an Admin.</p>
      {failed && <ErrorNote>{failed.text}</ErrorNote>}
      <div className="row">
        <Button look="main" type="submit" busy={busy}>{busy ? "Testing" : "Test and save"}</Button>
        {kind === "key" && failed?.tested && <Button type="submit" busy={busy} data-anyway>Save anyway</Button>}
      </div>
    </form>
  );
}

type Part = { details: Record<string, string>; saved: boolean };

function Secret({ label, name, hint, saved, needed = true }: { label: string; name: string; hint?: ReactNode; saved: boolean; needed?: boolean }) {
  return <Field label={label} hint={hint}>{(id) => <input id={id} name={name} type="password" autoComplete="new-password" spellCheck={false} required={needed && !saved} placeholder={saved ? "Saved. Leave empty to keep it" : ""} />}</Field>;
}

/** Where the number comes from: the keys tell it, the person chooses from what Meta found, or types its IDs. */
type NumberChoice = { from: "keys" } | { from: "list"; found: FoundNumber[] } | { from: "typed"; why?: string };

function WhatsAppFields({ details, saved, number, busy, onNumber, onFind }: Part & { number: NumberChoice; busy: boolean; onNumber: (n: NumberChoice) => void; onFind: () => void }) {
  const typed = number.from === "typed";
  return (
    <>
      <Secret label="Access token" name="token" saved={saved} hint="In the Meta app, open WhatsApp, then API Setup, and press Generate access token. That one stops after a short time. For daily use, make one for a system user in Meta's Business settings." />
      <Secret label="App secret" name="appSecret" saved={!!details.appSecret} needed={!typed} hint={typed ? "In the Meta app, open App settings, then Basic. Without it, messages from parties cannot come in." : "In the Meta app, open App settings, then Basic. With these two, the app finds your number and sets up the rest at Meta."} />
      {number.from === "list" && (
        <Field label="Number" hint="Chats, campaigns and bots use this number.">
          {(id) => (
            <select id={id} name="chosen" defaultValue={Math.max(0, number.found.findIndex((n) => n.phoneNumberId === details.phoneNumberId))}>
              {number.found.map((n, i) => <option key={n.phoneNumberId} value={i}>{[phoneText(n.phone.replace(/\D/g, "")), n.name].filter(Boolean).join(", ") || n.phoneNumberId}</option>)}
            </select>
          )}
        </Field>
      )}
      {typed && (
        <>
          {number.why && <p className="note">{number.why}</p>}
          <Field label="Phone number ID" hint="On the page API Setup. It is not the phone number itself.">{(id) => <input id={id} name="phoneNumberId" inputMode="numeric" defaultValue={details.phoneNumberId} required />}</Field>
          <Field label="WhatsApp Business Account ID" hint="On the same page.">{(id) => <input id={id} name="businessId" inputMode="numeric" defaultValue={details.businessId} required />}</Field>
        </>
      )}
      <p className="other-way">{typed ? (saved ? <Button look="quiet" busy={busy} onClick={onFind}>Choose another number of this account</Button> : <Button look="quiet" onClick={() => onNumber({ from: "keys" })}>Let the app find the number</Button>)
        : <Button look="quiet" onClick={() => onNumber({ from: "typed" })}>Enter the IDs by hand</Button>}</p>
    </>
  );
}

const FIELDS: Record<Exclude<ConnectionKind, "whatsapp">, (p: Part) => ReactNode> = {
  google: ({ saved }) => (
    <Field label="Key file" hint={saved ? "Choose a file only if the key has changed." : "The JSON file that Google Cloud gives you for a service account. Sheets are then shared with the email in it."}>{(id) => <input id={id} name="file" type="file" accept="application/json,.json" required={!saved} />}</Field>
  ),
  key: KeyFields,
};

const FIELD_NAMES: Partial<Record<KeyPlace, { label: string; placeholder: string }>> = {
  header: { label: "Name of the header", placeholder: "X-Api-Key" }, basic: { label: "User name", placeholder: "" }, query: { label: "Name in the address", placeholder: "key" },
};

function KeyFields({ details, saved }: Part) {
  const [place, setPlace] = useState((details.place ?? "bearer") as KeyPlace);
  const named = FIELD_NAMES[place];
  return (
    <>
      <Field label="Address of the program" hint="The key goes to this site and nowhere else.">{(id) => <input id={id} name="site" type="url" defaultValue={details.site} placeholder="https://api.example.com" required />}</Field>
      <Field label="How it takes the key" hint="The program's guide says it, often under Authentication.">
        {(id) => <select id={id} name="place" value={place} onChange={(e) => setPlace(e.target.value as KeyPlace)}>{Object.entries(KEY_PLACES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select>}
      </Field>
      {named ? <Field label={named.label}>{(id) => <input id={id} key={place} name="field" defaultValue={details.place === place ? details.field : ""} placeholder={named.placeholder} required />}</Field> : <input type="hidden" name="field" value="" />}
      <Secret label={place === "basic" ? "Password" : "Key"} name="key" saved={saved} hint={saved ? "If you change the site, enter it again." : undefined} />
      <Field label="Address to test with" hint="May stay empty. One that only reads something, such as https://api.example.com/me">{(id) => <input id={id} name="testUrl" type="url" defaultValue={details.testUrl} />}</Field>
    </>
  );
}

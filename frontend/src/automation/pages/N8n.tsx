import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { ExternalLink, FileUp, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { APP_KEY, N8N_API_KEY, type N8nHome, type N8nLink, type N8nList, type N8nRun } from "../shared/n8n.ts";
import { api, ApiFailure } from "../api.ts";
import { silk } from "../cloth.tsx";
import { Service } from "../Service.tsx";
import { useMay } from "../session.ts";
import { Button, Confirm, CopyText, Dialog, Empty, ErrorNote, Field, IconButton, Loading, messageOf, plural, useAction, useLoad, useRepeat, when } from "../ui.tsx";

const loadHome = () => api<N8nHome>("GET", "/n8n"), loadList = () => api<N8nList>("GET", "/n8n/workflows");

/** n8n beside this app: its workflows to look at, what it sends through here, and the answers that go back. */
export function N8nPage() {
  const { data, error, reload, setData } = useLoad(loadHome);
  const change = useMay()("connections", "change");
  useRepeat(reload, 15, !!data?.connected);
  return (
    <div className="page">
      <header className="page-head"><div><h1>n8n</h1><p className="muted">n8n decides who gets which message, and when. This app sends it, shows it in Live chat, and passes the answer back.</p></div></header>
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      <Workflows />
      {!data ? !error && <Loading /> : (
        <>
          {data.link ? <Ways link={data.link} onChange={setData} /> : change ? <Connect onDone={setData} /> : <p className="note">{data.connected ? "n8n is connected. Ask an Admin if its key or addresses are needed." : "n8n is not connected yet. An Admin can do it here."}</p>}
          {data.connected && data.messages && <Messages messages={data.messages} />}
        </>
      )}
    </div>
  );
}

/* Its workflows. */

export const N8nState = ({ active }: { active: boolean | null }) => <span className={`badge ${active ? "badge-on" : ""}`}>{active === null ? "Not known" : active ? "On" : "Off"}</span>;
export const N8nRunBadge = ({ run }: { run: N8nRun }) => <span className={`badge ${run.ok ? "badge-on" : run.ok === false ? "badge-Stop" : ""}`}>{run.ok ? "Done" : run.ok === false ? "Failed" : "Running"}</span>;

function Workflows() {
  const { data, error, reload } = useLoad(loadList);
  const may = useMay();
  const { error: failed, run } = useAction();
  const [asking, setAsking] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const buttons = data && (
    <div className="row">
      {may("workflows", "change") && !data.connectionId && <AddFile look={data.items.length ? "plain" : "main"} onAdded={reload} />}
      {may("connections", "change") && !data.connectionId && <Button onClick={() => setAsking(true)}>Show them live</Button>}
      {data.connectionId && <Button onClick={reload}>Refresh</Button>}
    </div>
  );
  const fromFiles = !!data?.items.some((w) => w.fileAt);
  return (
    <section>
      <header className="page-head"><h2>Workflows in n8n</h2>{!!data?.items.length && buttons}</header>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {data?.problem && <div className="note"><span>n8n did not show its workflows. {data.problem}. The key is under <Link to="/connections">Connections</Link>.</span></div>}
      {!data ? !error && <Loading /> : data.items.length === 0 ? (
        <Empty title={data.connectionId ? "No workflows here" : "See your n8n workflows here"}>
          {!data.connectionId && <p>Open a workflow in n8n, choose Download in its menu, and add that file here. With an API key from n8n they show up by themselves; n8n gives that key with its paid plans.</p>}
          {buttons}
        </Empty>
      ) : (
        <>
          <div className="scroll">
            <table className="few">
              <thead><tr><th>Workflow</th><th>State</th><th className="wide-only">{fromFiles ? "File added" : "Last run"}</th><th><span className="sr">Actions</span></th></tr></thead>
              <tbody>{data.items.map((w) => (
                <tr key={w.id}>
                  <td><Link to={`/n8n/${w.id}`} className="strong"><strong>{w.name}</strong></Link><p className="muted small">{plural(w.boxes, "box", "boxes")}</p></td>
                  <td><N8nState active={w.active} /></td>
                  <td className="wide-only">{w.fileAt ? when(w.fileAt) : w.lastRun ? <><N8nRunBadge run={w.lastRun} /> <span className="nowrap">{when(w.lastRun.at)}</span></> : <span className="muted">Never</span>}</td>
                  <td className="actions"><div className="row tight">
                    {w.url && <a className="icon-btn" href={w.url} target="_blank" rel="noreferrer" title="Open in n8n" aria-label={`Open ${w.name} in n8n`}><ExternalLink size={16} /></a>}
                    {w.fileAt && may("workflows", "change") && <IconButton label={`Remove ${w.name}`} onClick={() => setRemoving(w)}><Trash2 size={16} /></IconButton>}
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {fromFiles && <p className="hint">These come from files, so they show the state of the day they were added. After a change in n8n, add the file again.</p>}
        </>
      )}
      {asking && data && <LiveDialog site={data.site} onClose={() => setAsking(false)} onSaved={() => { setAsking(false); void reload(); }} />}
      {removing && <Confirm title={`Remove "${removing.name}" from here?`} action="Remove it here" keep="Keep it" danger onClose={() => setRemoving(null)} onYes={() => void run(async () => { await api("DELETE", `/n8n/files/${removing.id}`); await reload(); })}>Only the drawing in this app goes away. The workflow in n8n stays as it is.</Confirm>}
    </section>
  );
}

/** Takes the file that n8n's Download gives. */
export function AddFile({ look, label = "Add from a file", onAdded }: { look?: "main" | "plain"; label?: string; onAdded: () => unknown }) {
  const { error, busy, run } = useAction();
  const input = useRef<HTMLInputElement>(null);
  const add = (files: File[]) => run(async () => {
    for (const file of files) {
      let workflow: unknown;
      try { workflow = JSON.parse(await file.text()); } catch { throw new Error(`${file.name} cannot be read. Choose the file that n8n's Download gives, which ends in .json.`); }
      await api("POST", "/n8n/files", workflow);
    }
    await onAdded();
  });
  return (
    <>
      <Button look={look} busy={busy} onClick={() => input.current?.click()}><FileUp size={17} aria-hidden /> {busy ? "Adding" : label}</Button>
      <input ref={input} type="file" multiple className="sr" tabIndex={-1} aria-label="Workflow file from n8n" accept=".json,application/json" onChange={(e) => { const files = [...e.target.files ?? []]; e.target.value = ""; if (files.length) void add(files); }} />
      {error && <ErrorNote>{error}</ErrorNote>}
    </>
  );
}

/** Keeps n8n's API key as a connection, which then shows the workflows as they are now. */
function LiveDialog({ site, onClose, onSaved }: { site: string | null; onClose: () => void; onSaved: () => void }) {
  const { error, busy, run } = useAction();
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => {
      let home: string;
      try { home = new URL(String(form.get("site"))).origin; } catch { throw new Error("Copy the address of n8n from the browser, such as https://yourname.app.n8n.cloud"); }
      await api("POST", "/connections", { kind: "key", name: "n8n", site: home, place: "header", field: N8N_API_KEY, key: form.get("key"), testUrl: `${home}/api/v1/workflows?limit=1` });
      onSaved();
    });
  }
  return (
    <Dialog title="Show the workflows live" onClose={onClose}>
      <form onSubmit={submit} autoComplete="off">
        <p>With its API key, the app sees which workflows n8n has, which are on, and how they ran.</p>
        <Field label="Address of n8n">{(id) => <input id={id} name="site" type="url" defaultValue={site ?? ""} placeholder="https://yourname.app.n8n.cloud" required data-focus />}</Field>
        <Field label="API key" hint="In n8n, open Settings, then n8n API. The free trial does not have it.">{(id) => <input id={id} name="key" type="password" autoComplete="new-password" spellCheck={false} required />}</Field>
        <p className="hint">The key is locked away on the server. After saving, nobody can read it here.</p>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button look="main" type="submit" busy={busy}>{busy ? "Testing" : "Test and save"}</Button>
      </form>
    </Dialog>
  );
}

/* The key and the two ways. */

type Change = { onChange: (home: N8nHome) => void };

function Connect({ onDone }: { onDone: (home: N8nHome) => void }) {
  const { error, busy, run } = useAction();
  return (
    <section className="service">
      <div className="service-about"><h2>Let n8n send through this app</h2><p className="muted">WhatsApp stays connected here, so Live chat keeps every message.</p></div>
      <div className="service-how">
        {error && <ErrorNote>{error}</ErrorNote>}
        <p>You get a key and an address for n8n. Nothing is sent by this step.</p>
        <Button look="main" busy={busy} onClick={() => run(async () => onDone(await api<N8nHome>("PUT", "/n8n/link", { answers: "" })))}>Connect n8n</Button>
      </div>
    </section>
  );
}

function Ways({ link, onChange }: { link: N8nLink } & Change) {
  const { error, run } = useAction();
  const [asking, setAsking] = useState<"key" | "off" | null>(null);
  return (
    <>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Service name="From n8n to the parties" about="n8n asks, and the app sends." on={!!link.heardAt && !link.refused} states={["Working", link.heardAt ? "Last call refused" : "Waiting for n8n"]} colour={silk(1)}>
        <p>In n8n, make one credential of the type <strong>Header Auth</strong> and choose it in the boxes that talk to this app.</p>
        <Labelled name="Name"><CopyText text={APP_KEY} label="Name of the header" /></Labelled>
        <Labelled name="Value"><Hidden text={link.key} label="Key for n8n" /></Labelled>
        <Labelled name="Address for sending"><CopyText text={link.send} label="Address for sending" /></Labelled>
        <Labelled name="Address for templates"><CopyText text={link.template} label="Address for templates" /></Labelled>
        {link.refused ? <p className="bad wrap">The last call, {when(link.heardAt!)}, was refused: {link.refused}</p> : link.heardAt && <p className="muted">Last call {when(link.heardAt)}.</p>}
        <div className="row other-way"><Button look="quiet" onClick={() => setAsking("key")}>Make a new key</Button><Button look="quiet" onClick={() => setAsking("off")}>Disconnect n8n</Button></div>
      </Service>
      <Answers link={link} onChange={onChange} />
      {asking === "key" && <Confirm title="Make a new key?" action="Make a new key" keep="Keep this key" onClose={() => setAsking(null)} onYes={() => void run(async () => onChange(await api<N8nHome>("POST", "/n8n/link/key")))}>The old key stops at once. n8n sends nothing until the new one is in its credential.</Confirm>}
      {asking === "off" && <Confirm title="Disconnect n8n?" action="Disconnect n8n" keep="Keep it" danger onClose={() => setAsking(null)} onYes={() => void run(async () => onChange(await api<N8nHome>("DELETE", "/n8n/link")))}>Its messages stop going out, and it hears no more answers. The chats stay.</Confirm>}
    </>
  );
}

function Answers({ link, onChange }: { link: N8nLink } & Change) {
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const works = !!link.answers && !link.problem;
  async function ask(method: "PUT" | "POST", path: string, body?: unknown) {
    setBusy(true);
    setFailed(null);
    try { onChange(await api<N8nHome>(method, path, body)); } catch (e) { setFailed(e instanceof ApiFailure && e.status === 400 ? "This is not an address that n8n can be reached at. Copy the production address of its Webhook box; it starts with https://" : messageOf(e)); }
    setBusy(false);
  }
  return (
    <Service name="From the parties to n8n" about="When a party answers a message from n8n, n8n hears it too." on={works} states={["Working", link.answers ? "Not reaching n8n" : "Not set up"]} colour={silk(4)}>
      <form key={link.answers} className="answers" onSubmit={(e) => { e.preventDefault(); void ask("PUT", "/n8n/link", { answers: new FormData(e.currentTarget).get("answers") }); }}>
        <Field label="Address for answers" hint="In n8n, open the Webhook box that takes the answers, choose Production URL, and copy it.">
          {(id) => <div className="copy"><input id={id} name="answers" type="url" defaultValue={link.answers} placeholder="https://yourname.app.n8n.cloud/webhook/…" /><Button type="submit" busy={busy}>Save</Button></div>}
        </Field>
      </form>
      {failed && <ErrorNote>{failed}</ErrorNote>}
      {link.problem && <div className="silent"><p className="wrap">{link.problem}.{link.waiting > 0 && ` ${plural(link.waiting, "answer")} will be tried again.`}</p><Button busy={busy} onClick={() => ask("POST", "/n8n/link/test")}>Test again</Button></div>}
      <p className="hint">Only parties that n8n has written to are passed on. A tap on a button of its message is answered by n8n, not by a bot.</p>
    </Service>
  );
}

const Labelled = ({ name, children }: { name: string; children: ReactNode }) => <div className="field"><span className="label">{name}</span>{children}</div>;

/** A key that others in the room should not read. */
function Hidden({ text, label }: { text: string; label: string }) {
  const [shown, setShown] = useState(false);
  return <div className="hidden-key"><CopyText text={text} label={label} secret={!shown} /><Button look="quiet" aria-pressed={shown} onClick={() => setShown(!shown)}>{shown ? "Hide" : "Show"}</Button></div>;
}

/* What went out. */

const STATUS: Record<string, [name: string, look: string]> = { sending: ["Sending", ""], sent: ["Sent", ""], delivered: ["Delivered", ""], read: ["Read", "badge-on"], failed: ["Not sent", "badge-Stop"] };

function Messages({ messages }: { messages: NonNullable<N8nHome["messages"]> }) {
  return (
    <section>
      <h2>Latest messages from n8n</h2>
      {messages.length === 0 ? <p className="muted">Nothing yet. What n8n sends shows up here and in Live chat.</p> : (
        <div className="scroll">
          <table className="few">
            <thead><tr><th>Party</th><th className="wide-only">Message</th><th>State</th><th className="wide-only">When</th></tr></thead>
            <tbody>{messages.map((m) => {
              const [name, look] = STATUS[m.status] ?? [m.status, ""];
              return (
                <tr key={m.id}>
                  <td><Link to={`/chats/${m.contactId}`} className="strong"><strong>{m.contactName || "No name"}</strong></Link></td>
                  <td className="wide-only"><p className="one-line">{m.text}</p></td>
                  <td><span className={`badge ${look}`}>{name}</span>{m.error && <p className="bad small wrap">{m.error}</p>}</td>
                  <td className="wide-only nowrap">{when(m.at)}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

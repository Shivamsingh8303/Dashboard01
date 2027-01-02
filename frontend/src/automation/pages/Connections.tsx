import { useCallback, useState, type ReactNode } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { CONNECTIONS, type ConnectionKind, type ConnectionList, type ConnectionRow, type ConnectionState } from "../shared/connection.ts";
import { api } from "../api.ts";
import { silk } from "../cloth.tsx";
import { ConnectionDialog, KIND_ICONS } from "../ConnectionDialog.tsx";
import { Thread } from "../Service.tsx";
import { useMay } from "../session.ts";
import { Button, Confirm, Empty, ErrorNote, IconButton, Loading, phoneText, useAction, useLoad, when } from "../ui.tsx";

const COLOURS: Record<ConnectionKind, string> = { whatsapp: silk(1), google: silk(4), key: silk(2) };
const STATES: Record<ConnectionState, string> = { working: "Working", failed: "Not working", untested: "Not tested yet" };

/** Accounts in other programs: added once, then chosen wherever they are needed. */
export function ConnectionsPage() {
  const { data, error, reload, setData } = useLoad(useCallback(() => api<ConnectionList>("GET", "/connections"), []));
  const change = useMay()("connections", "change");
  const { error: failed, run } = useAction();
  const [editing, setEditing] = useState<ConnectionRow | "new" | null>(null);
  const [removing, setRemoving] = useState<ConnectionRow | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  async function ask(c: ConnectionRow, what: "test" | "receive") {
    setTesting(c.id);
    setDone(null);
    await run(async () => {
      const list = await api<ConnectionList>("POST", `/connections/${c.id}/${what}`);
      setData(list);
      const now = list.items.find((x) => x.id === c.id);
      if (what === "test" ? now?.state === "working" : now?.details.receives) setDone(what === "test" ? `${c.name} works.` : "Messages from parties come in now.");
    });
    setTesting(null);
  }
  const add = change && data?.ready && <Button look="main" onClick={() => setEditing("new")}><Plus size={17} aria-hidden /> Add connection</Button>;
  return (
    <div className="page">
      <header className="page-head"><div><h1>Connections</h1><p className="muted">Add an account once, then choose it in any box.</p></div>{add}</header>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {done && <div className="note note-good" role="status"><span>{done}</span></div>}
      {data && !data.ready && <div className="note"><span>The server cannot keep keys yet. Set <code>CONNECTIONS_KEY</code> in its settings to at least 24 random letters and numbers, then restart it.</span></div>}
      {!data ? !error && <Loading /> : data.items.length + data.fromServer.length === 0 ? (
        <Empty title="No connections yet"><p>Start with WhatsApp, so that chats, campaigns and bots can send. Google Sheets and your other programs can follow.</p>{add}</Empty>
      ) : (
        <div className="scroll">
          <table className="connections">
            <thead><tr><th>Name</th><th>State</th><th className="wide-only">Used in</th>{change && <th><span className="sr">Actions</span></th>}</tr></thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Account kind={c.kind} name={c.name}><About {...c} /></Account>
                    {c.details.silent && <div className="silent"><p className="wrap"><strong>Messages from parties do not come in.</strong> {c.details.silent}.</p>{change && c.details.appSecret && <Button disabled={testing !== null} onClick={() => ask(c, "receive")}>Switch on receiving</Button>}</div>}
                  </td>
                  <td>
                    <p className="connection-state"><Thread on={c.state !== "failed"} colour={c.state === "working" ? COLOURS[c.kind] : "var(--thread-off)"} /><strong className={c.state === "working" ? "good" : c.state === "failed" ? "bad" : ""}>{testing === c.id ? "Testing" : STATES[c.state]}</strong></p>
                    {c.error && <p className="bad small wrap">{c.error}</p>}
                    {!c.error && c.testedAt && <p className="muted small">Tested {when(c.testedAt)}</p>}
                    {!c.error && c.details.ends && <p className="muted small">Its token ends {when(c.details.ends)}</p>}
                  </td>
                  <td className="wide-only"><Uses {...c} /></td>
                  {change && <td className="actions"><div className="row tight">
                    {(c.kind !== "key" || c.details.testUrl) && <Button disabled={testing !== null} aria-label={`Test ${c.name}`} onClick={() => ask(c, "test")}>Test</Button>}
                    <IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={16} /></IconButton>
                    <IconButton label={`Delete ${c.name}`} onClick={() => setRemoving(c)}><Trash2 size={16} /></IconButton>
                  </div></td>}
                </tr>
              ))}
              {data.fromServer.map((kind) => (
                <tr key={kind}>
                  <td><Account kind={kind} name={CONNECTIONS[kind].name}>From the server's settings</Account></td>
                  <td colSpan={3} className="muted">In use. A connection that you add here takes its place.</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <p className="muted small">If you plan campaigns in n8n, <Link to="/n8n">connect it here</Link>.</p>}
      {editing && <ConnectionDialog connection={editing === "new" ? null : editing} taken={data!.items.map((c) => c.kind)} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setDone(null); void reload(); }} />}
      {removing && (
        <Confirm title={`Delete "${removing.name}"?`} action="Delete connection" keep="Keep it" danger onClose={() => setRemoving(null)} onYes={() => void run(async () => { setData(await api<ConnectionList>("DELETE", `/connections/${removing.id}`)); setDone(null); })}>
          {removing.kind === "whatsapp" ? "Messages stop going out and coming in, and running campaigns pause." : "The key is deleted from the server."} This cannot be undone.
        </Confirm>
      )}
    </div>
  );
}

function Account({ kind, name, children }: { kind: ConnectionKind; name: string; children: ReactNode }) {
  const Icon = KIND_ICONS[kind];
  return <div className="account"><span className="kind-icon"><Icon size={20} aria-hidden /></span><div><strong>{name}</strong><p className="muted small wrap">{children}</p></div></div>;
}

/** What tells one account from another. */
function About({ kind, details }: ConnectionRow) {
  if (kind === "key") return details.site;
  if (kind === "google") return <>Share sheets with {details.email}</>;
  return <>{[details.phone && phoneText(details.phone.replace(/\D/g, "")), details.business].filter(Boolean).join(", ")}</>;
}

const SHOWN = 3;
function Uses({ kind, usedBy }: ConnectionRow) {
  if (kind === "whatsapp") return <>Chats, campaigns, templates and bots. <Link to="/whatsapp">See the number</Link></>;
  if (!usedBy.length) return <span className="muted">Nothing yet</span>;
  return <ul className="uses">{usedBy.slice(0, SHOWN).map((u) => <li key={u.id}><Link to={`/${u.kind === "bot" ? "bots" : "automations"}/${u.id}`}>{u.name}</Link>{!u.active && <span className="muted"> (off)</span>}</li>)}{usedBy.length > SHOWN && <li className="muted">and {usedBy.length - SHOWN} more</li>}</ul>;
}

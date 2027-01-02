import { useCallback } from "react";
import { RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import type { Settings, WebhookCall } from "../shared/api.ts";
import { api } from "../api.ts";
import { silk } from "../cloth.tsx";
import { Service } from "../Service.tsx";
import { Button, CopyText, ErrorNote, Loading, phoneText, useLoad, when } from "../ui.tsx";

/** Meta's words for the number, as people say them. */
const QUALITY: Record<string, string> = { GREEN: "Good", YELLOW: "Falling: some parties block or report the messages", RED: "Bad: Meta may soon limit the number", UNKNOWN: "Not rated yet" };
const STATE: Record<string, string> = { CONNECTED: "Connected", PENDING: "Not finished at Meta", OFFLINE: "Not connected", FLAGGED: "Flagged by Meta", RESTRICTED: "Restricted by Meta", BANNED: "Banned by Meta", DISCONNECTED: "Not connected" };
const LIMIT: Record<string, string> = { "1K": "1,000", "2K": "2,000", "10K": "10,000", "100K": "1,00,000", UNLIMITED: "No limit" };

export function WhatsAppPage() {
  const { data, error, reload } = useLoad(useCallback(() => api<Settings>("GET", "/settings"), []));
  if (error && !data) return <div className="page"><ErrorNote retry={reload}>{error}</ErrorNote></div>;
  if (!data) return <Loading />;
  const { meta, combot } = data;
  const n = meta.number;
  const ready = meta.sends && meta.receives;
  return (
    <div className="page">
      <header className="page-head"><h1>WhatsApp number</h1>{meta.sends && <Button onClick={reload}><RefreshCw size={16} aria-hidden /> Check again</Button>}</header>
      {meta.numberError && <ErrorNote retry={reload}>WhatsApp said: {meta.numberError}</ErrorNote>}
      {n ? (
        <dl className="tiles">
          {([["Number", phoneText(n.phone.replace(/\D/g, ""))], ["Name", n.name], ["State", STATE[n.status] ?? n.status], ["Quality", QUALITY[n.quality] ?? n.quality], ["New parties a day", LIMIT[n.limit ?? ""] ?? n.limit]] as const)
            .filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      ) : !meta.numberError && <div className="note"><span>No number is connected yet. Follow the step below; its state and quality then show up here.</span></div>}
      <Service name="Connection to Meta" about="Receives what parties write and sends your replies." on={ready} colour={silk(1)}>
        <p>
          {ready ? "Messages come in and go out. There is nothing left to do."
            : meta.connected ? <>Messages from parties do not come in{meta.silent && <>: {meta.silent}</>}. Open <Link to="/connections">Connections</Link>.</>
            : <>Add your WhatsApp account under <Link to="/connections">Connections</Link>. The app then sets up the rest at Meta by itself.</>}
        </p>
        <details className="by-hand" open={meta.connected && !ready || undefined}>
          <summary>Set up receiving by hand</summary>
          <ol className="steps">
            {!meta.verifyToken && <li>Set <code>META_VERIFY_TOKEN</code> in the server's settings to any text, then restart it.</li>}
            <li>In the Meta app, open WhatsApp, then Configuration. Use this as the callback URL:<CopyText text={meta.webhookUrl} label="Meta callback URL" /></li>
            {meta.verifyToken && <li>Use this as the verify token:<CopyText text={meta.verifyToken} label="Meta verify token" /></li>}
            <li>Subscribe to "messages".</li>
          </ol>
        </details>
      </Service>
      <Service name="Messages from com.bot" about="Passes on what reaches the number while com.bot still runs it." on={!!combot.webhookUrl} colour={silk(3)}>
        {combot.webhookUrl ? (
          <><p>In com.bot, open Channels, then Webhooks. Add this address and keep it private:</p><CopyText text={combot.webhookUrl} label="com.bot webhook address" /></>
        ) : <p>Set <code>COMBOT_WEBHOOK_SECRET</code> on the server to get an address for com.bot.</p>}
      </Service>
      <Calls />
    </div>
  );
}

const CALL_STATUS: Record<WebhookCall["status"], string> = { new: "Waiting", done: "Done", notUnderstood: "Not understood", failed: "Failed" };

function Calls() {
  const { data, error, reload } = useLoad(useCallback(() => api<WebhookCall[]>("GET", "/settings/webhooks"), []));
  return (
    <section>
      <header className="page-head"><h2>Latest calls from WhatsApp</h2><Button onClick={reload}>Refresh</Button></header>
      {error && <ErrorNote>{error}</ErrorNote>}
      {data?.length === 0 && <p className="muted">Nothing has come in yet.</p>}
      {data && data.length > 0 && (
        <ul className="calls">
          {data.map((c) => (
            <li key={c.id}>
              <details>
                <summary><time dateTime={c.at}>{when(c.at)}</time> {c.source === "meta" ? "Meta" : "com.bot"} <span className={c.status === "failed" || c.status === "notUnderstood" ? "bad" : "muted"}>{CALL_STATUS[c.status]}</span></summary>
                {c.error && <p className="bad">{c.error}</p>}
                <pre>{JSON.stringify(c.raw, null, 2)}</pre>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

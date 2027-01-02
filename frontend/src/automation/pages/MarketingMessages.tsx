import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, Pencil, Send, X } from "lucide-react";
import { GROUPS, groupName, NO_NAME, type GroupKey, type MarketingHome, type MarketingMessage } from "../shared/marketing.ts";
import { slotsOf } from "../shared/template.ts";
import { api } from "../api.ts";
import { useMay } from "../session.ts";
import { TemplatePreview } from "../TemplatePreview.tsx";
import { Button, Choice, Dialog, ErrorNote, Field, IconButton, plural, useAction, useLoad } from "../ui.tsx";
import { loadTemplates, TemplateBadge } from "./Templates.tsx";

/** What each group gets, in order. A change is saved at once. */
export function MarketingMessages({ data, change, onData }: { data: MarketingHome; change: boolean; onData: (d: MarketingHome) => void }) {
  const may = useMay();
  const [key, setKey] = useState<GroupKey>(() => GROUPS.find((g) => data.groups[g].parties > 0 && data.groups[g].order.length > 0) ?? "A");
  const [testing, setTesting] = useState<MarketingMessage | null>(null);
  const { error, busy, run } = useAction();
  const { data: templates } = useLoad(useCallback(() => loadTemplates(), []));
  const { about, order, parties } = data.groups[key];
  const save = (part: Partial<{ about: string; order: string[] }>) => run(async () => onData(await api<MarketingHome>("PUT", `/marketing/groups/${key}`, { about, order, ...part })));
  const move = (i: number, by: number) => { const next = [...order]; [next[i], next[i + by]] = [next[i + by]!, next[i]!]; void save({ order: next }); };
  const others = templates?.items.filter((t) => !order.includes(t.id) && !t.unsupported && slotsOf(t.content).length <= 1) ?? [];
  return (
    <section>
      <div className="row filters"><Choice label="Group" value={key} options={GROUPS.map((g) => [g, <>{groupName(g)} <small>{data.groups[g].parties.toLocaleString("en-IN")}</small></>])} onChange={setKey} /></div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="card">
        {change ? <Field key={key + about} label={`Who is in ${key === "none" ? "no group" : groupName(key)}`}>{(id) => <input id={id} maxLength={300} defaultValue={about} placeholder={key === "none" ? "Parties whose group is not filled in yet" : "Say which parties belong here"} onBlur={(e) => { if (e.target.value.trim() !== about) void save({ about: e.target.value.trim() }); }} />}</Field> : about && <p>{about}</p>}
        <p className="muted">{plural(parties, "party", "parties")}. {order.length ? "Each gets these messages in this order, one a week at most, until it answers." : "They get nothing, because this group has no messages."}</p>
        <ol className="order">
          {order.map((id, i) => {
            const m = data.messages.find((x) => x.id === id);
            return m && (
              <li key={id}>
                <span className="order-no" aria-hidden>{i + 1}</span>
                <details>
                  <summary><span className="order-text">{m.content.body.replaceAll(/\{\{\s*\w+\s*\}\}/g, NO_NAME)}</span></summary>
                  <TemplatePreview content={m.content} values={Object.fromEntries(slotsOf(m.content).map((s) => [s.key, NO_NAME]))} fileId={m.fileId} />
                </details>
                <div className="order-state"><TemplateBadge status={m.status} /><span className="muted small">{plural(m.parties, "party", "parties")} got it</span>{m.reason && <span className="bad small">{m.reason}</span>}</div>
                {change && (
                  <div className="row tight">
                    <IconButton label="Earlier" disabled={busy || i === 0} onClick={() => move(i, -1)}><ArrowUp size={17} /></IconButton>
                    <IconButton label="Later" disabled={busy || i === order.length - 1} onClick={() => move(i, 1)}><ArrowDown size={17} /></IconButton>
                    {m.status === "Approved" && data.whatsapp.connected && <IconButton label="Send a test to one number" onClick={() => setTesting(m)}><Send size={16} /></IconButton>}
                    {may("templates", "change") && ["Draft", "Rejected", "Paused"].includes(m.status) && <Link className="icon-btn" to={`/templates/${id}`} title="Change the text" aria-label="Change the text"><Pencil size={16} /></Link>}
                    <IconButton label="Take out of this group" disabled={busy} onClick={() => void save({ order: order.filter((x) => x !== id) })}><X size={17} /></IconButton>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {change && (
          <div className="row filters">
            <select aria-label="Add a message" value="" disabled={busy || !others.length} onChange={(e) => void save({ order: [...order, e.target.value] })}><option value="" disabled>{others.length ? "Add a message" : "Every message is in"}</option>{others.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
            {may("templates", "change") && <Link to="/templates/new">Write a new message</Link>}
          </div>
        )}
      </div>
      {testing && <TestMessage message={testing} onClose={() => setTesting(null)} />}
    </section>
  );
}

function TestMessage({ message, onClose }: { message: MarketingMessage; onClose: () => void }) {
  const { error, busy, run } = useAction();
  const [phone, setPhone] = useState("");
  const [done, setDone] = useState(false);
  const values = Object.fromEntries(slotsOf(message.content).map((s) => [s.key, { field: null, text: NO_NAME }]));
  return (
    <Dialog title="Send a test" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void run(async () => { await api("POST", "/campaigns/test", { templateId: message.id, audience: { kind: "all" }, values, fileId: message.fileId, phone }); setDone(true); }); }}>
        {error && <ErrorNote>{error}</ErrorNote>}
        {done && <p className="note note-good" role="status"><span>Sent. Look at that phone.</span></p>}
        <Field label="WhatsApp number" hint="Only this number gets it. It does not count for the series.">{(id) => <input id={id} type="tel" required maxLength={40} value={phone} onChange={(e) => { setPhone(e.target.value); setDone(false); }} data-focus />}</Field>
        <Button look="main" type="submit" busy={busy}>Send test</Button>
      </form>
    </Dialog>
  );
}

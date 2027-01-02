import { useCallback, useRef, useState, type ReactNode } from "react";
import { FileSpreadsheet, Send, Square, UserPlus } from "lucide-react";
import { Link } from "react-router-dom";
import type { ImportResult } from "../shared/api.ts";
import { GROUPS, groupName, readMarketing, VIEWS, type GroupKey, type MarketingFile, type MarketingHome, type MessagesAdded, type PartyRow, type View } from "../shared/marketing.ts";
import { isBare } from "../shared/template.ts";
import { clockText, WEEKDAYS } from "../shared/schedule.ts";
import { api } from "../api.ts";
import { silk } from "../cloth.tsx";
import { ConnectionDialog } from "../ConnectionDialog.tsx";
import { Thread } from "../Service.tsx";
import { useMay } from "../session.ts";
import { readSheets } from "../sheetFile.ts";
import { Button, Choice, Confirm, Dialog, ErrorNote, Field, Loading, plural, Toggle, useAction, useLoad, useRepeat, when } from "../ui.tsx";
import { MarketingMessages } from "./MarketingMessages.tsx";
import { MarketingParties } from "./MarketingParties.tsx";

const count = (n: number) => n.toLocaleString("en-IN");
const loadHome = () => api<MarketingHome>("GET", "/marketing");

/** The whole series on one page: parties, messages, the switch, and who answered. */
export function MarketingPage() {
  const { data, error, reload, setData } = useLoad(loadHome);
  const change = useMay()("campaigns", "change");
  const [tab, setTab] = useState<"parties" | "messages">("parties");
  const [view, setView] = useState<View>("all");
  /** Goes up when the list of parties has to be read again. */
  const [version, setVersion] = useState(0);
  const [file, setFile] = useState<MarketingFile | null>(null);
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { error: failed, busy, run } = useAction();
  useRepeat(reload, data?.running ? 4 : 30);
  const refresh = useCallback(async () => { setVersion((v) => v + 1); await reload(); }, [reload]);

  if (!data) return error ? <div className="page"><ErrorNote retry={reload}>{error}</ErrorNote></div> : <Loading />;
  const open = (chosen: File) => run(async () => setFile(readMarketing(await readSheets(chosen))));
  return (
    <div className="page">
      <header className="page-head">
        <h1>Marketing</h1>
        {change && (
          <div className="row">
            {data.counts.all > 0 && <Button onClick={() => setAdding(true)}><UserPlus size={17} aria-hidden /> Add party</Button>}
            <Button look={data.counts.all ? "plain" : "main"} busy={busy} onClick={() => input.current?.click()}><FileSpreadsheet size={17} aria-hidden /> Add an Excel file</Button>
            <input ref={input} type="file" className="sr" tabIndex={-1} aria-label="Excel file with parties and messages" accept=".xlsx,.csv,.xls" onChange={(e) => { const chosen = e.target.files?.[0]; e.target.value = ""; if (chosen) void open(chosen); }} />
          </div>
        )}
      </header>
      {(failed || error) && <ErrorNote retry={error ? reload : undefined}>{failed ?? error}</ErrorNote>}
      <Sending data={data} change={change} onData={setData} onFile={() => input.current?.click()} reload={reload} onPick={(v) => { setTab("parties"); setView(v); }} onMessages={() => setTab("messages")} />

      {(data.counts.all > 0 || data.messages.length > 0) && (
        <>
          <ul className="views" aria-label="Which parties">
            {(Object.entries(VIEWS) as [View, string][]).map(([v, name]) => (
              <li key={v}><button type="button" aria-pressed={tab === "parties" && view === v} onClick={() => { setTab("parties"); setView(v); }}><span>{name}</span><strong className={v === "problem" && data.counts[v] ? "bad" : ""}>{count(data.counts[v])}</strong></button></li>
            ))}
          </ul>
          <div className="row filters"><Choice label="What to show" value={tab} options={[["parties", "Parties"], ["messages", <>Messages <small>{data.messages.length}</small></>]]} onChange={setTab} /></div>
          {tab === "messages" ? <MarketingMessages data={data} change={change} onData={setData} /> : <MarketingParties key={view} view={view} version={version} data={data} change={change} onChanged={refresh} />}
        </>
      )}
      {file && <AddFile file={file} onClose={() => setFile(null)} onDone={refresh} />}
      {adding && <AddParty onClose={() => setAdding(false)} onDone={() => { setAdding(false); void refresh(); }} />}
    </div>
  );
}

const daysText = (days: number[]) => (days.length === 7 ? "Every day" : [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d)).map((d) => WEEKDAYS[d]).join(", "));

type SendingProps = { data: MarketingHome; change: boolean; onData: (d: MarketingHome) => void; reload: () => Promise<void>; onFile: () => void; onPick: (view: View) => void; onMessages: () => void };

/** The switch, when it sends, and the three things that must be ready. */
function Sending({ data, change, onData, reload, onFile, onPick, onMessages }: SendingProps) {
  const connect = useMay()("connections", "change");
  const { error, busy, run } = useAction();
  const [asking, setAsking] = useState<"times" | "now" | "whatsapp" | null>(null);
  const [told, setTold] = useState<string[]>([]);
  const go = (path: string, body?: object) => run(async () => onData(await api<MarketingHome>("POST", `/marketing/${path}`, body)));
  const { counts, messages, whatsapp, running, last } = data;
  const approved = messages.filter((m) => m.status === "Approved").length, drafts = messages.filter((m) => m.status === "Draft").length, pending = messages.filter((m) => m.status === "Pending").length;
  const refused = messages.filter((m) => m.status === "Rejected").length, bare = messages.filter((m) => m.status === "Draft" && isBare(m)).length;
  const submit = () => run(async () => { setTold((await api<{ problems: string[] }>("POST", "/marketing/submit")).problems); await reload(); });
  return (
    <section className="card series">
      <div className="series-switch">
        {change && <Toggle on={data.active} busy={busy} label={data.active ? "Switch marketing off" : "Switch marketing on"} onChange={(active) => void go("active", { active })} />}
        <div>
          <h2>{running ? `Messages are going out: ${count(running.done)} of up to ${count(data.perDay)}` : data.active ? "Messages go out by themselves" : "Messages are off"}</h2>
          <p className="muted">
            {daysText(data.days)} at {clockText(data.at)}, up to {count(data.perDay)} parties a day.{data.nextAt && <> Next time: {when(data.nextAt)}.</>}
            {last && <> Last time: {when(last.at)}, {count(last.sent)} sent{last.failed > 0 && `, ${count(last.failed)} failed`}.</>}
          </p>
        </div>
        {change && (
          <div className="row">
            <Button onClick={() => setAsking("times")}>Change times</Button>
            {running ? <Button busy={busy} onClick={() => void go("stop")}><Square size={15} aria-hidden /> Stop</Button> : <Button busy={busy} disabled={data.todo.length > 0 || data.due === 0} onClick={() => setAsking("now")}><Send size={16} aria-hidden /> Send now</Button>}
          </div>
        )}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {data.problem && <ErrorNote>{data.problem}.</ErrorNote>}
      {change && !running && counts.all > 0 && messages.length > 0 && (data.todo.length > 0 || data.due === 0) && <p className="muted small">Nothing can be sent yet. {data.todo[0] ?? "No party is due now. Each gets one message a week at most, until it answers."}</p>}
      {told.length > 0 && <ErrorNote>{told.length === 1 ? "One message" : `${told.length} messages`} did not go to Meta. {told.join(" ")}</ErrorNote>}
      <ol className="ready">
        <Step name="Parties" on={counts.allowed > 0} colour={0} state={counts.all ? `${count(counts.allowed)} of ${count(counts.all)} have given permission` : "No parties yet"}>
          {counts.all === 0 ? change && <Button onClick={onFile}>Add an Excel file</Button> : counts.allowed === 0 && <Button onClick={() => onPick("all")}>Set permission</Button>}
        </Step>
        <Step name="WhatsApp" on={whatsapp.connected && !whatsapp.broken && !whatsapp.silent} colour={1} state={!whatsapp.connected ? "Not connected" : whatsapp.broken ? "Connected, but Meta refuses it" : whatsapp.silent ? "Sends, but no answers come in" : "Connected"}>
          {!whatsapp.connected ? (connect ? <Button onClick={() => setAsking("whatsapp")}>Connect WhatsApp</Button> : <span className="muted small">An Admin can connect it.</span>) : whatsapp.broken ? <span className="bad small">{whatsapp.broken}</span> : whatsapp.silent && <Link to="/connections">Fix this</Link>}
        </Step>
        <Step name="Messages" on={approved > 0 && !drafts && !pending} colour={2} state={messages.length ? `Meta has approved ${approved} of ${messages.length}${pending && drafts ? ` and is checking ${pending}` : ""}` : "No messages yet"}>
          {bare > 0 && change && <span className="muted small">{bare === 1 ? "One has" : `${bare} have`} room for a picture or video, but none is added. {bare === 1 ? "It goes" : "They go"} as text only.</span>}
          {refused > 0 && <span className="bad small">Meta refused {refused}. Open Messages below to see why.</span>}
          {messages.length === 0 ? change && counts.all > 0 && <Button onClick={onMessages}>Add messages</Button>
            : drafts > 0 && whatsapp.connected && change ? <Button busy={busy} onClick={() => void submit()}>{busy ? "Sending to Meta" : `Send ${drafts} for approval`}</Button>
            : pending > 0 ? <span className="muted small">{whatsapp.broken ? `${pending} are at Meta. Their answer can be read when WhatsApp works again.` : `Meta is checking ${pending}. It can take up to 24 hours.`}</span> : drafts > 0 && <span className="muted small">Connect WhatsApp, then send them for approval here.</span>}
        </Step>
      </ol>
      {asking === "times" && <Times data={data} onClose={() => setAsking(null)} onData={(d) => { onData(d); setAsking(null); }} />}
      {asking === "now" && (
        <Confirm title={`Send to ${plural(Math.min(data.due, data.perDay), "party", "parties")} now?`} action="Send now" onClose={() => setAsking(null)} onYes={() => void go("send")}>
          Each gets the next message of its group. {data.due > data.perDay && `${count(data.due)} could get one today; the number per day is ${count(data.perDay)}. `}WhatsApp charges for each message that arrives.
        </Confirm>
      )}
      {asking === "whatsapp" && <ConnectionDialog connection={null} only="whatsapp" onClose={() => setAsking(null)} onSaved={() => { setAsking(null); void reload(); }} />}
    </section>
  );
}

function Step({ name, on, colour, state, children }: { name: string; on: boolean; colour: number; state: string; children: ReactNode }) {
  return <li><Thread on={on} colour={silk(colour)} /><strong>{name}</strong><span className={on ? "good" : "muted"}>{state}</span>{children}</li>;
}

function Times({ data, onClose, onData }: { data: MarketingHome; onClose: () => void; onData: (d: MarketingHome) => void }) {
  const { error, busy, run } = useAction();
  const [days, setDays] = useState(data.days);
  const [at, setAt] = useState(data.at);
  const [perDay, setPerDay] = useState(data.perDay);
  const aWeek = perDay * days.length;
  return (
    <Dialog title="When messages go out" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void run(async () => onData(await api<MarketingHome>("PUT", "/marketing/times", { days, at, perDay }))); }}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <fieldset>
          <legend>Days</legend>
          <div className="row">{[1, 2, 3, 4, 5, 6, 0].map((d) => <label key={d} className="check"><input type="checkbox" checked={days.includes(d)} onChange={(e) => setDays(e.target.checked ? [...days, d].sort() : days.filter((x) => x !== d))} /> {WEEKDAYS[d]}</label>)}</div>
        </fieldset>
        <Field label="Time (Indian time)">{(id) => <input id={id} type="time" required value={at} onChange={(e) => setAt(e.target.value)} />}</Field>
        <Field label="Parties a day" hint={`That reaches up to ${count(aWeek)} parties a week. ${count(data.counts.allowed)} have given permission. A party never gets more than one message a week.`}>
          {(id) => <input id={id} type="number" min={1} max={5000} required value={perDay || ""} onChange={(e) => setPerDay(Number(e.target.value))} />}
        </Field>
        <Button look="main" type="submit" busy={busy} disabled={!days.length}>Save times</Button>
      </form>
    </Dialog>
  );
}

const PART = 500;

/** Says what is in the file, adds it in parts, and then says what became of it. */
function AddFile({ file, onClose, onDone }: { file: MarketingFile; onClose: () => void; onDone: () => Promise<void> }) {
  const { parties, ...messages } = file;
  const { error, busy, run } = useAction();
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<{ messages: MessagesAdded | null; parties: ImportResult } | null>(null);
  const start = () => run(async () => {
    const made = messages.messages.length ? await api<MessagesAdded>("POST", "/marketing/import/messages", messages) : null;
    const total: ImportResult = { added: 0, updated: 0, same: 0, skipped: [] };
    for (let from = 0; from < parties.length; from += PART) {
      const r = await api<ImportResult>("POST", "/marketing/import/parties", { rows: parties.slice(from, from + PART), first: from === 0 });
      total.added += r.added; total.updated += r.updated; total.same += r.same; total.skipped.push(...r.skipped);
      setDone(Math.min(parties.length, from + PART));
    }
    setResult({ messages: made, parties: total });
    await onDone();
  });
  const allowed = parties.filter((p) => p.ok).length;
  return (
    <Dialog title={result ? "The file is in" : "Add this file"} onClose={onClose}>
      {error && <ErrorNote>{error}</ErrorNote>}
      {result ? (
        <div className="stack">
          {parties.length > 0 && <p>{plural(result.parties.added, "party", "parties")} added, {count(result.parties.updated)} updated, {count(result.parties.same)} already the same.</p>}
          {result.messages && <p>{plural(result.messages.added, "message")} added, {count(result.messages.updated)} updated, {count(result.messages.kept)} stay as they are.</p>}
          {result.parties.skipped.length > 0 && (
            <details className="by-hand"><summary>{plural(result.parties.skipped.length, "row")} left out</summary><ul className="skipped">{result.parties.skipped.slice(0, 100).map((s) => <li key={s.row}>Row {s.row}: {s.reason}</li>)}</ul></details>
          )}
          <div className="row"><Button look="main" onClick={onClose}>Done</Button></div>
        </div>
      ) : (
        <>
          <p>It has {[parties.length && plural(parties.length, "party", "parties"), messages.messages.length && plural(messages.messages.length, "message")].filter(Boolean).join(" and ")}.{parties.length > 0 && ` Permission is Yes for ${count(allowed)} of them.`} Known numbers are updated and never doubled, and an empty cell changes nothing. Nothing is sent now.</p>
          <div className="row"><Button look="main" busy={busy} onClick={start}>{busy ? (parties.length ? `${count(done)} of ${count(parties.length)}` : "Adding") : "Add them"}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></div>
        </>
      )}
    </Dialog>
  );
}

function AddParty({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { error, busy, run } = useAction();
  const [p, setP] = useState({ name: "", phone: "", greeting: "", ok: false, group: "none" as GroupKey });
  const set = (part: Partial<typeof p>) => setP({ ...p, ...part });
  const save = () => run(async () => {
    const row: PartyRow = { row: 1, phone: p.phone, name: p.name, ok: p.ok, group: p.group, ...(p.greeting.trim() ? { greeting: p.greeting.trim() } : {}) };
    const { skipped } = await api<ImportResult>("POST", "/marketing/import/parties", { rows: [row] });
    if (skipped[0]) throw new Error(`${skipped[0].reason}. Write a 10-digit mobile number, or a foreign number with + in front.`);
    onDone();
  });
  return (
    <Dialog title="Add party" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Field label="Party name">{(id) => <input id={id} required maxLength={200} value={p.name} onChange={(e) => set({ name: e.target.value })} data-focus />}</Field>
        <Field label="WhatsApp number">{(id) => <input id={id} required type="tel" maxLength={40} value={p.phone} onChange={(e) => set({ phone: e.target.value })} />}</Field>
        <Field label="Greeting name (optional)" hint="The messages begin with it. Without one they say Sir/Madam.">{(id) => <input id={id} maxLength={60} value={p.greeting} onChange={(e) => set({ greeting: e.target.value })} />}</Field>
        <Field label="Group">{(id) => <select id={id} value={p.group} onChange={(e) => set({ group: e.target.value as GroupKey })}>{GROUPS.map((g) => <option key={g} value={g}>{groupName(g)}</option>)}</select>}</Field>
        <label className="check"><input type="checkbox" checked={p.ok} onChange={(e) => set({ ok: e.target.checked })} /> This party has agreed to get WhatsApp messages from us</label>
        <Button look="main" type="submit" busy={busy}>Add party</Button>
      </form>
    </Dialog>
  );
}

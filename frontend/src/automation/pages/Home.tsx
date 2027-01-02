import { useCallback, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Bot, Check, LayoutTemplate, Megaphone, MessagesSquare, Upload } from "lucide-react";
import type { AlertRow, Home, Overview } from "../shared/api.ts";
import { api } from "../api.ts";
import { silk, Stripes, UNDYED } from "../cloth.tsx";
import { DayChart } from "../DayChart.tsx";
import { useMay } from "../session.ts";
import { Button, ErrorNote, Initials, Loading, PeriodChoice, plural, useLoad, useRepeat, when, type Period } from "../ui.tsx";

export function HomePage() {
  const { data, error, reload, setData } = useLoad(useCallback(() => api<Home>("GET", "/home"), []));
  useRepeat(reload, 30);

  async function seen(id: string) {
    setData((h) => h && { ...h, alerts: h.alerts.filter((a) => a.id !== id) });
    await api("POST", `/home/alerts/${id}/seen`).catch(() => reload());
  }

  if (error && !data) return <div className="page"><ErrorNote retry={reload}>{error}</ErrorNote></div>;
  if (!data) return <Loading />;
  const { today, taps, alerts, system, waiting, campaigns } = data;
  return (
    <div className="page home">
      <header>
        <h1>{today.received + today.sent === 0 ? "No messages yet today" : `${plural(today.received, "message")} in, ${today.sent.toLocaleString("en-IN")} out today`}</h1>
        {today.failed > 0 && <p className="bad strong">{plural(today.failed, "message")} could not be sent today. Open the chat to see why.</p>}
      </header>

      {system && (
        <div className="stack">
          {system.liveBots === 0 && <div className="note"><span>No chatbot is on, so nobody gets an automatic reply.</span><Link to="/bots">Open chatbots</Link></div>}
          {!system.sendingReady && <div className="note"><span>WhatsApp sending is not connected yet. You can still build bots and try them on the test phone.</span><Link to="/connections">Connect the number</Link></div>}
          {system.broken.map((c, i) => <div key={i} className="note note-error"><span>The connection {c.name} does not work: {c.error.replace(/\.$/, "")}.</span><Link to="/connections">Fix this</Link></div>)}
          {system.silent && <div className="note"><span>Messages from parties do not come in, so no bot can answer. {system.silent}.</span><Link to="/connections">Open connections</Link></div>}
          {system.tokenEnds && <div className="note"><span>The WhatsApp access token ends on {when(system.tokenEnds)}. Nothing can be sent after that.</span><Link to="/connections">Enter a new one</Link></div>}
          {system.stuckRows > 0 && <div className="note note-error"><span>{plural(system.stuckRows, "row")} could not be written to Google Sheets: {system.stuckReason}.</span><Link to="/google">Fix this</Link></div>}
        </div>
      )}

      <QuickLinks />

      <div className="home-main">
        <OverviewPart />
        <Week taps={taps} />
      </div>

      <section>
        <h2>To do</h2>
        <ul className="todo">
          <li><Link to="/chats"><strong>{waiting.chats}</strong> {waiting.chats === 1 ? "party waits" : "parties wait"} for a person</Link></li>
          {waiting.complaints !== null && <li><Link to="/complaints"><strong>{waiting.complaints}</strong> {waiting.complaints === 1 ? "complaint is" : "complaints are"} not closed</Link></li>}
          {campaigns.map((c) => <li key={c.id}><Link to={`/campaigns/${c.id}`}><strong>{c.total ? Math.round((c.done / c.total) * 100) : 0}%</strong> of {c.name} is sent</Link></li>)}
        </ul>
        <h2>For you</h2>
        {alerts.length === 0 ? <p className="muted">Nothing is waiting for you. When a bot hands you a party, it shows up here.</p> : <Alerts list={alerts} onSeen={seen} />}
      </section>
    </div>
  );
}

function OverviewPart() {
  const [days, setDays] = useState<Period>("30");
  const { data, error, reload } = useLoad(useCallback(() => api<Overview>("GET", `/home/overview?days=${days}`), [days]));
  if (error) return <ErrorNote retry={reload}>{error}</ErrorNote>;
  if (!data || (!data.contacts && !data.campaigns)) return null;
  const { contacts, campaigns } = data;
  const added = contacts?.days.reduce((n, d) => n + d.count, 0) ?? 0;
  return (
    <section className="card">
      <header className="page-head"><h2>{contacts ? "Contacts overview" : "Campaigns overview"}</h2><PeriodChoice value={days} onChange={setDays} /></header>
      {contacts && <><p className="sum"><strong>{added.toLocaleString("en-IN")}</strong> <span className="muted">new {added === 1 ? "contact" : "contacts"}, {contacts.total.toLocaleString("en-IN")} in all</span></p><DayChart days={contacts.days} unit={["new contact", "new contacts"]} colour={silk(1)} /></>}
      {campaigns && <dl className="totals">{([["Campaigns", campaigns.count], ["Messages sent", campaigns.sent], ["Delivered", campaigns.delivered], ["Read", campaigns.read]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v.toLocaleString("en-IN")}</dd></div>)}</dl>}
    </section>
  );
}

function QuickLinks() {
  const may = useMay();
  const links = ([
    ["/marketing", "Marketing", Megaphone, may("campaigns")], ["/chats", "Answer chats", MessagesSquare, true], ["/contacts/import", "Import contacts", Upload, may("contacts", "change")],
    ["/templates/new", "New template", LayoutTemplate, may("templates", "change")], ["/bots", "Manage chatbots", Bot, may("bots")],
  ] as const).filter((l) => l[3]);
  return (
    <section className="quick">
      <h2>Quick links</h2>
      <ul>{links.map(([to, name, Icon]) => <li key={to}><Link to={to}><Icon size={20} aria-hidden /> {name}</Link></li>)}</ul>
    </section>
  );
}

/** The week's button taps as one bar: the wider the part, the more taps. */
function Week({ taps }: { taps: Home["taps"] }) {
  const [over, setOver] = useState<string | null>(null);
  const top = taps.slice(0, 5);
  const rest = taps.slice(5).reduce((n, t) => n + t.count, 0);
  const colours = dyeTaps(top);
  const colourOf = (text: string) => colours.get(text) ?? UNDYED;
  const total = taps.reduce((n, t) => n + t.count, 0);
  const at = top.findIndex((t) => t.text === over);
  const hover = (text: string | null) => ({ onPointerEnter: () => setOver(text), onPointerLeave: () => setOver(null) });

  if (!taps.length) return (
    <section>
      <h2>What parties tapped in the last 7 days</h2>
      <p className="muted">No taps yet. Once parties tap your buttons, they show up here.</p>
    </section>
  );
  return (
    <section>
      <h2>What parties tapped in the last 7 days</h2>
      <div className="week">
        <div className="cloth" role="img" aria-label={`Bar with a part for each button. ${taps.map((t) => `${t.text}: ${plural(t.count, "tap")}`).join(", ")}.`}>
          <Stripes parts={[...top.map((t) => ({ colour: colourOf(t.text), width: t.count })), ...(rest ? [{ colour: UNDYED, width: rest }] : [])]} />
        </div>
        <div className="week-over" aria-hidden>
          {top.map((t) => <i key={t.text} style={{ flexGrow: t.count }} {...hover(t.text)} />)}
          {rest > 0 && <i style={{ flexGrow: rest }} />}
        </div>
        {at >= 0 && (
          <p className="tip" style={{ left: `${((top.slice(0, at).reduce((n, t) => n + t.count, 0) + top[at]!.count / 2) / total) * 100}%` }}>
            <strong>{plural(top[at]!.count, "tap")}</strong> {top[at]!.text}
          </p>
        )}
      </div>
      <table className="week-table">
        <thead><tr><th>Button</th><th className="num">Taps</th><th className="num">People</th></tr></thead>
        <tbody>
          {taps.map((t) => (
            <tr key={t.text} className={over === t.text ? "over" : ""} {...hover(t.text)}>
              <td><span className="dyed" style={{ "--colour": colourOf(t.text) } as CSSProperties} />{t.text}</td><td className="num strong">{t.count}</td><td className="num">{t.people}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** A button has the colour that it has in its bot. If that one is taken, or no bot has the button, it gets a free one. */
function dyeTaps(taps: Home["taps"]): Map<string, string> {
  const free = new Set([0, 1, 2, 3, 4]);
  const colours = new Map<string, string>();
  const give = (text: string, thread: number) => { free.delete(thread); colours.set(text, silk(thread)); };
  // By name and not by rank, so that a button keeps its colour while its place changes.
  const names = [...taps].sort((a, b) => a.text.localeCompare(b.text));
  for (const t of names) if (t.row !== null && free.has(t.row % 5)) give(t.text, t.row % 5);
  for (const t of names) if (!colours.has(t.text)) give(t.text, [...free][0]!);
  return colours;
}

function Alerts({ list, onSeen }: { list: AlertRow[]; onSeen: (id: string) => void }) {
  return (
    <ul className="alerts">
      {list.map((a) => (
        <li key={a.id}>
          <Initials name={a.contactName} />
          <div>
            <p className="alert-who">{a.contactId ? <Link className="strong" to={`/chats/${a.contactId}`}>{a.contactName}</Link> : <strong>{a.contactName}</strong>} <time dateTime={a.at}>{when(a.at)}</time></p>
            <p className="alert-text">{a.text}</p>
          </div>
          <Button onClick={() => onSeen(a.id)}><Check size={16} aria-hidden /> Done</Button>
        </li>
      ))}
    </ul>
  );
}

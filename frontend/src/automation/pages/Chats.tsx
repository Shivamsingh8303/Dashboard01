import { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { ArrowLeft, Check, CheckCheck, CircleAlert, FileText, MousePointerClick, UserCog as UserPen } from "lucide-react";
import type { Chat, ChatMessage, ContactPage } from "../shared/api.ts";
import { api, fileUrl } from "../api.ts";
import { useMay, useMe } from "../session.ts";
import { Button, Choice, Empty, ErrorNote, IconButton, Initials, Loading, Pager, PersonSelect, phoneText, SearchBox, useAction, useLoad, useRepeat, useTeam, when } from "../ui.tsx";
import { ComplaintDialog } from "./ComplaintDialog.tsx";
import { Composer } from "./Composer.tsx";
import { ContactDialog } from "./ContactDialog.tsx";
import { loadSetup } from "./Contacts.tsx";

type Show = "all" | "unread" | "waiting" | "mine";
const NONE: Record<Show, string> = {
  all: "No messages yet. A chat appears here when a party writes or taps a button.", unread: "Everything is read.", waiting: "Nobody is waiting for a person.", mine: "No chat is given to you yet.",
};

export function ChatsPage() {
  const { id } = useParams();
  const all = useMay()("everyone");
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [page, setPage] = useState(0);
  const { data, error, reload } = useLoad(useCallback(() => api<ContactPage>("GET", `/chats?${new URLSearchParams({ q, page: String(page), show })}`), [q, show, page]));
  useRepeat(reload, 10);

  return (
    <div className={`chats ${id ? "chats-open" : ""}`}>
      <div className="chat-list">
        <h1>Live chat</h1>
        <SearchBox label="Search name or number" onChange={(t) => { setQ(t); setPage(0); }} />
        <Choice<Show> label="Which chats" value={show} options={[["all", "All"], ["unread", "Unread"], ["waiting", "Waiting"], ...(all ? [["mine", "Mine"] as [Show, string]] : [])]} onChange={(s) => { setShow(s); setPage(0); }} />
        {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
        {!data ? !error && <Loading /> : data.items.length === 0 ? <p className="muted pad">{q ? "No chat matches." : NONE[show]}</p> : (
          <ul>
            {data.items.map((c) => (
              <li key={c.id}>
                <NavLink to={`/chats/${c.id}`} className={({ isActive }) => `${isActive ? "active" : ""} ${c.unread ? "unread" : ""}`}>
                  <Initials name={c.name} />
                  <span className="chat-top"><strong>{c.name || phoneText(c.phone)}</strong>{c.lastMessageAt && <time dateTime={c.lastMessageAt}>{when(c.lastMessageAt)}</time>}</span>
                  <span className="chat-last"><span>{c.lastMessage}</span>{c.unread > 0 && <b aria-label={`${c.unread} unread`}>{c.unread}</b>}</span>
                  {c.handedOver && <span className="badge">Waiting for a person</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        )}
        {data && <Pager page={page} more={data.more} onPage={setPage} back="Newer" next="Older" />}
      </div>
      {id ? <ChatView key={id} id={id} onChange={reload} /> : <div className="chat-view chat-none">{!!data?.items.length && <Empty title="Choose a chat to read it" />}</div>}
    </div>
  );
}

function ChatView({ id, onChange }: { id: string; onChange: () => void }) {
  const me = useMe();
  const may = useMay();
  const team = useTeam();
  const { data, error, reload, setData } = useLoad(useCallback(() => api<Chat>("GET", `/chats/${id}`), [id]));
  const { data: setup } = useLoad(useCallback(async () => (may("contacts") ? loadSetup() : null), [may]));
  const { error: failed, busy, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [complaining, setComplaining] = useState(false);
  const bubbles = useRef<HTMLDivElement>(null);
  const newest = data?.messages.at(-1)?.id;
  const unread = data?.contact.unread ?? 0;
  useRepeat(reload, 5);
  // The box is laid out from its end, so 0 is the newest message.
  useEffect(() => { bubbles.current?.scrollTo(0, 0); }, [newest]);
  // Whoever has the chat open has read it.
  useEffect(() => { if (unread) void api("POST", `/chats/${id}/read`).then(onChange, () => {}); }, [id, unread, newest, onChange]);

  if (error && !data) return <div className="chat-view"><ErrorNote retry={reload}>{error}</ErrorNote></div>;
  if (!data) return <div className="chat-view"><Loading /></div>;
  const { contact, messages, openUntil, complaints } = data;
  const act = (what: string, body?: object) => run(async () => { await api("POST", `/chats/${id}/${what}`, body); await reload(); onChange(); });

  return (
    <div className="chat-view">
      <header>
        <Link to="/chats" className="icon-btn back" aria-label="Back to all chats"><ArrowLeft size={18} /></Link>
        <Initials name={contact.name} />
        <div><h2>{contact.name || phoneText(contact.phone)}</h2><p className="muted small">{[contact.name && phoneText(contact.phone), contact.city, contact.engagement, contact.optedOut && "No offers"].filter(Boolean).join(", ")}</p></div>
        <div className="chat-tools">
          {setup && <IconButton label="Contact details" onClick={() => setEditing(true)}><UserPen size={19} /></IconButton>}
          {may("complaints", "change") && <Button onClick={() => setComplaining(true)}>New complaint</Button>}
          {may("everyone") ? <PersonSelect label="Whose chat" value={contact.assignedTo} team={team} none="Not given to anyone" onChange={(userId) => void act("assign", { userId })} />
            : contact.assignedTo === me.id && <span className="badge badge-on">Yours</span>}
          {contact.handedOver && <Button look="main" busy={busy} onClick={() => act("done")}><Check size={16} aria-hidden /> Done</Button>}
        </div>
      </header>
      {contact.handedOver && <p className="chat-strip">Your team is on this chat, so most bots stay quiet for a day. Press Done to let them answer again.</p>}
      {complaints.length > 0 && <p className="chat-strip">Complaints: {complaints.map((c) => { const text = `${c.no} (${c.status})`; return may("complaints") ? <Link key={c.id} to={`/complaints/${c.id}`}>{text}</Link> : <span key={c.id}>{text}</span>; })}</p>}
      {failed && <ErrorNote>{failed}</ErrorNote>}
      <div className="bubbles" ref={bubbles}><div>{messages.map((m) => <Bubble key={m.id} m={m} />)}</div></div>
      <Composer contact={contact} openUntil={openUntil} onSent={(chat) => { setData(() => chat); onChange(); }} />
      {editing && setup && <ContactDialog contact={contact} setup={setup} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void reload(); onChange(); }} />}
      {complaining && <ComplaintDialog contact={contact} onClose={() => setComplaining(false)} onSaved={() => { setComplaining(false); void reload(); }} />}
    </div>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
  return (
    <div className={`bubble bubble-${m.direction}`}>
      {m.kind === "button" && <span className="tapped"><MousePointerClick size={14} aria-hidden /> Tapped</span>}
      {m.file && <Attached file={m.file} />}
      {(m.text || !m.file) && <p>{m.text || <em>A file that WhatsApp did not pass on</em>}</p>}
      {m.options.length > 0 && <div className="tags">{m.options.map((o) => <span key={o}>{o}</span>)}</div>}
      <footer>
        {m.by && <span>{m.by}</span>}
        <time dateTime={m.at}>{when(m.at)}</time>
        {m.direction === "out" && <Ticks status={m.status} />}
      </footer>
      {m.status === "failed" && <p className="bad small">Not sent: {m.error}</p>}
    </div>
  );
}

function Attached({ file: { url: at, mime, name } }: { file: NonNullable<ChatMessage["file"]> }) {
  const url = fileUrl(at);
  const [gone, setGone] = useState(false);
  if (gone) return <p className="muted">This file can no longer be opened.</p>;
  if (mime.startsWith("image/")) return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Photo" loading="lazy" onError={() => setGone(true)} /></a>;
  if (mime.startsWith("video/")) return <video src={url} controls preload="metadata" onError={() => setGone(true)} />;
  if (mime.startsWith("audio/")) return <audio src={url} controls preload="none" />;
  return <a className="attached" href={url} target="_blank" rel="noreferrer"><FileText size={20} aria-hidden /> {name || "File"}</a>;
}

function Ticks({ status }: { status: string }) {
  if (status === "failed") return <CircleAlert size={15} className="bad" aria-label="Not sent" />;
  if (status === "sending") return <span>Sending</span>;
  if (status === "sent") return <Check size={15} aria-label="Sent" />;
  return <CheckCheck size={15} className={status === "read" ? "read" : ""} aria-label={status === "read" ? "Read" : "Delivered"} />;
}

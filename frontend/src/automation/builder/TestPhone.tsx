import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, RotateCcw, SendHorizontal, X } from "lucide-react";
import type { Flow } from "../shared/flow.ts";
import { api } from "../api.ts";
import { IconButton, messageOf } from "../ui.tsx";

type State = { boxId: string; tries: number; vars: Record<string, string>; waitMinutes: number | null };
type Option = { id: string; label: string };
type Line = { from: "me" | "bot" | "note"; text: string; options?: Option[] };
type Input = { kind: "text" | "button" | "media"; text: string; replyId?: string; link?: string } | { kind: "noInput" };
type Result = { state: State | null; contact: Record<string, string>; events: { kind: "bot" | "note"; text: string; options?: Option[] }[] };

const PARTY = { name: "Test party", phone: "919800000000", city: "Surat" };

/** Plays the part of a party. It runs the drawing as it is on screen; nothing is sent or saved. */
export function TestPhone({ flow, onMark, onClose }: { flow: Flow; onMark: (boxIds: string[]) => void; onClose: () => void }) {
  const [chat, setChat] = useState<Line[]>([]);
  const [state, setState] = useState<State | null>(null);
  const [contact, setContact] = useState<Record<string, string>>(PARTY);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [chat]);
  useEffect(() => { onMark(state ? [state.boxId] : []); }, [state, onMark]);
  useEffect(() => () => onMark([]), [onMark]);

  async function step(input: Input) {
    if (busy) return;
    setBusy(true);
    const mine: Line = input.kind === "noInput" ? { from: "note", text: "The party does not reply." } : { from: "me", text: input.kind === "media" ? "(a photo)" : input.text };
    setChat((c) => [...c, mine]);
    try {
      const r = await api<Result>("POST", "/bots/test", { flow, state, contact, input, firstOfDay: chat.length === 0 });
      setState(r.state);
      setContact(r.contact);
      setChat((c) => [...c, ...r.events.map((e): Line => ({ from: e.kind, text: e.text, options: e.options }))]);
    } catch (e) {
      setChat((c) => [...c, { from: "note", text: messageOf(e) }]);
    }
    setBusy(false);
  }
  function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    void step({ kind: "text", text: text.trim() });
    setText("");
  }
  function restart() { setChat([]); setState(null); setContact(PARTY); }

  const asked = state && flow.boxes.find((b) => b.id === state.boxId);
  const wantsPhoto = asked?.type === "question" && asked.data.answer === "photo";
  const start = flow.boxes.find((b) => b.type === "start");
  const words = start && start.data.match !== "firstOfDay" ? start.data.rows.flatMap((r) => r.words.slice(0, 1)) : [];
  return (
    <section className="phone" aria-label="Test phone">
      <header>
        <div><h2>Test phone</h2><p>Nothing is really sent.</p></div>
        <IconButton label="Start over" onClick={restart}><RotateCcw size={17} /></IconButton>
        <IconButton label="Close test phone" onClick={onClose}><X size={18} /></IconButton>
      </header>
      <div className="phone-chat" role="log">
        {chat.length === 0 && <p className="phone-hint">{words.length ? "Tap a button as a party would, or write a message." : "Write a message as a party would."}</p>}
        {chat.map((l, i) => l.from === "note" ? <p key={i} className="phone-note">{l.text}</p> : (
          <div key={i} className={`bubble bubble-${l.from === "me" ? "out" : "in"}`}>
            <p>{l.text}</p>
            {l.options?.map((o) => <button key={o.id} type="button" className="reply" disabled={busy} onClick={() => step({ kind: "button", text: o.label, replyId: o.id })}>{o.label || "(empty)"}</button>)}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="phone-taps">
        {!state && words.map((w) => <button key={w} type="button" disabled={busy} onClick={() => step({ kind: "button", text: w, replyId: w })}>{w}</button>)}
        {wantsPhoto && <button type="button" disabled={busy} onClick={() => step({ kind: "media", text: "", link: "(the photo)" })}><Camera size={16} aria-hidden /> Send a photo</button>}
        {state?.waitMinutes && <button type="button" disabled={busy} onClick={() => step({ kind: "noInput" })}>Party does not reply for {state.waitMinutes} minutes</button>}
      </div>
      <form onSubmit={send}>
        <input aria-label="Write as the party" placeholder="Write as the party" value={text} onChange={(e) => setText(e.target.value)} />
        <IconButton type="submit" label="Send" disabled={busy}><SendHorizontal size={18} /></IconButton>
      </form>
    </section>
  );
}

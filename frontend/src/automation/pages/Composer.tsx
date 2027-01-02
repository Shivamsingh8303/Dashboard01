import { useCallback, useRef, useState, type FormEvent } from "react";
import { LayoutTemplate, MessageSquareQuote, Paperclip, SendHorizontal, X } from "lucide-react";
import type { Chat, ContactRow, File as Uploaded, SavedReply, TemplateRow } from "../shared/api.ts";
import { LIMITS } from "../shared/flow.ts";
import { MEDIA_HEADERS, slotsOf } from "../shared/template.ts";
import { api, uploadFile } from "../api.ts";
import { FilePick } from "../FilePick.tsx";
import { TemplatePreview } from "../TemplatePreview.tsx";
import { Button, Dialog, ErrorNote, Field, IconButton, Loading, useAction, useLoad, when } from "../ui.tsx";
import { loadTemplates } from "./Templates.tsx";

/** Writes to one party. Free text only while WhatsApp's 24 hours run, and a template at any time. */
export function Composer({ contact, openUntil, onSent }: { contact: ContactRow; openUntil: string | null; onSent: (chat: Chat) => void }) {
  const [text, setText] = useState("");
  const [file, setFile] = useState<Uploaded | null>(null);
  const [choosing, setChoosing] = useState<"reply" | "template" | null>(null);
  const { error, busy, run } = useAction();
  const picker = useRef<HTMLInputElement>(null);
  const reply = (body: object) => run(async () => { onSent(await api<Chat>("POST", `/chats/${contact.id}/reply`, body)); setText(""); setFile(null); setChoosing(null); });
  function send(e?: FormEvent) {
    e?.preventDefault();
    if (busy || (!text.trim() && !file)) return;
    void reply(file ? { fileId: file.id, caption: text } : { text });
  }
  const templates = <IconButton label="Send a template" onClick={() => setChoosing("template")}><LayoutTemplate size={20} /></IconButton>;
  return (
    <div className="composer">
      {error && !choosing && <ErrorNote>{error}</ErrorNote>}
      {openUntil ? (
        <form onSubmit={send}>
          {file && <p className="row tight"><Paperclip size={16} aria-hidden /> {file.name} <IconButton label="Remove the file" onClick={() => setFile(null)}><X size={16} /></IconButton></p>}
          <textarea aria-label="Reply" rows={2} maxLength={file ? LIMITS.textWithOptions : LIMITS.text} placeholder={file ? "Text with the file (optional)" : "Write a reply"} value={text} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
          <div className="composer-tools">
            <IconButton label="Attach a file" disabled={busy} onClick={() => picker.current?.click()}><Paperclip size={20} /></IconButton>
            <input ref={picker} type="file" className="sr" aria-label="File to send" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => setFile(await uploadFile(f))); }} />
            <IconButton label="Saved replies" onClick={() => setChoosing("reply")}><MessageSquareQuote size={20} /></IconButton>
            {templates}
            <span className="muted small">Free text until {when(openUntil)}</span>
            <Button type="submit" look="main" busy={busy} disabled={!text.trim() && !file}><SendHorizontal size={17} aria-hidden /> Send</Button>
          </div>
        </form>
      ) : (
        <div className="closed"><p>{contact.lastMessageAt ? "The party last wrote more than 24 hours ago, so WhatsApp allows only a template now." : "This party has not written yet, so WhatsApp allows only a template."}</p><Button look="main" onClick={() => setChoosing("template")}><LayoutTemplate size={17} aria-hidden /> Send a template</Button></div>
      )}
      {choosing === "reply" && <Replies onClose={() => setChoosing(null)} onPick={(t) => { setText((now) => (now.trim() ? `${now}\n${t}` : t)); setChoosing(null); }} />}
      {choosing === "template" && <SendTemplate contact={contact} busy={busy} error={error} onSend={reply} onClose={() => setChoosing(null)} />}
    </div>
  );
}

function Replies({ onPick, onClose }: { onPick: (text: string) => void; onClose: () => void }) {
  const { data, error } = useLoad(useCallback(() => api<SavedReply[]>("GET", "/replies"), []));
  return (
    <Dialog title="Saved replies" onClose={onClose}>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!data ? !error && <Loading /> : data.length === 0 ? <p>None yet. They are kept under Templates, in Saved replies.</p> : (
        <ul className="picks picks-list">{data.map((r) => <li key={r.id}><button type="button" onClick={() => onPick(r.text)}><strong>{r.name}</strong><span className="pick-text">{r.text}</span></button></li>)}</ul>
      )}
    </Dialog>
  );
}

function SendTemplate({ contact, busy, error, onSend, onClose }: { contact: ContactRow; busy: boolean; error: string | null; onSend: (body: object) => void; onClose: () => void }) {
  const { data, error: noList } = useLoad(loadTemplates);
  const [template, setTemplate] = useState<TemplateRow | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [fileId, setFileId] = useState<string | null>(null);
  const usable = data?.items.filter((t) => t.status === "Approved" && !t.unsupported && !(contact.optedOut && t.category !== "UTILITY")) ?? [];
  const slots = template ? slotsOf(template.content) : [];
  const media = !!template && MEDIA_HEADERS.includes(template.content.header.kind);
  function choose(t: TemplateRow) {
    const first = slotsOf(t.content).find((s) => s.where === "body");
    setTemplate(t); setFileId(t.fileId); setValues(first && contact.name ? { [first.key]: contact.name } : {});
  }
  return (
    <Dialog title={template?.name ?? "Send a template"} wide={!!template} onClose={onClose}>
      {(error || noList) && <ErrorNote>{error ?? noList}</ErrorNote>}
      {!data ? !noList && <Loading /> : !template ? (usable.length === 0 ? <p>{contact.optedOut ? "This party asked for no offers, and there is no approved utility template." : "No approved template yet."}</p> : (
        <ul className="picks picks-list">{usable.map((t) => <li key={t.id}><button type="button" onClick={() => choose(t)}><strong>{t.name}</strong><span className="pick-text">{t.content.body}</span></button></li>)}</ul>
      )) : (
        <form className="with-preview" onSubmit={(e) => { e.preventDefault(); onSend({ templateId: template.id, headerFileId: media ? fileId : null, values: Object.fromEntries(slots.map((s) => [s.key, { field: null, text: values[s.key] ?? "" }])) }); }}>
          <div className="form">
            {media && <Field label="Picture or file">{(id) => <FilePick id={id} kind={template.content.header.kind} fileId={fileId} onChange={setFileId} />}</Field>}
            {slots.map((s) => <Field key={s.key} label={`For {{${s.name}}}${s.where === "body" ? "" : s.where === "header" ? " in the heading" : " in the link"}`}>{(id) => <input id={id} required maxLength={500} value={values[s.key] ?? ""} onChange={(e) => setValues({ ...values, [s.key]: e.target.value })} />}</Field>)}
            <div className="row"><Button look="main" type="submit" busy={busy} disabled={media && !fileId}>Send to {contact.name || "this party"}</Button><Button onClick={() => setTemplate(null)}>Choose another</Button></div>
          </div>
          <TemplatePreview content={template.content} values={values} fileId={fileId} />
        </form>
      )}
    </Dialog>
  );
}

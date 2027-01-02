import { useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Plus, X } from "lucide-react";
import type { TemplateRow } from "../shared/api.ts";
import { emptyTemplate, LANGUAGES, MEDIA_HEADERS, slotsOf, TEMPLATE_LIMITS, templateProblems, type Category, type HeaderKind, type TemplateButton, type TemplateContent } from "../shared/template.ts";
import { api } from "../api.ts";
import { FilePick } from "../FilePick.tsx";
import { TemplatePreview } from "../TemplatePreview.tsx";
import { Button, ErrorNote, Field, IconButton, Loading, useAction, useLoad } from "../ui.tsx";
import { canEdit, loadTemplates, TemplateBadge } from "./Templates.tsx";

export function TemplateEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { data, error, reload } = useLoad(loadTemplates);
  if (!data) return error ? <div className="page"><ErrorNote retry={reload}>{error}</ErrorNote></div> : <Loading />;
  const from = params.get("from");
  const known = data.items.find((t) => t.id === (id ?? from)) ?? null;
  if (id && !known) return <div className="page"><ErrorNote>This template no longer exists.</ErrorNote></div>;
  return <Editor key={id ?? `from-${from}`} known={id ? known : null} start={known} connected={data.connected} />;
}

const HEADERS: Record<HeaderKind, string> = { none: "No heading", text: "Text", image: "Picture", video: "Video", document: "PDF" };
const BUTTONS: Record<TemplateButton["kind"], string> = { reply: "Quick reply", url: "Opens a link", phone: "Calls a number" };
const nameFrom = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_/, "");

function Editor({ known, start, connected }: { known: TemplateRow | null; start: TemplateRow | null; connected: boolean }) {
  const go = useNavigate();
  const { error, busy, run } = useAction();
  const [name, setName] = useState(known?.name ?? (start ? `${start.name}_copy` : ""));
  const [language, setLanguage] = useState(start?.language ?? "en");
  const [category, setCategory] = useState<Category>(start?.category === "UTILITY" ? "UTILITY" : "MARKETING");
  const [content, setContent] = useState<TemplateContent>(start?.content ?? emptyTemplate());
  const [fileId, setFileId] = useState(start?.fileId ?? null);
  const [tried, setTried] = useState(false);
  const body = useRef<HTMLTextAreaElement>(null);

  const set = (change: Partial<TemplateContent>) => setContent({ ...content, ...change });
  const button = (at: number, change: Partial<TemplateButton>) => set({ buttons: content.buttons.map((b, i) => (i === at ? { ...b, ...change } : b)) });
  const slots = slotsOf(content);
  const media = MEDIA_HEADERS.includes(content.header.kind);
  const problems = [...templateProblems(name, content), ...(media && !fileId ? ["Add a sample picture or file for the heading."] : [])];
  const atMeta = !!known && known.status !== "Draft";
  const locked = !!known && !canEdit(known);

  function addBlank() {
    const el = body.current!;
    const next = `{{${Math.max(0, ...slots.filter((s) => s.where === "body").map((s) => Number(s.name) || 0)) + 1}}}`;
    const at = el.selectionStart ?? content.body.length;
    set({ body: content.body.slice(0, at) + next + content.body.slice(el.selectionEnd ?? at) });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at + next.length, at + next.length); });
  }
  const save = () => {
    const change = { name, language, category, content, fileId: media ? fileId : null };
    return known ? api<TemplateRow>("PUT", `/templates/${known.id}`, change) : api<TemplateRow>("POST", "/templates", change);
  };
  const saveDraft = () => run(async () => { await save(); go("/templates"); });
  const submit = () => {
    setTried(true);
    if (problems.length) return;
    void run(async () => {
      const saved = await save();
      // From here on it is an existing template, also when Meta refuses it.
      try { await api("POST", `/templates/${saved.id}/submit`); } catch (e) { if (!known) go(`/templates/${saved.id}`, { replace: true }); throw e; }
      go("/templates");
    });
  };

  if (locked) return (
    <div className="page">
      <header className="page-head"><h1>{known.name}</h1><Link to="/templates">Back to templates</Link></header>
      <div className="editor">
        <section className="card">
          <p><TemplateBadge status={known.status} /></p>
          <p>{known.status === "Pending" ? "Meta is checking this template, often within minutes. It cannot be changed until then." : "Meta has this template, so it cannot be changed here. Copy it, change the copy, and send that to Meta."}</p>
          <div className="row"><Button look="main" onClick={() => go(`/templates/new?from=${known.id}`)}>Make a copy</Button></div>
        </section>
        <aside className="editor-side"><TemplatePreview content={content} values={content.samples} fileId={fileId} /></aside>
      </div>
    </div>
  );
  return (
    <div className="page">
      <header className="page-head"><h1>{known ? known.name : "New template"}</h1><Link to="/templates">Back to templates</Link></header>
      {known?.reason && <ErrorNote>Meta said: {known.reason}</ErrorNote>}
      <div className="editor">
        <section className="card form">
          <div className="pairs">
            <Field label="Name" hint="Small letters, numbers and _. Only your team and Meta see it.">{(id) => <input id={id} value={name} disabled={atMeta} maxLength={100} placeholder="diwali_collection" onChange={(e) => setName(nameFrom(e.target.value))} />}</Field>
            <Field label="Language">{(id) => <select id={id} value={language} disabled={atMeta} onChange={(e) => setLanguage(e.target.value)}>{!LANGUAGES[language] && <option>{language}</option>}{Object.entries(LANGUAGES).map(([code, l]) => <option key={code} value={code}>{l}</option>)}</select>}</Field>
          </div>
          <Field label="What it is for" hint={category === "MARKETING" ? "It costs more, and goes only to contacts who allow offers." : "Only for something the party asked for, such as an order update. Meta changes it to marketing if it reads like an offer."}>
            {(id) => <select id={id} value={category} onChange={(e) => setCategory(e.target.value as Category)}><option value="MARKETING">Marketing: offers, news, invitations</option><option value="UTILITY">Utility: updates about an order or request</option></select>}
          </Field>
          <Field label="Heading">{(id) => <select id={id} value={content.header.kind} onChange={(e) => { set({ header: { kind: e.target.value as HeaderKind, text: "" } }); setFileId(null); }}>{Object.entries(HEADERS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>}</Field>
          {content.header.kind === "text" && <Field label="Heading text" hint={`${content.header.text.length}/${TEMPLATE_LIMITS.header}`}>{(id) => <input id={id} value={content.header.text} onChange={(e) => set({ header: { kind: "text", text: e.target.value } })} />}</Field>}
          {media && <Field label="A sample for Meta" hint="Each campaign can use its own picture or file.">{(id) => <FilePick id={id} kind={content.header.kind} fileId={fileId} onChange={setFileId} />}</Field>}
          <Field label="Message">
            {(id) => (
              <div>
                <textarea ref={body} id={id} rows={8} value={content.body} placeholder={"Hello {{1}}, our new silks are here."} onChange={(e) => set({ body: e.target.value })} />
                <div className="under"><Button look="quiet" onClick={addBlank}><Plus size={15} aria-hidden /> Blank for a name or value</Button><small className={content.body.length > TEMPLATE_LIMITS.body ? "bad" : "muted"}>{content.body.length}/{TEMPLATE_LIMITS.body}</small></div>
              </div>
            )}
          </Field>
          <p className="hint">Write *bold* or _italic_ as in WhatsApp.</p>
          <Field label="Small text below (optional)">{(id) => <input id={id} value={content.footer} onChange={(e) => set({ footer: e.target.value })} />}</Field>
          <fieldset>
            <legend>Buttons (optional)</legend>
            {content.buttons.map((b, i) => (
              <div key={i} className="button-row">
                <select aria-label={`Kind of button ${i + 1}`} value={b.kind} onChange={(e) => button(i, { kind: e.target.value as TemplateButton["kind"], value: "" })}>{Object.entries(BUTTONS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                <input aria-label={`Text of button ${i + 1}`} placeholder="Button text" maxLength={TEMPLATE_LIMITS.button} value={b.text} onChange={(e) => button(i, { text: e.target.value })} />
                {b.kind !== "reply" && <input aria-label={b.kind === "url" ? `Link of button ${i + 1}` : `Number of button ${i + 1}`} placeholder={b.kind === "url" ? "https://" : "+91"} value={b.value} onChange={(e) => button(i, { value: e.target.value })} />}
                <IconButton label={`Remove button ${i + 1}`} onClick={() => set({ buttons: content.buttons.filter((_, x) => x !== i) })}><X size={16} /></IconButton>
              </div>
            ))}
            <Button disabled={content.buttons.length >= TEMPLATE_LIMITS.buttons} onClick={() => set({ buttons: [...content.buttons, { kind: "reply", text: "", value: "" }] })}><Plus size={16} aria-hidden /> Add button</Button>
            <p className="hint">A bot can answer a quick reply: give one of its rows exactly the button's text.</p>
          </fieldset>
          {slots.length > 0 && (
            <fieldset>
              <legend>An example for each blank</legend>
              <p className="hint">Meta reads these when it checks the template. Real values come later, from each contact.</p>
              {slots.map((s) => <label key={s.key} className="sample-row"><mark>{`{{${s.name}}}`}</mark><input aria-label={`Example for {{${s.name}}} in the ${s.where}`} value={content.samples[s.key] ?? ""} onChange={(e) => set({ samples: { ...content.samples, [s.key]: e.target.value } })} /></label>)}
            </fieldset>
          )}
          {tried && problems.length > 0 && <ul className="problems" role="alert">{problems.map((p) => <li key={p} className="bad">{p}</li>)}</ul>}
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="row">
            {connected && <Button look="main" busy={busy} onClick={submit}>Send to Meta for approval</Button>}
            <Button look={connected ? "plain" : "main"} busy={busy} disabled={!name} onClick={saveDraft}>Save draft</Button>
          </div>
        </section>
        <aside className="editor-side" aria-label="Preview"><TemplatePreview content={content} values={content.samples} fileId={fileId} /></aside>
      </div>
    </div>
  );
}

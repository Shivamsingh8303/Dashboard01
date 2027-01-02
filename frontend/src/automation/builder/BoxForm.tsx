import { useCallback, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import type { ContactSetup, PersonName, TemplateRow } from "../shared/api.ts";
import type { ConnectionName } from "../shared/connection.ts";
import type { SegmentName } from "../shared/contacts.ts";
import { boxTitle, COMPLAINT_FIELDS, ENGAGEMENT, isStart, kindOf, knownWords, LIMITS, needsValue, outputsOf, type Box, type BoxData, type BoxType, type ComplaintField, type Flow, type Problem } from "../shared/flow.ts";
import { api } from "../api.ts";
import { Button, Field, IconButton, useLoad } from "../ui.tsx";
import { CONTACT_FIELDS } from "./boxInfo.ts";
import { CallForm } from "./CallForm.tsx";
import { newId, type From } from "./canvas.ts";
import { OpSelect } from "./lists.tsx";
import { ReadForm, SheetForm } from "./SheetForms.tsx";
import { TextWithWords, Words } from "./TextWithWords.tsx";
import { WaitForm } from "./TimeForms.tsx";
import { DateForm, PeopleForm, TemplateForm, TriggerForm } from "./WorkflowForms.tsx";

/** What the forms need from outside the drawing. `address`: where a workflow is called; null for people who may not change it. */
export type FormTools = { people: PersonName[]; templates: TemplateRow[]; segments: SegmentName[]; id: string; address: string | null; onAddress: (address: string | null) => void; connections: ConnectionName[]; onConnections: (all: ConnectionName[]) => void };
export type Props<T extends BoxType> = { data: BoxData[T]; set: (change: Partial<BoxData[T]>) => void; flow: Flow; words: string[]; box: Box } & FormTools;

export function BoxForm({ box, flow, problems, tools, onChange, onConnect, onShow }: {
  box: Box; flow: Flow; problems: Problem[]; tools: FormTools;
  onChange: (data: Box["data"]) => void; onConnect: (from: From, target: string | null) => void; onShow: (boxId: string) => void;
}) {
  // FORMS and box.data belong to the same type, which TypeScript cannot see through the lookup.
  const Form = FORMS[box.type] as (p: Props<BoxType>) => ReactNode;
  const others = flow.boxes.filter((b) => !isStart(b) && b.id !== box.id);
  const outputs = outputsOf(box);
  return (
    <div className="box-form">
      <h2>{boxTitle(box)}</h2>
      {problems.length > 0 && <ul className="problems">{problems.map((p) => <li key={p.text} className={p.level === "error" ? "bad" : "warn"}>{p.text}</li>)}</ul>}
      <Form data={box.data} set={(change) => onChange({ ...box.data, ...change } as Box["data"])} flow={flow} words={[...knownWords(flow)]} box={box} {...tools} />
      {box.type === "goto" && box.data.boxId && <Button onClick={() => onShow(box.data.boxId)}>Show that box</Button>}
      {outputs.length > 0 && (
        <details className="lines">
          <summary>Where the lines go</summary>
          {outputs.map((o) => (
            <Field key={o.id} label={o.label || "Next"}>
              {(id) => (
                <select id={id} value={flow.lines.find((l) => l.source === box.id && l.sourceHandle === o.id)?.target ?? ""} onChange={(e) => onConnect({ source: box.id, sourceHandle: o.id }, e.target.value || null)}>
                  <option value="">Nowhere (the {kindOf(flow)} ends)</option>
                  {others.map((b) => <option key={b.id} value={b.id}>{boxTitle(b)}</option>)}
                </select>
              )}
            </Field>
          ))}
        </details>
      )}
    </div>
  );
}

const FORMS: { [T in BoxType]: (p: Props<T>) => ReactNode } = {
  start: StartForm, message: MessageForm, question: QuestionForm, save: SaveForm, check: CheckForm,
  counter: CounterForm, sheet: SheetForm, goto: GotoForm, alert: AlertForm, handover: HandoverForm, complaint: ComplaintForm,
  trigger: TriggerForm, date: DateForm, template: TemplateForm, people: PeopleForm, wait: WaitForm, read: ReadForm, call: CallForm,
};

function StartForm({ data, set }: Props<"start">) {
  const row = (id: string, words: string[]) => set({ rows: data.rows.map((r) => (r.id === id ? { ...r, words } : r)) });
  return (
    <>
      <Field label="Starts when a party">
        {(id) => (
          <select id={id} value={data.match} onChange={(e) => set({ match: e.target.value as BoxData["start"]["match"] })}>
            <option value="exact">taps a button or writes exactly this</option>
            <option value="contains">writes a message that has this word</option>
            <option value="firstOfDay">writes for the first time that day</option>
          </select>
        )}
      </Field>
      {data.match !== "firstOfDay" && (
        <>
          <p className="hint">Each row gets its own line. Write a button's text as it is in the template. Words in the same row do the same thing: press Enter after each.</p>
          {data.rows.map((r, i) => (
            <div key={r.id} className="item">
              <Words label={`Words in row ${i + 1}`} words={r.words} onChange={(words) => row(r.id, words)} />
              <IconButton label="Remove row" onClick={() => set({ rows: data.rows.filter((x) => x.id !== r.id) })}><X size={16} /></IconButton>
            </div>
          ))}
          <Button onClick={() => set({ rows: [...data.rows, { id: newId(), words: [] }] })}><Plus size={16} /> Add row</Button>
        </>
      )}
    </>
  );
}

function MessageForm({ data, set, words }: Props<"message">) {
  return <TextWithWords label="Message" value={data.text} onChange={(text) => set({ text })} words={words} max={LIMITS.text} rows={8} />;
}

function QuestionForm({ data, set, words }: Props<"question">) {
  const many = data.options.length > LIMITS.buttons;
  const max = many ? LIMITS.listLabel : LIMITS.buttonLabel;
  return (
    <>
      <TextWithWords label="Question" value={data.text} onChange={(text) => set({ text })} words={words} max={data.answer === "options" ? LIMITS.textWithOptions : LIMITS.text} rows={4} />
      <Field label="The party answers by">
        {(id) => (
          <select id={id} value={data.answer} onChange={(e) => set({ answer: e.target.value as BoxData["question"]["answer"] })}>
            <option value="options">choosing an option</option>
            <option value="text">writing anything</option>
            <option value="photo">sending a photo</option>
          </select>
        )}
      </Field>
      {data.answer === "options" && (
        <fieldset>
          <legend>Options</legend>
          {data.options.map((o, i) => (
            <div key={o.id} className="item">
              <input aria-label={`Option ${i + 1}`} value={o.label} maxLength={LIMITS.listLabel} onChange={(e) => set({ options: data.options.map((x) => (x.id === o.id ? { ...x, label: e.target.value } : x)) })} />
              <small className={o.label.length > max ? "bad" : "muted"}>{o.label.length}/{max}</small>
              <IconButton label={`Remove option ${i + 1}`} onClick={() => set({ options: data.options.filter((x) => x.id !== o.id) })}><X size={16} /></IconButton>
            </div>
          ))}
          <Button disabled={data.options.length >= LIMITS.options} onClick={() => set({ options: [...data.options, { id: newId(), label: "" }] })}><Plus size={16} /> Add option</Button>
          <p className="hint">{many ? "WhatsApp shows more than 3 options as a list that opens on a tap." : "Up to 3 options are shown as buttons."}</p>
        </fieldset>
      )}
      <Field label="Keep the answer as (optional)" hint={data.saveAs ? <>Use it later as {`{{${data.saveAs}}}`}.</> : "A short name such as area. Later boxes can use it."}>
        {(id) => <input id={id} value={data.saveAs} onChange={(e) => set({ saveAs: e.target.value })} />}
      </Field>
      <Field label="If the answer does not fit, say (optional)" hint={data.answer === "options" ? "The options are sent again with it." : undefined}>
        {(id) => <input id={id} value={data.retryText} placeholder={{ options: "Please choose one of these options.", text: "The question again", photo: "Please send a photo." }[data.answer]} onChange={(e) => set({ retryText: e.target.value })} />}
      </Field>
      <Field label="Ask again up to">
        {(id) => <select id={id} value={data.maxRetries} onChange={(e) => set({ maxRetries: Number(e.target.value) })}>{[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? "never" : n === 1 ? "1 time" : `${n} times`}</option>)}</select>}
      </Field>
      <label className="check"><input type="checkbox" checked={data.waitMinutes !== null} onChange={(e) => set({ waitMinutes: e.target.checked ? 30 : null })} /> Do something if there is no reply</label>
      {data.waitMinutes !== null && <Field label="Minutes to wait">{(id) => <input id={id} type="number" min={1} max={1440} value={data.waitMinutes || ""} onChange={(e) => set({ waitMinutes: Number(e.target.value) })} />}</Field>}
    </>
  );
}

function SaveForm({ data, set, words, flow }: Props<"save">) {
  const kind = kindOf(flow);
  const { data: setup } = useLoad(useCallback(() => api<ContactSetup>("GET", "/contacts/setup"), []));
  const known = { ...CONTACT_FIELDS, ...Object.fromEntries((setup?.fields ?? []).map((f) => [f.key, f.label])) };
  const own = data.to === "contact" && !(data.field in known);
  return (
    <>
      <Field label="Keep it" hint={data.to === "contact" ? "Stays on the contact for good. Bots and workflows can use it." : kind === "bot" ? "Only for this chat with this bot." : "Only for this run, for the boxes after this one."}>
        {(id) => (
          <select id={id} value={data.to} onChange={(e) => set(e.target.value === "contact" ? { to: "contact", field: "engagement", value: "" } : { to: "bot", field: "", value: "" })}>
            <option value="contact">on the contact</option>
            <option value="bot">in this {kind}</option>
          </select>
        )}
      </Field>
      {data.to === "contact" && (
        <Field label="Field">
          {(id) => (
            <select id={id} value={own ? "" : data.field} onChange={(e) => set({ field: e.target.value, value: "" })}>
              {Object.entries(known).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
              <option value="">Another name</option>
            </select>
          )}
        </Field>
      )}
      {(own || data.to === "bot") && <Field label="Name" hint="Letters, numbers and _, for example loomType.">{(id) => <input id={id} value={data.field} onChange={(e) => set({ field: e.target.value })} />}</Field>}
      {data.to === "contact" && data.field === "engagement" ? (
        <Field label="Value" hint={data.value === "Stop" ? "This party gets no more marketing messages." : undefined}>
          {(id) => <select id={id} value={data.value} onChange={(e) => set({ value: e.target.value })}><option value="" disabled>Choose</option>{ENGAGEMENT.map((e) => <option key={e}>{e}</option>)}</select>}
        </Field>
      ) : <TextWithWords label="Value" value={data.value} onChange={(value) => set({ value })} words={words} />}
    </>
  );
}

function CheckForm({ data, set, words }: Props<"check">) {
  const rule = (id: string, change: object) => set({ rules: data.rules.map((r) => (r.id === id ? { ...r, ...change } : r)) });
  const options = words.map((w) => `{{${w}}}`);
  return (
    <>
      <Field label="Check">
        {(id) => (
          <select id={id} value={data.value} onChange={(e) => set({ value: e.target.value })}>
            <option value="" disabled>Choose a value</option>
            {[...new Set([...(data.value ? [data.value] : []), ...options])].map((w) => <option key={w}>{w}</option>)}
          </select>
        )}
      </Field>
      <fieldset>
        <legend>The first rule that fits is taken</legend>
        {data.rules.map((r, i) => (
          <div key={r.id} className="item item-rule">
            <OpSelect label={`Rule ${i + 1}`} value={r.op} onChange={(op) => rule(r.id, { op })} />
            {needsValue(r.op) && <input aria-label={`Rule ${i + 1} value`} value={r.a} onChange={(e) => rule(r.id, { a: e.target.value })} />}
            {r.op === "between" && <><span>to</span><input aria-label={`Rule ${i + 1} end`} value={r.b} onChange={(e) => rule(r.id, { b: e.target.value })} /></>}
            <IconButton label={`Remove rule ${i + 1}`} onClick={() => set({ rules: data.rules.filter((x) => x.id !== r.id) })}><X size={16} /></IconButton>
          </div>
        ))}
        <Button onClick={() => set({ rules: [...data.rules, { id: newId(), op: "equals", a: "", b: "" }] })}><Plus size={16} /> Add rule</Button>
      </fieldset>
    </>
  );
}

function CounterForm({ data, set }: Props<"counter">) {
  return (
    <>
      <Field label="Counter" hint="Bots and workflows that use the same counter name share its numbers.">{(id) => <input id={id} value={data.name} placeholder="complaints" onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="Text before the number (optional)">{(id) => <input id={id} value={data.prefix} placeholder="C-" onChange={(e) => set({ prefix: e.target.value })} />}</Field>
      <Field label="Digits">{(id) => <input id={id} type="number" min={1} max={10} value={data.digits || ""} onChange={(e) => set({ digits: Number(e.target.value) })} />}</Field>
      <Field label="Keep the number as" hint={data.saveAs ? <>Use it later as {`{{${data.saveAs}}}`}.</> : "A short name such as complaintNo."}>{(id) => <input id={id} value={data.saveAs} onChange={(e) => set({ saveAs: e.target.value })} />}</Field>
    </>
  );
}

function ComplaintForm({ data, set, words }: Props<"complaint">) {
  return (
    <>
      <p className="hint">Ask for these in question boxes first, keep each answer under a name, and insert it here. Leave out what you do not ask.</p>
      {(Object.entries(COMPLAINT_FIELDS) as [ComplaintField, string][]).map(([key, name]) => <TextWithWords key={key} label={name} value={data[key]} onChange={(value) => set({ [key]: value })} words={words} />)}
      <Field label="Text before the number (optional)">{(id) => <input id={id} value={data.prefix} placeholder="C-" onChange={(e) => set({ prefix: e.target.value })} />}</Field>
      <Field label="Digits">{(id) => <input id={id} type="number" min={1} max={10} value={data.digits || ""} onChange={(e) => set({ digits: Number(e.target.value) })} />}</Field>
      <Field label="Keep the number as" hint={data.saveAs ? <>Tell it to the party with {`{{${data.saveAs}}}`}.</> : "A short name such as complaintNo."}>{(id) => <input id={id} value={data.saveAs} onChange={(e) => set({ saveAs: e.target.value })} />}</Field>
    </>
  );
}

function GotoForm({ data, set, flow, box }: Props<"goto">) {
  return (
    <Field label="Continue at">
      {(id) => (
        <select id={id} value={data.boxId} onChange={(e) => set({ boxId: e.target.value })}>
          <option value="" disabled>Choose a box</option>
          {flow.boxes.filter((b) => !isStart(b) && b.id !== box.id).map((b) => <option key={b.id} value={b.id}>{boxTitle(b)}</option>)}
        </select>
      )}
    </Field>
  );
}

function AlertForm({ data, set, words, people }: Props<"alert">) {
  return (
    <>
      <fieldset>
        <legend>Tell</legend>
        {people.map((p) => (
          <label key={p.id} className="check"><input type="checkbox" checked={data.userIds.includes(p.id)} onChange={(e) => set({ userIds: e.target.checked ? [...data.userIds, p.id] : data.userIds.filter((x) => x !== p.id) })} /> {p.name} ({p.role})</label>
        ))}
      </fieldset>
      <TextWithWords label="Alert" value={data.text} onChange={(text) => set({ text })} words={words} max={LIMITS.text} rows={4} />
      <p className="hint">It shows on their Home page. It also goes to their WhatsApp if they wrote to this number in the last 24 hours, because WhatsApp allows free text only then.</p>
    </>
  );
}

function HandoverForm({ data, set, people }: Props<"handover">) {
  return (
    <>
      <Field label="Give the chat to">
        {(id) => (
          <select id={id} value={data.userId ?? ""} onChange={(e) => set({ userId: e.target.value || null })}>
            <option value="">nobody in particular</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.role})</option>)}
          </select>
        )}
      </Field>
      <p className="hint">The bot stops here. Until the chat is marked as done, or 24 hours pass, only exact words and buttons get an automatic reply.</p>
    </>
  );
}

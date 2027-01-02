import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, X } from "lucide-react";
import { HOOK_EVENTS, type HookEvent, type Sample, type WorkflowFull } from "../shared/api.ts";
import { newSchedule } from "../shared/schedule.ts";
import { DATE_STYLES, incomingWords, MAX_RUNS, type BoxData, type DateStyle, type TimeUnit, type TriggerOn } from "../shared/flow.ts";
import { MEDIA_HEADERS, slotsOf } from "../shared/template.ts";
import { api } from "../api.ts";
import { FilePick } from "../FilePick.tsx";
import { WHERE } from "../SlotFields.tsx";
import { TemplatePreview } from "../TemplatePreview.tsx";
import { Button, Confirm, CopyText, ErrorNote, Field, IconButton, useAction, when } from "../ui.tsx";
import type { Props } from "./BoxForm.tsx";
import { newId } from "./canvas.ts";
import { TextWithWords } from "./TextWithWords.tsx";
import { ScheduleForm } from "./TimeForms.tsx";

export function TriggerForm(props: Props<"trigger">) {
  const { data, set } = props;
  return (
    <>
      <Field label="Starts when">
        {(id) => (
          <select id={id} value={data.on} onChange={(e) => set({ on: e.target.value as TriggerOn, ...(e.target.value === "time" && !data.when ? { when: newSchedule() } : {}) })}>
            <option value="webhook">Another program sends data</option>
            <option value="time">It is a certain time</option>
            <optgroup label="In this app">{(Object.entries(HOOK_EVENTS) as [HookEvent, string][]).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>
          </select>
        )}
      </Field>
      {data.on === "webhook" ? <WebhookForm {...props} /> : data.on === "time" ? <ScheduleForm data={data} set={set} /> : (
        <p className="hint">The boxes work with this party: their name, their number and their other fields.{incomingWords(data).length > 0 && ` Also filled: ${incomingWords(data).map((w) => `{{${w}}}`).join(", ")}.`} What a workflow changes by itself does not start another one.</p>
      )}
    </>
  );
}

function WebhookForm({ data, set, id: workflowId, address, onAddress }: Props<"trigger">) {
  const { error, busy, run } = useAction();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const field = (id: string, change: Partial<BoxData["trigger"]["fields"][number]>) => set({ fields: data.fields.map((f) => (f.id === id ? { ...f, ...change } : f)) });
  const options = data.fields.filter((f) => f.name.trim()).map((f) => `{{${f.name.trim()}}}`);

  const takeLast = () => run(async () => {
    const sample = await api<Sample>("GET", `/workflows/${workflowId}/sample`);
    if (!sample) { setNote("Nothing has called the address yet. Send something to it first."); return; }
    const known = new Set(data.fields.map((f) => f.name.trim()));
    const kept = data.fields.filter((f) => f.name.trim()).map((f) => ({ ...f, example: sample.data[f.name.trim()] ?? f.example }));
    const fresh = Object.entries(sample.data).filter(([name]) => !known.has(name)).map(([name, example]) => ({ id: newId(), name, example }));
    set({ fields: [...kept, ...fresh] });
    setNote(`Taken from the call of ${when(sample.at)}.`);
  });
  return (
    <>
      <div className="field">
        <strong>Address to send the data to</strong>
        {address ? (
          <>
            <CopyText text={address} label="Address to send the data to" />
            <p className="hint">Whoever has it can start this workflow, so give it only to your own programs. <button type="button" className="link" onClick={() => setAsking(true)}>Make a new address</button></p>
          </>
        ) : <p className="hint">Only people who may change workflows see it.</p>}
      </div>
      <fieldset>
        <legend>Fields it sends</legend>
        {data.fields.length > 0 && <div className="item item-heads" aria-hidden><span>Name</span><span>Example</span></div>}
        {data.fields.map((f, i) => (
          <div key={f.id} className="item">
            <input aria-label={`Field ${i + 1}`} value={f.name} placeholder="phone" onChange={(e) => field(f.id, { name: e.target.value })} />
            <input aria-label={`Example ${i + 1}`} value={f.example} onChange={(e) => field(f.id, { example: e.target.value })} />
            <IconButton label={`Remove field ${i + 1}`} onClick={() => set({ fields: data.fields.filter((x) => x.id !== f.id) })}><X size={16} /></IconButton>
          </div>
        ))}
        <div className="row"><Button onClick={() => set({ fields: [...data.fields, { id: newId(), name: "", example: "" }] })}><Plus size={16} /> Add field</Button><Button look="quiet" busy={busy} onClick={takeLast}>Take from last call</Button></div>
        {error ? <ErrorNote>{error}</ErrorNote> : note && <p className="hint" role="status">{note}</p>}
      </fieldset>
      <Field label="The party's number is in" hint="A number that is new here becomes a contact, with the name if a field called name comes along.">
        {(id) => (
          <select id={id} value={data.party} onChange={(e) => set({ party: e.target.value })}>
            <option value="">no field: it is not about a party</option>
            {[...new Set([...(data.party ? [data.party] : []), ...options])].map((w) => <option key={w}>{w}</option>)}
          </select>
        )}
      </Field>
      {address && <HowToCall address={address} fields={data.fields} />}
      {asking && (
        <Confirm title="Make a new address?" action="Make a new address" keep="Keep the old one" danger onClose={() => setAsking(false)} onYes={() => void run(async () => onAddress((await api<WorkflowFull>("POST", `/workflows/${workflowId}/address`)).address))}>
          The old address stops working at once. Every program that uses it needs the new one.
        </Confirm>
      )}
    </>
  );
}

function HowToCall({ address, fields }: { address: string; fields: BoxData["trigger"]["fields"] }) {
  const named = fields.filter((f) => f.name.trim());
  const example = JSON.stringify(Object.fromEntries((named.length ? named : [{ name: "phone", example: "9800000001" }, { name: "name", example: "Ravi" }]).map((f) => [f.name.trim(), f.example])), null, 2);
  const script = `function sendRows() {
  const url = "${address}";
  const [heads, ...rows] = SpreadsheetApp.getActiveSheet().getDataRange().getDisplayValues();
  const sets = rows.filter((r) => r.join("")).map((r) => Object.fromEntries(heads.map((h, i) => [h, r[i]])));
  for (let i = 0; i < sets.length; i += 500) {
    UrlFetchApp.fetch(url, { method: "post", contentType: "application/json", payload: JSON.stringify(sets.slice(i, i + 500)) });
  }
}`;
  return (
    <>
      <details className="lines">
        <summary>Send from a Google Sheet</summary>
        <p className="hint">In the sheet open Extensions, Apps Script, paste this, and run sendRows. It sends every row of the open tab, with the first row as the field names. Each run sends all rows again.</p>
        <CopyText text={script} label="Script for the Google Sheet" rows={9} />
      </details>
      <details className="lines">
        <summary>Send from another program</summary>
        <p className="hint">Call the address with POST and JSON like this. A list of up to 500 of them starts one run for each.</p>
        <CopyText text={example} label="Example of the data" rows={Math.min(12, example.split("\n").length)} />
      </details>
    </>
  );
}

export function DateForm({ data, set, words }: Props<"date">) {
  return (
    <>
      <TextWithWords label="Start from" hint="A date such as 26/12/2026 or 26 Dec 2026, 4:30 pm. Leave it empty to start from the time of the run." value={data.value} onChange={(value) => set({ value })} words={words} />
      <fieldset>
        <legend>Go</legend>
        <div className="item">
          <input type="number" min={0} aria-label="How many" value={data.amount || ""} placeholder="0" onChange={(e) => set({ amount: Number(e.target.value) })} />
          <select aria-label="Unit" value={data.unit} onChange={(e) => set({ unit: e.target.value as TimeUnit })}>{["minutes", "hours", "days", "months"].map((u) => <option key={u}>{u}</option>)}</select>
          <select aria-label="Direction" value={data.way} onChange={(e) => set({ way: e.target.value as "after" | "before" })}><option value="after">later</option><option value="before">earlier</option></select>
        </div>
      </fieldset>
      <Field label="Write it as">
        {(id) => <select id={id} value={data.style} onChange={(e) => set({ style: e.target.value as DateStyle })}>{Object.entries(DATE_STYLES).map(([key, example]) => <option key={key} value={key}>{example}</option>)}</select>}
      </Field>
      <Field label="Keep the new date as" hint={data.saveAs ? <>Use it later as {`{{${data.saveAs}}}`}.</> : "A short name such as untilDate."}>{(id) => <input id={id} value={data.saveAs} onChange={(e) => set({ saveAs: e.target.value })} />}</Field>
    </>
  );
}

export function PeopleForm({ data, set, segments }: Props<"people">) {
  return (
    <>
      <Field label="Segment" hint={<>The parties are looked up each time the workflow starts. <Link to="/contacts/segments">Open the segments</Link></>}>
        {(id) => (
          <select id={id} value={segments.some((s) => s.id === data.segmentId) ? data.segmentId : ""} onChange={(e) => set({ segmentId: e.target.value })}>
            <option value="" disabled>{segments.length ? "Choose a segment" : "There is no segment yet"}</option>
            {segments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </Field>
      <Field label="Most parties at a time" hint="WhatsApp lets a new number write to 250 parties a day. Whoever is left over comes next time.">
        {(id) => <input id={id} type="number" min={1} max={MAX_RUNS} value={data.max || ""} onChange={(e) => set({ max: Number(e.target.value) })} />}
      </Field>
      <Field label="Leave a party alone for this many days" hint="Counted from the last time this workflow took them, so nobody gets two messages close together.">
        {(id) => <input id={id} type="number" min={0} max={60} value={data.gap} onChange={(e) => set({ gap: Number(e.target.value) })} />}
      </Field>
      <p className="hint">Each party gets their own run, and all boxes after this one are for that party. Whoever asked for no offers is left out.</p>
    </>
  );
}

export function TemplateForm({ data, set, words, templates }: Props<"template">) {
  const [other, setOther] = useState(!!data.to);
  const usable = templates.filter((t) => (t.status === "Approved" && !t.unsupported) || t.id === data.templateId);
  const chosen = templates.find((t) => t.id === data.templateId);
  const slots = chosen ? slotsOf(chosen.content) : [];
  function choose(templateId: string) {
    const keys = new Set(slotsOf(templates.find((t) => t.id === templateId)!.content).map((s) => s.key));
    set({ templateId, fileId: null, values: Object.fromEntries(Object.entries(data.values).filter(([key]) => keys.has(key))) });
  }
  return (
    <>
      <Field label="Template" hint={usable.length ? chosen && chosen.category !== "UTILITY" ? "Parties who asked for no offers do not get it." : undefined : <>Meta has not approved a template yet. <Link to="/templates">Open the templates</Link></>}>
        {(id) => (
          <select id={id} value={chosen ? data.templateId : ""} onChange={(e) => choose(e.target.value)}>
            <option value="" disabled>Choose a template</option>
            {usable.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.language})</option>)}
          </select>
        )}
      </Field>
      <Field label="Send it to">
        {(id) => <select id={id} value={other ? "other" : "party"} onChange={(e) => { setOther(e.target.value === "other"); set({ to: "" }); }}><option value="party">the party</option><option value="other">another number</option></select>}
      </Field>
      {other && <TextWithWords label="Number" hint="Always the same one, or one that came in with the data." value={data.to} onChange={(to) => set({ to })} words={words} />}
      {chosen && MEDIA_HEADERS.includes(chosen.content.header.kind) && <Field label="Picture or file for the heading" hint={!data.fileId && chosen.fileId ? "Without one, the sample of the template goes out." : undefined}>{(id) => <FilePick id={id} kind={chosen.content.header.kind} fileId={data.fileId} onChange={(fileId) => set({ fileId })} />}</Field>}
      {slots.map((s) => <TextWithWords key={s.key} label={`{{${s.name}}} in the ${WHERE[s.where]}`} value={data.values[s.key] ?? ""} onChange={(text) => set({ values: { ...data.values, [s.key]: text } })} words={words} />)}
      {chosen && <TemplatePreview content={chosen.content} values={data.values} fileId={data.fileId ?? chosen.fileId} />}
      <p className="hint">If it cannot be sent, the run goes on at "Not sent". Without a line there, the run stops and Run history says why.</p>
    </>
  );
}

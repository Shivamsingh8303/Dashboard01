import { useCallback, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Check } from "lucide-react";
import type { Audience, AudienceCount, CampaignFull, CampaignRow, ContactSetup, RetargetResult, TemplateRow } from "../shared/api.ts";
import { MEDIA_HEADERS, slotsOf, type SlotValue } from "../shared/template.ts";
import { api } from "../api.ts";
import { FilePick } from "../FilePick.tsx";
import { useMay } from "../session.ts";
import { SlotFields } from "../SlotFields.tsx";
import { TemplatePreview } from "../TemplatePreview.tsx";
import { Button, Confirm, ErrorNote, Field, Loading, plural, rupees, useAction, useLoad } from "../ui.tsx";
import { loadSetup } from "./Contacts.tsx";
import { CATEGORY_NAMES, loadTemplates } from "./Templates.tsx";

const STEPS = ["Message", "Receivers", "Blanks", "Send"] as const;
type Step = (typeof STEPS)[number];
const RESULTS: Record<RetargetResult, string> = { noReply: "did not reply", unread: "did not read it", replied: "replied", failed: "did not get it" };

/** Plans a campaign. Nothing is kept until "Save draft" or "Send". */
export function CampaignEditor({ known, onChange }: { known: CampaignFull | null; onChange?: () => void }) {
  const [params] = useSearchParams();
  const from = params.get("from") ?? params.get("after");
  const contacts = useMay()("contacts");
  const load = useCallback(async () => {
    const [templates, setup, campaigns, start] = await Promise.all([loadTemplates(), contacts ? loadSetup() : NO_SETUP, api<CampaignRow[]>("GET", "/campaigns"), from ? api<CampaignFull>("GET", `/campaigns/${from}`) : null]);
    return { templates: templates.items.filter((t) => t.status === "Approved" && !t.unsupported), setup, campaigns: campaigns.filter((c) => c.counts.total > 0), start };
  }, [from, contacts]);
  const { data, error, reload } = useLoad(load);
  if (!data) return error ? <div className="page"><ErrorNote retry={reload}>{error}</ErrorNote></div> : <Loading />;
  const segment = params.get("segment");
  const audience: Audience = params.get("after") ? { kind: "campaign", campaignId: params.get("after")!, result: "noReply" } : segment ? { kind: "segment", segmentId: segment } : { kind: "all" };
  const copied = params.get("from") && data.start ? { ...data.start, name: `${data.start.name} (copy)` } : null;
  const start = known ?? copied ?? { name: "", templateId: params.get("template") ?? "", audience, values: {}, fileId: null };
  return <Editor key={from ?? known?.id ?? "new"} known={known} start={start} data={data} onChange={onChange} />;
}

const NO_SETUP: ContactSetup = { fields: [], tags: [], segments: [] };
type Data = { templates: TemplateRow[]; setup: ContactSetup; campaigns: CampaignRow[] };
type Plan = { name: string; templateId: string; audience: Audience; values: Record<string, SlotValue>; fileId: string | null };

function Editor({ known, start, data, onChange }: { known: CampaignFull | null; start: Plan; data: Data; onChange?: () => void }) {
  const go = useNavigate();
  const may = useMay();
  const { error, busy, run } = useAction();
  const [step, setStep] = useState<Step>("Message");
  const [plan, setPlan] = useState<Plan>({ name: start.name, templateId: start.templateId, audience: start.audience, values: start.values, fileId: start.fileId });
  const [at, setAt] = useState("");
  const [later, setLater] = useState(false);
  const [asking, setAsking] = useState(false);
  const [testTo, setTestTo] = useState("");
  const [tested, setTested] = useState("");
  const set = (change: Partial<Plan>) => { setPlan({ ...plan, ...change }); setTested(""); };

  const template = data.templates.find((t) => t.id === plan.templateId) ?? null;
  const slots = template ? slotsOf(template.content) : [];
  const media = !!template && MEDIA_HEADERS.includes(template.content.header.kind);
  const chosen = plan.audience.kind === "segment" ? !!plan.audience.segmentId : plan.audience.kind === "campaign" ? !!plan.audience.campaignId : true;
  const who = JSON.stringify(plan.audience);
  const { data: found } = useLoad(useCallback(async () => (chosen ? api<AudienceCount>("POST", "/campaigns/audience", { audience: JSON.parse(who), category: template?.category ?? "MARKETING" }) : null), [chosen, who, template?.category]));

  const ready: Record<Step, boolean> = {
    Message: !!template && !!plan.name.trim(), Receivers: chosen && !!found?.count,
    Blanks: !!template && slots.every((s) => plan.values[s.key]?.field || plan.values[s.key]?.text.trim()) && (!media || !!plan.fileId), Send: false,
  };
  const missing = STEPS.slice(0, 3).filter((s) => !ready[s]);
  const shown = Object.fromEntries(slots.map((s) => { const v = plan.values[s.key]; return [s.key, v?.text || (v?.field ? template!.content.samples[s.key] ?? "" : "")]; }));
  const save = async () => (known ? api<{ id: string }>("PUT", `/campaigns/${known.id}`, plan) : api<{ id: string }>("POST", "/campaigns", plan));
  const send = () => run(async () => {
    const { id } = await save();
    try { await api("POST", `/campaigns/${id}/start`, { at: later ? new Date(at).toISOString() : null }); } catch (e) { if (!known) go(`/campaigns/${id}`, { replace: true }); throw e; }
    go(`/campaigns/${id}`, { replace: true });
    onChange?.();
  });
  const next = STEPS[STEPS.indexOf(step) + 1];

  return (
    <div className="page">
      <header className="page-head"><h1>{plan.name.trim() || "New campaign"}</h1><Link to="/campaigns">Back to campaigns</Link></header>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="wizard">
        <nav aria-label="Steps"><ol className="wizard-steps">{STEPS.map((s) => <li key={s}><button type="button" aria-current={s === step ? "step" : undefined} onClick={() => setStep(s)}>{ready[s] ? <Check size={17} aria-label="Ready" /> : <i aria-hidden />}{s}</button></li>)}</ol></nav>
        <section className="card form">
          {step === "Message" && (
            <>
              <Field label="Name of the campaign" hint="Only your team sees it.">{(id) => <input id={id} value={plan.name} maxLength={100} autoFocus onChange={(e) => set({ name: e.target.value })} />}</Field>
              <h2>Which template?</h2>
              {data.templates.length === 0 ? <p>No approved template yet. {may("templates", "change") && <Link to="/templates/new">Write one and send it to Meta</Link>}</p> : (
                <ul className="picks">
                  {data.templates.map((t) => (
                    <li key={t.id}><button type="button" aria-pressed={t.id === plan.templateId} onClick={() => set({ templateId: t.id, values: t.id === plan.templateId ? plan.values : firstValues(t), fileId: t.id === plan.templateId ? plan.fileId : t.fileId })}>
                      <strong>{t.name}</strong><span className="muted small">{CATEGORY_NAMES[t.category] ?? t.category}</span><span className="pick-text">{t.content.body}</span>
                    </button></li>
                  ))}
                </ul>
              )}
            </>
          )}
          {step === "Receivers" && <WhoGets audience={plan.audience} data={data} onChange={(a) => set({ audience: a })} />}
          {step === "Blanks" && (!template ? <p>Choose a template first.</p> : (
            <>
              {media && <Field label="Picture or file for the heading">{(id) => <FilePick id={id} kind={template.content.header.kind} fileId={plan.fileId} onChange={(fileId) => set({ fileId })} />}</Field>}
              {slots.length > 0 ? (
                <>
                  <p>Say what goes into each blank. Whoever has nothing for a blank is left out, so add a text for when the field is empty, such as "friend" for a missing name.</p>
                  <SlotFields slots={slots} fields={data.setup.fields} values={plan.values} onChange={(values) => set({ values })} />
                </>
              ) : !media && <p>This template has no blanks. Everyone gets the same text.</p>}
            </>
          ))}
          {step === "Send" && (
            <>
              {missing.length > 0 && <div className="note"><span>Not ready yet:</span>{missing.map((s) => <Button key={s} look="quiet" onClick={() => setStep(s)}>{s}</Button>)}</div>}
              <Field label="Try it on one number first" hint="It comes as a real message, with that number's own values. It costs one message.">
                {(id) => <div className="copy"><input id={id} type="tel" placeholder="98000 00000" value={testTo} onChange={(e) => setTestTo(e.target.value)} /><Button busy={busy} disabled={!testTo.trim() || !ready.Message || !ready.Blanks} onClick={() => run(async () => { setTested(""); await api("POST", "/campaigns/test", { ...plan, name: undefined, phone: testTo }); setTested(testTo); })}>Send a test</Button></div>}
              </Field>
              {tested && <p className="good strong" role="status">Sent to {tested}. Look at it on that phone.</p>}
              <fieldset>
                <legend>When</legend>
                <label className="check"><input type="radio" name="when" checked={!later} onChange={() => setLater(false)} /> Now</label>
                <label className="check"><input type="radio" name="when" checked={later} onChange={() => setLater(true)} /> At a later time</label>
                {later && <input type="datetime-local" aria-label="Date and time" value={at} min={localTime(new Date())} onChange={(e) => setAt(e.target.value)} />}
              </fieldset>
            </>
          )}
          <div className="row">
            {next ? <Button look="main" onClick={() => setStep(next)}>Next: {next.toLowerCase()}</Button> : <Button look="main" busy={busy} disabled={missing.length > 0 || (later && !at)} onClick={() => setAsking(true)}>{later ? "Schedule campaign" : "Send campaign"}</Button>}
            <Button busy={busy} disabled={!ready.Message} onClick={() => run(async () => { await save(); go("/campaigns"); })}>Save draft</Button>
            {known && <Button look="quiet" className="bad" busy={busy} onClick={() => run(async () => { await api("DELETE", `/campaigns/${known.id}`); go("/campaigns"); })}>Delete draft</Button>}
          </div>
        </section>
        <aside className="editor-side">
          <div className="so-far" role="status">
            <p className="big">{found ? found.count.toLocaleString("en-IN") : "0"} <span className="muted">{found?.count === 1 ? "receiver" : "receivers"}</span></p>
            {!!found?.count && <p className="muted">About {rupees(found.count * found.rate)} before GST</p>}
            {!!found?.optedOut && <p className="muted small">{plural(found.optedOut, "contact")} left out, who asked for no offers</p>}
          </div>
          {template && <TemplatePreview content={template.content} values={shown} fileId={plan.fileId} />}
        </aside>
      </div>
      {asking && found && (
        <Confirm title={later ? "Schedule this campaign?" : "Send this campaign now?"} action={later ? "Schedule it" : `Send to ${found.count.toLocaleString("en-IN")}`} keep="Not yet" onClose={() => setAsking(false)} onYes={send}>
          {template!.name} goes to {plural(found.count, "party", "parties")}{later ? ` on ${new Date(at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}. It will cost about {rupees(found.count * found.rate)} before GST. Messages that are out cannot be taken back.
        </Confirm>
      )}
    </div>
  );
}

function WhoGets({ audience, data, onChange }: { audience: Audience; data: Data; onChange: (audience: Audience) => void }) {
  const kinds: [Audience["kind"], string, string][] = [["all", "All contacts", "Everyone in Contacts"], ["segment", "A segment", "Contacts that fit certain rules"], ["campaign", "After an earlier campaign", "Such as those who did not reply"]];
  const choose = (kind: Audience["kind"]) => onChange(kind === "all" ? { kind } : kind === "segment" ? { kind, segmentId: "" } : { kind, campaignId: "", result: "noReply" });
  return (
    <>
      <fieldset className="stack">
        <legend>Who gets it?</legend>
        {kinds.map(([kind, name, about]) => <label key={kind} className="option"><input type="radio" name="who" checked={audience.kind === kind} onChange={() => choose(kind)} /><span><strong>{name}</strong><br /><span className="muted">{about}</span></span></label>)}
      </fieldset>
      {audience.kind === "segment" && (data.setup.segments.length === 0 ? <p>No segments yet. <Link to="/contacts/segments">Make one in Contacts</Link></p> : (
        <Field label="Segment">{(id) => <select id={id} value={audience.segmentId} onChange={(e) => onChange({ kind: "segment", segmentId: e.target.value })}><option value="" disabled>Choose</option>{data.setup.segments.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.count.toLocaleString("en-IN")})</option>)}</select>}</Field>
      ))}
      {audience.kind === "campaign" && (data.campaigns.length === 0 ? <p>No campaign has gone out yet.</p> : (
        <div className="pairs">
          <Field label="Campaign">{(id) => <select id={id} value={audience.campaignId} onChange={(e) => onChange({ ...audience, campaignId: e.target.value })}><option value="" disabled>Choose</option>{data.campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</Field>
          <Field label="Those who">{(id) => <select id={id} value={audience.result} onChange={(e) => onChange({ ...audience, result: e.target.value as RetargetResult })}>{Object.entries(RESULTS).map(([r, n]) => <option key={r} value={r}>{n}</option>)}</select>}</Field>
        </div>
      ))}
      <p className="hint">Whoever asked for no offers never gets a marketing template, whatever you choose here.</p>
    </>
  );
}

/** The first blank of a message is nearly always the name. */
function firstValues(t: TemplateRow): Record<string, SlotValue> {
  const first = slotsOf(t.content).find((s) => s.where === "body");
  return first ? { [first.key]: { field: "name", text: "" } } : {};
}

/** For the browser's date and time field, which has no time zone. */
const localTime = (at: Date) => new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

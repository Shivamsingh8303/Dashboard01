import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import type { RunStep, Sample } from "../shared/api.ts";
import { incomingWords, type Flow } from "../shared/flow.ts";
import { api } from "../api.ts";
import { RunSteps } from "../RunSteps.tsx";
import { Button, Confirm, ErrorNote, Field, IconButton, useAction } from "../ui.tsx";

type Result = { steps: RunStep[]; error: string | null };

/** Runs the workflow as it is on screen, with data of your own. Nothing is sent, unless you ask for a real run. `live`: it is on, and what is on screen is saved. */
export function TestRun({ id, flow, live, onMark, onShow, onClose }: { id: string; flow: Flow; live: boolean; onMark: (boxIds: string[]) => void; onShow: (boxId: string) => void; onClose: () => void }) {
  const trigger = flow.boxes.find((b) => b.type === "trigger")!.data;
  const webhook = trigger.on === "webhook", time = trigger.on === "time";
  const names = webhook || time ? [...new Set(incomingWords(trigger))] : ["phone", ...incomingWords(trigger)];
  const [given, setGiven] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [asking, setAsking] = useState(false);
  const [started, setStarted] = useState(false);
  const { error, busy, run } = useAction();
  const valueOf = (name: string) => given[name] ?? trigger.fields.find((f) => webhook && f.name.trim() === name)?.example ?? "";
  const data = () => Object.fromEntries(names.map((name) => [name, valueOf(name)]));
  useEffect(() => () => onMark([]), [onMark]);

  const test = () => run(async () => {
    setStarted(false);
    const r = await api<Result>("POST", "/workflows/test", { flow, data: data() });
    setResult(r);
    onMark([flow.boxes.find((b) => b.type === "trigger")!.id, ...r.steps.map((s) => s.boxId)]);
  });
  const takeLast = () => run(async () => {
    const sample = await api<Sample>("GET", `/workflows/${id}/sample`);
    if (!sample) throw new Error("Nothing has called the address yet.");
    setGiven(sample.data);
  });
  return (
    <section className="phone" aria-label="Test run">
      <header>
        <div><h2>Test run</h2><p>Nothing is really sent.</p></div>
        <IconButton label="Close test run" onClick={onClose}><X size={18} /></IconButton>
      </header>
      <form className="test-run" onSubmit={(e) => { e.preventDefault(); void test(); }}>
        {time ? <p className="hint">It starts by the clock, so there is nothing to fill in.</p> : names.length === 0 && <p className="hint">The Start box has no fields yet. Add there what the other program sends.</p>}
        {names.map((name) => <Field key={name} label={name}>{(fieldId) => <input id={fieldId} value={valueOf(name)} onChange={(e) => setGiven({ ...given, [name]: e.target.value })} />}</Field>)}
        <div className="row"><Button look="main" type="submit" busy={busy}>Test</Button>{webhook && <Button look="quiet" busy={busy} onClick={takeLast}>Use the last call</Button>}</div>
      </form>
      <div className="test-result" role="status">
        {error && <ErrorNote>{error}</ErrorNote>}
        {result && <><RunSteps steps={result.steps} onShow={onShow} />{result.error ? <p className="note note-error">It would stop here: {result.error}</p> : <p className="hint">{result.steps.length ? "The run would end here." : "No box would run."}</p>}</>}
        {started && <p className="note">Started for real. <Link to={`/automations/runs?workflow=${id}`}>See it in Run history</Link></p>}
        {result && !result.error && (webhook || time) && live && !started && <Button onClick={() => setAsking(true)}>Run it for real</Button>}
      </div>
      {asking && (
        <Confirm title="Run it for real?" action="Run it" onClose={() => setAsking(false)} onYes={() => void run(async () => { await api("POST", `/workflows/${id}/run`, { data: data() }); setStarted(true); })}>
          The messages, rows, alerts and calls of this run really go out{time ? ", to every row that fits. The next start by the clock stays as it is" : ""}.
        </Confirm>
      )}
    </section>
  );
}

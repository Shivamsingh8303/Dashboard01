import type { RunStep } from "./shared/api.ts";

/** What each box of a run did, one below the other as on a thread. */
export function RunSteps({ steps, onShow }: { steps: RunStep[]; onShow?: (boxId: string) => void }) {
  return (
    <ol className="run-steps">
      {steps.map((s, i) => (
        <li key={i}>
          {onShow ? <button type="button" className="link" onClick={() => onShow(s.boxId)}>{s.title}</button> : <strong>{s.title}</strong>}
          {s.text && <p>{s.text}</p>}
          {s.message && <p className="run-message">{s.message}</p>}
        </li>
      ))}
    </ol>
  );
}

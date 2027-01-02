import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { RunPage, RunStatus, WorkflowRow } from "../shared/api.ts";
import { api } from "../api.ts";
import { RunSteps } from "../RunSteps.tsx";
import { useMay } from "../session.ts";
import { Button, Choice, Confirm, Empty, ErrorNote, Loading, Pager, phoneText, useAction, useLoad, useRepeat, when } from "../ui.tsx";

const LOOKS: Record<RunStatus, [name: string, look: string]> = { waiting: ["Waiting", "badge-Warm"], running: ["Running", "badge-Cold"], done: ["Done", "badge-on"], failed: ["Failed", "badge-Stop"] };
export const RunBadge = ({ status }: { status: RunStatus }) => <span className={`badge ${LOOKS[status][1]}`}>{LOOKS[status][0]}</span>;

const STATUSES = ["all", "waiting", "failed"] as const;
const loadWorkflows = () => api<WorkflowRow[]>("GET", "/workflows");

export function RunsPage() {
  const change = useMay()("workflows", "change");
  const [query, setQuery] = useSearchParams();
  const workflow = query.get("workflow") ?? "", status = STATUSES.find((s) => s === query.get("status")) ?? "all";
  const [stopping, setStopping] = useState(false);
  const [page, setPage] = useState(0);
  const { data: workflows } = useLoad(loadWorkflows);
  const { data, error, reload } = useLoad(useCallback(() => api<RunPage>("GET", `/workflows/runs?${new URLSearchParams({ status, page: String(page), ...(workflow ? { workflow } : {}) })}`), [status, page, workflow]));
  const { error: failed, busy, run } = useAction();
  useRepeat(reload, 5);
  const show = (next: { workflow?: string; status?: string }) => {
    const all = { workflow, status, ...next };
    setPage(0);
    setQuery({ ...(all.workflow ? { workflow: all.workflow } : {}), ...(all.status === "all" ? {} : { status: all.status }) }, { replace: true });
  };
  const act = (path: string) => run(async () => { await api("POST", `/workflows/${path}`); await reload(); });
  return (
    <div className="page">
      <header className="page-head"><h1>Run history</h1></header>
      <div className="row filters">
        <Choice label="Which runs" value={status} options={[["all", "All"], ["waiting", "Waiting"], ["failed", "Failed"]]} onChange={(s) => show({ status: s })} />
        <select aria-label="Workflow" value={workflow} onChange={(e) => show({ workflow: e.target.value })}><option value="">All workflows</option>{workflows?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
        {change && status === "waiting" && workflow && data && data.items.length > 0 && <Button busy={busy} onClick={() => setStopping(true)}>Stop all that wait</Button>}
      </div>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {!data ? !error && <Loading /> : data.items.length === 0 ? (
        status !== "all" ? <p className="muted">{status === "failed" ? "No run failed." : "No run waits."}</p> : <Empty title="No runs yet"><p>Each time a workflow starts, it shows here with what every box did. Runs are kept for 90 days after they end.</p></Empty>
      ) : (
        <>
          <ul className="runs">{data.items.map((r) => (
            <li key={r.id}>
              <details>
                <summary>
                  <RunBadge status={r.status} />
                  <span><strong>{r.contact ? r.contact.name || phoneText(r.contact.phone) : r.data.name || r.data.phone || "No party"}</strong><small>{r.workflow.name}</small></span>
                  <time dateTime={r.at}>{when(r.at)}</time>
                  {r.error ? <span className="about bad small">{r.error}{r.nextTryAt && `. Tries again at ${when(r.nextTryAt)}`}</span> : r.nextTryAt && <span className="about small">Goes on at {when(r.nextTryAt)}</span>}
                </summary>
                <div className="run-more">
                  <section><h2>What it did</h2>{r.steps.length ? <RunSteps steps={r.steps} /> : <p className="muted">Nothing yet.</p>}</section>
                  <section><h2>What came in</h2>{Object.keys(r.data).length ? <dl>{Object.entries(r.data).map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value || <span className="muted">empty</span>}</dd></div>)}</dl> : <p className="muted">Nothing.</p>}</section>
                  <div className="row">
                    {change && r.status === "failed" && <Button look="main" busy={busy} onClick={() => act(`runs/${r.id}/retry`)}>Try again from where it stopped</Button>}
                    {change && r.status === "waiting" && <Button busy={busy} onClick={() => act(`runs/${r.id}/stop`)}>Stop this run</Button>}
                    {r.contact && <Link className="btn" to={`/chats/${r.contact.id}`}>Open the chat</Link>}
                    {r.workflow.id && <Link className="btn" to={`/automations/${r.workflow.id}`}>Open the workflow</Link>}
                  </div>
                </div>
              </details>
            </li>
          ))}</ul>
          <Pager page={page} more={data.more} onPage={setPage} back="Newer" next="Older" />
        </>
      )}
      {stopping && (
        <Confirm title="Stop all runs that wait?" action="Stop them" keep="Let them wait" danger onClose={() => setStopping(false)} onYes={() => void act(`${workflow}/stop`)}>
          Every waiting run of this workflow ends now, and its later messages do not go out. You find them under Failed.
        </Confirm>
      )}
    </div>
  );
}

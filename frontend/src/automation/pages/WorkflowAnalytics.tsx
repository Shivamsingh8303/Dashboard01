import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import type { WorkflowStats } from "../shared/api.ts";
import { api } from "../api.ts";
import { silk } from "../cloth.tsx";
import { DayChart } from "../DayChart.tsx";
import { ErrorNote, Loading, PeriodChoice, useLoad, type Period } from "../ui.tsx";
import { percent } from "./Campaigns.tsx";

const n = (value: number) => value.toLocaleString("en-IN");

export function WorkflowAnalyticsPage() {
  const [days, setDays] = useState<Period>("30");
  const { data, error, reload } = useLoad(useCallback(() => api<WorkflowStats>("GET", `/workflows/analytics?days=${days}`), [days]));
  const sent = data?.messages.sent ?? 0;
  return (
    <div className="page">
      <header className="page-head"><h1>Automation analytics</h1><PeriodChoice value={days} onChange={setDays} /></header>
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      {!data ? !error && <Loading /> : (
        <>
          <dl className="tiles">
            <div><dt>Runs</dt><dd>{n(data.runs)}</dd></div>
            <div><dt>Failed runs</dt><dd className={data.failed ? "bad" : ""}>{n(data.failed)}</dd></div>
            <div><dt>Templates sent</dt><dd>{n(sent)}</dd></div>
            <div><dt>Delivered</dt><dd>{n(data.messages.delivered)} <small className="muted">{percent(data.messages.delivered, sent)}</small></dd></div>
            <div><dt>Read</dt><dd>{n(data.messages.read)} <small className="muted">{percent(data.messages.read, sent)}</small></dd></div>
          </dl>
          <section className="card"><h2>Runs on each day</h2><DayChart days={data.days} unit={["run", "runs"]} colour={silk(3)} /></section>
          <section>
            <h2>By workflow</h2>
            {data.workflows.length === 0 ? <p className="muted">There is no workflow yet.</p> : (
              <div className="scroll"><table>
                <thead><tr><th>Workflow</th><th>State</th><th className="num">Runs</th><th className="num">Failed</th><th className="num">Templates sent</th></tr></thead>
                <tbody>{data.workflows.map((w) => (
                  <tr key={w.id}><td>{w.active === null ? <span className="muted">{w.name}</span> : <Link className="strong" to={`/automations/${w.id}`}>{w.name}</Link>}</td><td>{w.active !== null && <span className={`badge ${w.active ? "badge-on" : ""}`}>{w.active ? "On" : "Off"}</span>}</td>
                    <td className="num strong">{n(w.runs)}</td><td className="num">{w.failed ? <Link className="bad" to={`/automations/runs?workflow=${w.id}&status=failed`}>{n(w.failed)}</Link> : 0}</td><td className="num">{n(w.sent)}</td></tr>
                ))}</tbody>
              </table></div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

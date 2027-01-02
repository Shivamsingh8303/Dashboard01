import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import type { BotStats } from "../shared/api.ts";
import { api } from "../api.ts";
import { silk } from "../cloth.tsx";
import { DayChart } from "../DayChart.tsx";
import { ErrorNote, Loading, PeriodChoice, useLoad, type Period } from "../ui.tsx";

const n = (value: number) => value.toLocaleString("en-IN");

export function BotAnalyticsPage() {
  const [days, setDays] = useState<Period>("30");
  const { data, error, reload } = useLoad(useCallback(() => api<BotStats>("GET", `/bots/analytics?days=${days}`), [days]));
  return (
    <div className="page">
      <header className="page-head"><h1>Chatbot analytics</h1><PeriodChoice value={days} onChange={setDays} /></header>
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      {!data ? !error && <Loading /> : (
        <>
          <dl className="tiles">
            <div><dt>Replies sent by bots</dt><dd>{n(data.replies)}</dd></div>
            <div><dt>Parties answered</dt><dd>{n(data.people)}</dd></div>
            <div><dt>Could not be sent</dt><dd className={data.failed ? "bad" : ""}>{n(data.failed)}</dd></div>
          </dl>
          <section className="card"><h2>Replies on each day</h2><DayChart days={data.days} unit={["reply", "replies"]} colour={silk(1)} /></section>
          <div className="halves">
            <section>
              <h2>By chatbot</h2>
              {data.bots.length === 0 ? <p className="muted">There is no chatbot yet.</p> : (
                <div className="scroll"><table>
                  <thead><tr><th>Chatbot</th><th>State</th><th className="num">Replies</th><th className="num">Parties</th><th className="num">Failed</th></tr></thead>
                  <tbody>{data.bots.map((b) => (
                    <tr key={b.id}><td>{b.active === null ? <span className="muted">{b.name}</span> : <Link className="strong" to={`/bots/${b.id}`}>{b.name}</Link>}</td><td>{b.active !== null && <span className={`badge ${b.active ? "badge-on" : ""}`}>{b.active ? "On" : "Off"}</span>}</td>
                      <td className="num strong">{n(b.replies)}</td><td className="num">{n(b.people)}</td><td className="num">{n(b.failed)}</td></tr>
                  ))}</tbody>
                </table></div>
              )}
            </section>
            <section>
              <h2>Buttons tapped</h2>
              {data.taps.length === 0 ? <p className="muted">No button was tapped in this time.</p> : (
                <div className="scroll"><table>
                  <thead><tr><th>Button</th><th className="num">Taps</th><th className="num">Parties</th></tr></thead>
                  <tbody>{data.taps.map((t) => <tr key={t.text}><td>{t.text}</td><td className="num strong">{n(t.count)}</td><td className="num">{n(t.people)}</td></tr>)}</tbody>
                </table></div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

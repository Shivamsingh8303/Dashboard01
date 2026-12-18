import { useGet } from "../api.js";

export const Shade = ({ v, good = true }) => <td className={v ? (good ? "g" : "r") : ""}>{v}</td>;
export const State = ({ s }) => s.loading ? <div className="skel">Loading…</div> : s.error ? <div className="err">Could not load: {s.error}</div> : null;

export default function Dashboard() {
  const s = useGet("/summary");
  if (!s.data) return <State s={s} />;
  const { kpis: k, insights, ranking, stages } = s.data;
  const cards = [["Total Records", k.total], ["Total Machines", k.machines], ["Solved", k.solved], ["Escalated", k.escalated], ["Pending", k.pending], ["Avg Consumption", k.avgCons], ["Avg Time Delay (h)", k.avgDelay], ["Completion Rate", k.completion + "%"]];
  return (<>
    <h1>Water Consumption</h1><p className="sub">Welcome back · {k.total} records in view</p>
    <div className="kpis">{cards.map(([l, v]) => <div className="card kpi" key={l}><span>{l}</span><b>{typeof v === "number" ? v.toLocaleString() : v}</b></div>)}</div>
    <section className="card"><h3>AI Analytics</h3><div className="ins">{insights.map((i, n) => <div key={n} className={"in " + i.tone}>{i.text}</div>)}</div></section>
    <section className="card"><h3>Stage Summary</h3><div className="wrap"><table><thead><tr><th>Stage</th><th>Planned</th><th>Completed</th><th>Pending</th><th>Avg Delay (h)</th><th>On-Time %</th><th>Late %</th></tr></thead>
      <tbody>{stages.map((t) => <tr key={t.stage}><td>{t.name}</td><td>{t.planned}</td><td>{t.completed}</td><td>{t.pending}</td><td>{t.avgDelay}</td><Shade v={t.onTime + "%"} /><Shade v={t.late + "%"} good={false} /></tr>)}</tbody></table></div></section>
    <section className="card"><h3>Machine Performance Ranking</h3><div className="wrap"><table><thead><tr><th>Rank</th><th>Machine</th><th>Records</th><th>Avg Cons</th><th>Pending</th><th>Completion %</th><th>On-Time %</th><th>Late %</th></tr></thead>
      <tbody>{ranking.map((r, i) => <tr key={r.machine}><td>{i + 1}</td><td>{r.machine}</td><td>{r.records}</td><td>{r.avgCons}</td><td>{r.pending}</td><td>{r.completion}%</td><Shade v={r.onTime + "%"} /><Shade v={r.late + "%"} good={false} /></tr>)}</tbody></table></div></section>
  </>);
}

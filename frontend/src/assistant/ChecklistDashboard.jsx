import { CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import ChatChart from "./ChatChart";

const TONE = { green: ["success", CheckCircle2, "Green"], yellow: ["warning", AlertCircle, "Yellow"], red: ["danger", XCircle, "Red"] };

// Dashboard of the MIS checklist: cards, overdue by doer, score by month, oldest pending tasks.
export default function ChecklistDashboard({ t, dashboard: d, Table }) {
  const card = { minWidth: 0, padding: "9px 12px", border: `1px solid ${t.border}`, borderRadius: 8, background: t.card };
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(120px,1fr))", gap: 8 }}>
        {d.cards.map(({ label, value, tone }) => {
          const [color, Icon, name] = TONE[tone] || [];
          return (
            <div key={label} style={card}>
              <div style={{ fontSize: 12, color: t.sub }}>{label}</div>
              <div style={{ fontSize: 18, fontWeight: 700 }}>{value}</div>
              {Icon && <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}><Icon size={13} color={t[color]} aria-hidden="true" />{name}</div>}
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 11.5, color: t.sub }}>Green: 0% · Yellow: 0% to -10% · Red: below -10%</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 8, alignItems: "start" }}>
        {d.overdue.points.length > 0 && <ChatChart t={t} chart={d.overdue} />}
        {d.trends.filter((c) => c.points.length > 1).map((c) => <ChatChart key={c.metric} t={t} chart={c} />)}
      </div>
      {d.oldest.rows.length > 0 && <section style={{ minWidth: 0 }}><h5 style={{ margin: "6px 0 0", fontSize: 12.5, fontWeight: 600 }}>{d.oldest.title}</h5><Table t={t} table={d.oldest} /></section>}
    </>
  );
}

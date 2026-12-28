import { useState } from "react";
import { calm } from "../motion";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const FIRST = 10;

// One row per name. Bars start at zero: negative scores run left from it, positive values run right.
function Bars({ t, chart }) {
  const [all, setAll] = useState(false);
  const { points } = chart, shown = all ? points : points.slice(0, FIRST);
  const lo = Math.min(0, ...points.map((p) => p.v)), hi = Math.max(0, ...points.map((p) => p.v)), pos = (v) => ((v - lo) / (hi - lo)) * 100;
  return (
    <>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 38%) 1fr auto", columnGap: 8, rowGap: 2, alignItems: "center", fontSize: 12 }}>
        {shown.map((p, i) => (
          <div key={i} title={`${p.x}: ${p.s}`} style={{ display: "contents" }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: "24px" }}>{p.x}</span>
            <span aria-hidden="true" style={{ position: "relative", height: 14 }}>
              <span style={{ position: "absolute", top: -5, bottom: -5, left: `${pos(0)}%`, width: 1, background: t.border }} />
              <span className="lk-bar" style={{ transformOrigin: p.v < 0 ? "right" : "left", animationDelay: `${Math.min(i, 9) * 25}ms`, position: "absolute", top: 0, bottom: 0, left: `${pos(Math.min(0, p.v))}%`, width: `${pos(Math.abs(p.v) + lo)}%`, background: t.primary, borderRadius: p.v < 0 ? "4px 0 0 4px" : "0 4px 4px 0" }} />
            </span>
            <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{p.s}</span>
          </div>
        ))}
      </div>
      {points.length > FIRST && (
        <button onClick={() => setAll(!all)} aria-expanded={all} style={{ marginTop: 6, minHeight: 32, padding: "0 10px", border: `1px solid ${t.border}`, borderRadius: 8, background: "transparent", color: t.text, fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>
          {all ? `Show first ${FIRST}` : `Show all ${points.length}`}
        </button>
      )}
    </>
  );
}

function Tip({ t, active, payload, metric }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return <div style={{ padding: "6px 10px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 12 }}><b>{p.s}</b> <span style={{ color: t.sub }}>{metric} · {p.x}</span></div>;
}

export function Trend({ t, chart }) {
  const last = chart.points.length - 1;
  const dot = ({ cx, cy, index }) => (index === last ? <circle key={index} cx={cx} cy={cy} r={4} fill={t.primary} stroke={t.card} strokeWidth={2} /> : <g key={index} />);
  const label = ({ x, y, index }) => (index === last ? <text key={index} x={x + 9} y={y + 4} fontSize={12} fontWeight={600} fill={t.text}>{chart.points[last].s}</text> : null);
  return (
    <ResponsiveContainer width="100%" height={190}>
      <LineChart data={chart.points} margin={{ top: 10, right: 56, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={t.border} vertical={false} />
        <XAxis dataKey="x" stroke={t.sub} fontSize={11} tickLine={false} minTickGap={14} interval="preserveStartEnd" />
        <YAxis stroke={t.sub} fontSize={11} tickLine={false} axisLine={false} width={36} domain={["auto", "auto"]} />
        <Tooltip content={<Tip t={t} metric={chart.metric} />} cursor={{ stroke: t.sub, strokeWidth: 1 }} />
        <Line dataKey="v" type="linear" stroke={t.primary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dot={dot} activeDot={{ r: 5, stroke: t.card, strokeWidth: 2 }} label={label} isAnimationActive={!calm()} animationDuration={600} animationEasing="ease-out" />
      </LineChart>
    </ResponsiveContainer>
  );
}

export default function ChatChart({ t, chart }) {
  return (
    <figure style={{ margin: "6px 0 0", padding: "10px 12px", border: `1px solid ${t.border}`, borderRadius: 8, background: t.card, whiteSpace: "normal" }}>
      <figcaption style={{ marginBottom: 6, fontSize: 12.5, fontWeight: 600 }}>
        {chart.title}
        {chart.metric === "Score" && <span style={{ color: t.sub, fontWeight: 400 }}> · {chart.type === "line" ? "higher is better, 0 is the normal best" : "closer to 0 is better"}</span>}
      </figcaption>
      {chart.type === "line" ? <Trend t={t} chart={chart} /> : <Bars t={t} chart={chart} />}
    </figure>
  );
}

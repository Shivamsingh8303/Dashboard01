// Employee Performance -> a doer's row opened: the work sheet by sheet, like the TASK COUNT tab of the doer's own
// sheet, for the dates chosen on the dashboard. Data: POST /getDoerReport (read-only).
import { useEffect, useRef, useState } from "react";
import { Bones } from "./motion";
import { ExtLink, useBoxWidth } from "./DepartmentSystems";

const COLUMNS = [["planned", "Total Activities (Planned)"], ["actual", "Activities done (Actual)"], ["late", "Late done"], ["onTime", "Done on time"], ["pending", "Pending"]];
const num = (n) => Math.round(n * 100) / 100;
const day = (d) => (d ? d.split("-").reverse().join("/") : "");

// `row` is the doer's line of the table above; `scoreCell(score)` gives its colours.
export default function DoerReport({ row, from, to, api, t, scoreCell }) {
  const [state, setState] = useState({}), [all, setAll] = useState(false), box = useRef(null), asked = useRef(0);
  const width = useBoxWidth(box);
  const load = () => {
    const n = ++asked.current; // only the last question counts, when the dates change quickly
    setState((s) => ({ data: s.data, busy: true }));
    api("getDoerReport", { name: row.name, from, to }).then((r) => { if (n === asked.current) setState(r?.ok ? { data: r } : { error: r?.error || "Could not load the report." }); });
  };
  useEffect(() => { load(); return () => { asked.current++; }; }, [row.name, from, to]);

  const { data, busy, error } = state;
  const worked = (s) => s.broken || COLUMNS.some(([k]) => s[k]);
  const idle = data ? data.sheets.filter((s) => !worked(s)).length : 0, list = data ? data.sheets.filter((s) => all || worked(s)) : [];
  const differs = data && !busy && COLUMNS.some(([k]) => Math.abs(data.total[k] - row[k]) > 0.01);
  const cell = { padding: "9px 12px", borderTop: `1px solid ${t.border}`, whiteSpace: "nowrap", fontSize: 12.5 }, right = { ...cell, textAlign: "right" };
  const head = { ...cell, borderTop: "none", fontSize: 11.5, fontWeight: 700, color: t.header, background: t.hover };
  const sticky = { position: "sticky", left: 0, zIndex: 1, background: t.card, boxShadow: `1px 0 0 ${t.border}` };
  const line = (s, name, bold) => <>
    <td style={{ ...cell, ...sticky, fontWeight: 600, ...(bold && { background: t.hover }) }}><div style={{ width: "max-content", maxWidth: "min(38vw, 340px)", whiteSpace: "normal", overflowWrap: "anywhere" }}>{name}</div></td>
    {COLUMNS.map(([k]) => <td key={k} style={{ ...right, fontWeight: bold ? 700 : 400, ...(k === "pending" && s[k] > 0 && { color: t.danger, fontWeight: 600 }) }}>{num(s[k])}</td>)}
    <td style={{ ...right, fontWeight: 600, ...(s.score != null && scoreCell(s.score)) }}>{s.score == null ? "–" : s.score.toFixed(2)}</td>
  </>;
  const link = { background: "none", border: "none", padding: "8px 2px", color: t.primary, fontWeight: 600, fontSize: 13, fontFamily: "inherit", cursor: "pointer" };

  return (
    <div ref={box} aria-busy={!!busy} style={{ position: "sticky", left: 0, width: width ? `${width}px` : "100%", maxWidth: "100%", boxSizing: "border-box", padding: "12px 14px 16px", background: t.bg, borderTop: `1px solid ${t.border}`, color: t.text }}>
      {!data && !error && <Bones label="Reading the doer's sheet…" />}
      {error && <div role="alert" style={{ fontSize: 13, color: t.danger }}>{error} <button onClick={load} style={link}>Try again</button></div>}
      {data && <>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "baseline", margin: "0 2px 10px", fontSize: 13.5, fontWeight: 600 }}>
          <span>{row.name}: work by sheet</span>
          {from && <span style={{ fontWeight: 400, color: t.sub, fontSize: 12.5 }}>{day(from)} to {day(to)}</span>}
          {(busy || data.stale) && <span role="status" style={{ fontWeight: 400, color: t.sub, fontSize: 12.5 }}>{busy ? "Updating…" : "Showing saved data (could not refresh)"}</span>}
          <span style={{ marginLeft: "auto", fontSize: 13 }}><ExtLink href={data.url} t={t}>Open the doer's sheet</ExtLink></span>
        </div>
        <div className="lk-scroll lk-systems" style={{ overflowX: "auto", border: `1px solid ${t.border}`, borderRadius: 10, background: t.card, opacity: busy ? 0.6 : 1 }}>
          <style>{`.lk-scroll.lk-systems{margin:0!important;padding:0!important}.lk-systems thead th.lk-corner{z-index:21!important}`}</style>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
            <thead><tr>
              <th className="lk-corner" style={{ ...head, ...sticky, background: t.hover, zIndex: 2, textAlign: "left" }}>Sheet Name</th>
              {COLUMNS.map(([k, label]) => <th key={k} style={{ ...head, textAlign: "right" }}>{label}</th>)}
              <th style={{ ...head, textAlign: "right" }}>Score</th><th style={{ ...head, textAlign: "left" }}>Remark</th>
            </tr></thead>
            <tbody>
              {!list.length && <tr><td colSpan={8} style={{ ...cell, borderTop: "none", color: t.sub }}>No work in these dates.</td></tr>}
              {list.map((s, i) => <tr key={i} style={worked(s) ? undefined : { color: t.sub }}>
                {line(s, s.name || "(no name in the sheet)")}
                <td style={{ ...cell, color: s.broken ? t.danger : t.sub }}>{s.broken ? "The doer's sheet has an error here" : s.pending > 0 ? `Pending ${num(s.pending)} From-${s.name}` : "–"}</td>
              </tr>)}
              {list.length > 0 && <tr>{line(data.total, "Total", true)}<td style={cell} /></tr>}
            </tbody>
          </table>
        </div>
        {idle > 0 && <button onClick={() => setAll(!all)} aria-expanded={all} style={link}>{all ? "Hide the sheets without work" : `Show ${idle} more ${idle === 1 ? "sheet" : "sheets"} without work`}</button>}
        {differs && <div style={{ fontSize: 12.5, color: t.sub, margin: "8px 2px 0", lineHeight: 1.5 }}>
          This total is not the same as the row above (Planned {num(row.planned)}, Pending {num(row.pending)}). The row above comes from the Scoring Master sheet at the last sync; this table comes from the doer's own sheet as it is now.
        </div>}
      </>}
    </div>
  );
}

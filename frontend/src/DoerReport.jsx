// Employee Performance -> a doer's row opened: the work sheet by sheet, like the TASK COUNT tab of the doer's own
// sheet, for the dates chosen on the dashboard. Data: POST /getDoerReport (read-only).
import { useEffect, useRef, useState } from "react";
import { ExtLink } from "./DepartmentSystems";
import { ScoreChip } from "./score/parts";
import { Button, EmptyState, ErrorState, Skeleton } from "./ui/kit";

const COLUMNS = [["planned", "Total Activities (Planned)"], ["actual", "Activities done (Actual)"], ["late", "Late done"], ["onTime", "Done on time"], ["pending", "Pending"]];
const num = (n) => Math.round(n * 100) / 100;
const day = (d) => (d ? d.split("-").reverse().join("/") : "");

// `row` is the doer's line of the table.
export default function DoerReport({ row, from, to, api }) {
  const [state, setState] = useState({}), [all, setAll] = useState(false), asked = useRef(0);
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
  const cells = (s) => <>{COLUMNS.map(([k]) => <td key={k} className={`right${k === "pending" && s[k] > 0 ? " bad" : ""}`}>{num(s[k])}</td>)}<td className="right"><ScoreChip value={s.score} /></td></>;

  return (
    <div aria-busy={!!busy} className="sc-stack">
      {!data && !error && <Skeleton cards={0} label="Reading the doer’s sheet…" />}
      {error && <ErrorState title="The report could not be loaded" text={error} onRetry={load} />}
      {data && <>
        <p className="sc-note">{from && `${day(from)} to ${day(to)}. `}{(busy || data.stale) && <span role="status">{busy ? "Updating… " : "Showing saved data, it could not be refreshed. "}</span>}<ExtLink href={data.url}>Open the doer’s sheet</ExtLink></p>
        {!list.length ? <EmptyState title="No work in these dates" /> : <div className="ui-card ui-table keep"><div className="ui-table-scroll" tabIndex={0} role="region" aria-label={`Work of ${row.name} by sheet`}><table>
          <thead><tr><th scope="col">Sheet</th>{COLUMNS.map(([k, label]) => <th key={k} scope="col" className="right">{label}</th>)}<th scope="col" className="right">Score</th><th scope="col">Remark</th></tr></thead>
          <tbody>
            {list.map((s, i) => <tr key={i}><td><div className="ui-wrap">{s.name || "(no name in the sheet)"}</div></td>{cells(s)}<td className={s.broken ? "bad" : ""}>{s.broken ? "The doer’s sheet has an error here" : s.pending > 0 ? `Pending ${num(s.pending)} From-${s.name}` : "–"}</td></tr>)}
            <tr className="total"><td>Total</td>{cells(data.total)}<td /></tr>
          </tbody>
        </table></div></div>}
        {idle > 0 && <div><Button onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Hide the sheets without work" : `Show ${idle} more ${idle === 1 ? "sheet" : "sheets"} without work`}</Button></div>}
        {differs && <p className="sc-note">This total is not the same as in the employee table (Planned {num(row.planned)}, Pending {num(row.pending)}). The table comes from the Scoring Master sheet at the last sync; this report comes from the doer’s own sheet as it is now.</p>}
      </>}
    </div>
  );
}

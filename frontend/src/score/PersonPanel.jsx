// One person opened: how much was on time, how the score is made, and what it would be without late work.
import { CircleHelp, ExternalLink, ListTodo, Table2, X } from "lucide-react";
import { doerLink } from "../doerLinks";
import { IconButton, Ring } from "../ui/kit";
import { Avatar, Open, number, two } from "./parts";
import { credits, ifNothingLate, shares } from "./scoreMath";

const some = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

export default function PersonPanel({ row, onClose, onReport, onWhy, onTasks }) {
  const part = shares(row), link = row.link || doerLink(row.name), best = ifNothingLate(row), on = Math.round(part.ontime);
  return (
    <div className="sc-panel-in">
      <div className="sc-who"><Avatar name={row.name} size="big" /><div><h2>{row.name}</h2><p>{[row.dept, row.active].filter(Boolean).join(", ")}</p></div>{onClose && <IconButton label="Close the details" icon={X} onClick={onClose} />}</div>
      {!row.planned ? <p className="sc-note">No work is planned in these dates, so there is no score.</p> : <>
        <div className="sc-ring"><span className="sc-dial"><Ring share={part.ontime} size={124} width={13} /><b>{on}%</b></span><div><strong>{two(row.score)}</strong><span>{on}% on time</span><small>Score, 0 is the best</small></div></div>
        <dl className="sc-three">{[["On time", row.onTime, "ontime"], ["Late", row.late, "late"], ["Pending", row.pending, "pending"]].map(([k, v, c]) => <div key={k} className={c}><dt>{k}</dt><dd>{number(v)}</dd></div>)}</dl>
        <h3>How the score is made</h3>
        <p className="sc-note">On-time work gets full credit, late work gets half, and pending work gets none. That is {some(credits(row))} credits out of {some(row.planned)} planned.</p>
        <div className="sc-if"><strong>{row.late ? "If nothing had been late" : "Nothing was late"}</strong><p>{row.late ? `The score would be ${two(best)} instead of ${two(row.score)}.` : row.pending > 0 ? "Only the pending work keeps the score below 0." : "All planned work was done on time."}</p></div>
      </>}
      <div className="sc-opens">
        {onReport && <Open onClick={() => onReport(row)}><Table2 size={17} aria-hidden="true" />Work sheet by sheet</Open>}
        {onWhy && row.planned > 0 && <Open onClick={() => onWhy(row)}><CircleHelp size={17} aria-hidden="true" />Which work lost points</Open>}
        {onTasks && row.planned > 0 && <Open onClick={() => onTasks(row)}><ListTodo size={17} aria-hidden="true" />Pending tasks</Open>}
        {link && <a className="sc-open" href={link} target="_blank" rel="noopener noreferrer"><span><ExternalLink size={17} aria-hidden="true" />Open the employee’s sheet</span></a>}
      </div>
    </div>
  );
}

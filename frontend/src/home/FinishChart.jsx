// "Who finishes on time": one bar per person, split into on time, late and pending. The pills change the order.
import { useMemo, useState } from "react";
import { SlideRows } from "../motion";
import { Chip, FilterPills } from "../ui/kit";
import { scoreTone, shares } from "../score/scoreMath";

const FIRST = 8, ORDERS = { best: (a, b) => b.score - a.score, late: (a, b) => b.late / b.planned - a.late / a.planned, planned: (a, b) => b.planned - a.planned };
const PARTS = [["ontime", "On time"], ["late", "Late"], ["pending", "Pending"]], number = (n) => n.toLocaleString("en-US");

export default function FinishChart({ people, where, wait, onPerson }) {
  const [order, setOrder] = useState("best"), [all, setAll] = useState(false);
  const list = useMemo(() => people.filter((p) => p.planned > 0).sort((a, b) => ORDERS[order](a, b) || a.name.localeCompare(b.name)), [people, order]);
  const shown = all ? list : list.slice(0, FIRST);
  return (
    <section className="hm-card hm-finish" aria-labelledby="hm-finish">
      <div className="hm-finish-head">
        <div><h2 id="hm-finish">Who finishes on time{where && ` in ${where}`}</h2><p>Share of each person’s planned work.{!wait && list.length > 0 && ` Showing ${shown.length} of ${list.length} ${list.length === 1 ? "employee" : "employees"}.`}</p></div>
        <FilterPills label="Order of the chart" value={order} onChange={setOrder} options={[["best", "Best score"], ["late", "Most late"], ["planned", "Most planned"]]} />
      </div>
      <p className="hm-legend" aria-hidden="true">{PARTS.map(([k, t]) => <span key={k}><i className={k} />{t}</span>)}</p>
      {wait ? <div aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} className="hm-bone" style={{ height: 22, margin: "14px 0" }} />)}</div>
        : !list.length ? <p className="hm-empty">Nobody has planned work for this choice yet.</p>
          : <SlideRows as="ol" className="hm-finish-list" order={shown.map((p) => p.name).join("|")}>{shown.map((p, i) => {
            const part = shares(p), words = PARTS.map(([k, t]) => `${t} ${part[k].toFixed(1)}%`).join(", ");
            return <li key={p.name} data-slide={p.name} style={{ "--n": Math.min(i, 10) }}><button type="button" onClick={() => onPerson(p)} title={`${p.name}: ${words}. ${number(p.planned)} planned.`} aria-label={`${p.name}. Score ${p.score.toFixed(2)}. ${words}. ${number(p.planned)} planned.`}>
              <span className="hm-finish-name">{p.name}</span>
              <span className="hm-stack">{PARTS.map(([k]) => part[k] > 0 && <i key={k} className={k} style={{ flexGrow: part[k] }} />)}</span>
              <Chip tone={scoreTone(p.score)}>{p.score.toFixed(2)}</Chip>
            </button></li>;
          })}</SlideRows>}
      {list.length > FIRST && !wait && <button type="button" className="hm-retry" onClick={() => setAll(!all)} aria-expanded={all}>{all ? `Show only ${FIRST}` : `Show all ${list.length}`}</button>}
    </section>
  );
}

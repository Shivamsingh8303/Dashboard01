// The first page after the login: what needs attention, and every page in one click.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CircleAlert, RefreshCw } from "lucide-react";
import { allSystems, loadSystems } from "../DepartmentSystems";
import { CountUp, calm } from "../motion";
import { PAGE_COLOURS } from "../ui/tokens";
import { Crown, FabricSteps, HeroArt, Ring } from "./HomeArt";
import FinishChart from "./FinishChart";
import { findPages, homeNumbers } from "./homeData";
import "./home.css";

const TONES = ["score", "fms", "home", "correction", "connectors"].map((k) => PAGE_COLOURS[k]), toneOf = (name) => TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % TONES.length];
const Face = ({ name }) => <span className="hm-face" style={{ background: toneOf(name) }} aria-hidden="true">{name.charAt(0).toUpperCase()}</span>;
const score = (n) => (n == null ? "–" : n.toFixed(2)), number = (n) => n.toLocaleString("en-US");

// Loops stand still while their part of the page cannot be seen.
function useLoops() {
  const box = useRef(null);
  useEffect(() => {
    const parts = [...box.current.querySelectorAll(".hm-loop")], look = () => box.current?.classList.toggle("hm-hidden", document.hidden);
    const eye = new IntersectionObserver((list) => list.forEach((e) => e.target.classList.toggle("hm-off", !e.isIntersecting)));
    parts.forEach((p) => eye.observe(p)); document.addEventListener("visibilitychange", look);
    return () => { eye.disconnect(); document.removeEventListener("visibilitychange", look); };
  }, []);
  return box;
}
const tilt = {
  onPointerMove: (e) => {
    if (e.pointerType !== "mouse" || calm()) return;
    const r = e.currentTarget.getBoundingClientRect(), s = e.currentTarget.style;
    s.setProperty("--ry", `${(((e.clientX - r.left) / r.width - .5) * 6).toFixed(1)}deg`); s.setProperty("--rx", `${((.5 - (e.clientY - r.top) / r.height) * 6).toFixed(1)}deg`);
  },
  onPointerLeave: (e) => { e.currentTarget.style.removeProperty("--rx"); e.currentTarget.style.removeProperty("--ry"); },
};
// A real link: a normal click stays inside the dashboard, Ctrl or the middle button opens a new tab.
const Go = ({ href, onOpen, ...p }) => (href ? <a {...p} href={href} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); onOpen(); }} /> : <button type="button" {...p} onClick={onOpen} />);

export default function Home({ user, see, dark, hasScores, loading, error, onRetry, kpis, people, all, depts, setDepts, options, dates, dated, moreFilters, clearFilters, syncText, pages, q, setQ, links, onPerson, api, openSystem }) {
  const box = useLoops(), name = user.fullName || user.username, list = useRef(null), [group, setGroup] = useState("All");
  const d = useMemo(() => homeNumbers({ kpis, people, depts, see }), [kpis, people, depts, see]);
  const groups = ["All", ...["Performance", "Work", "Admin"].filter((g) => pages.some((p) => p.group === g))], shown = findPages(pages, group, q), wait = hasScores && loading, team = see.scope !== "own",  numbers = hasScores && !loading && !error;
  const facts = useMemo(() => ({ depts: new Set(all.map((p) => p.dept.toUpperCase()).filter(Boolean)).size, people: all.length }), [all]);
  const words = ["Welcome", "back,", ...name.split(/\s+/)], put = d.mill ? "" : d.own ? "Your " : `${d.where} `, inside = d.mill ? "" : d.own ? "" : ` in ${d.where}`;
  const scrollToPages = () => { list.current.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" }); list.current.focus({ preventScroll: true }); };
  const cards = [
    { k: "score", label: d.mill || d.own ? (d.own ? "Your average score" : "Average score") : `${put}average score`, value: score(d.score), colour: "blue", note: "0 is the best score", art: <Ring half value={d.score == null ? 0 : Math.max(0, Math.min(100, 100 + d.score))} colour="var(--blue)" /> },
    { k: "done", label: "Completion", value: d.completion == null ? "–" : `${d.completion.toFixed(1)}%`, colour: "good", note: `${number(d.records)} activity records`, art: <Ring value={d.completion || 0} colour="var(--good)" /> },
    { k: "pending", label: "Pending", value: number(d.pending), colour: d.pending ? "bad" : "good", note: !d.pending ? "Nothing is waiting" : d.own || people.length < 2 || !d.top ? (dated ? "In the chosen dates" : "Up to today") : `${d.share}% ${d.share === 1 ? "is" : "are"} with ${d.top.name}`, art: <Ring value={d.pending ? (people.length < 2 ? 100 : d.share) : 0} colour={d.pending ? "var(--bad)" : "var(--good)"} /> },
    { k: "people", label: "Employees", value: number(d.people), colour: "ink", note: d.own ? "Linked to your login" : d.mill ? "In all departments" : `In ${d.where}`, art: <span className="hm-faces">{d.faces.map((n) => <Face key={n} name={n} />)}</span> },
  ];

  return (
    <div className={`hm${dark ? " dark" : ""}`} ref={box}>
      <section className="hm-hero hm-loop" aria-labelledby="hm-title">
        <HeroArt />
        <div className="hm-hello">
          <p className="hm-firm">Bhaskar Silk Mills Pvt. Ltd., Surat</p>
          <p className="hm-date">{new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(/^(\w+) /, "$1, ")}</p>
          <h1 id="hm-title" aria-label={words.join(" ")}>{words.map((w, i) => <span key={i} aria-hidden="true" style={{ "--n": i }}>{w}{i === 1 ? <br /> : " "}</span>)}</h1>
          {wait ? <p className="hm-say"><i className="hm-bone light" style={{ width: "88%" }} /><i className="hm-bone light" style={{ width: "54%" }} /></p>
            : <p className="hm-say" aria-live="polite">{numbers ? d.sentence : error && hasScores ? "The scores could not be loaded." : "Open one of your pages below."}</p>}
          <div className="hm-do">
            {hasScores && <Go className="hm-white" href={links.pending.href} onOpen={links.pending.open}>See pending work</Go>}
            <button type="button" className="hm-line-btn" onClick={scrollToPages}>Open a page</button>
          </div>
          {hasScores && <div className="hm-pick" role="group" aria-label="Filters">
            {see.scope === "all" && <select className="hm-line-btn" aria-label="Department" value={depts.length > 1 ? "many" : depts[0] || ""} onChange={(e) => setDepts(e.target.value ? [e.target.value] : [])}>
              <option value="">All departments</option>{depts.length > 1 && <option value="many" disabled>{depts.length} departments</option>}{options.map((o) => <option key={o}>{o}</option>)}
            </select>}
            {dates}
          </div>}
        </div>
      </section>

      {hasScores && (error ? <div className="hm-card hm-error hm-over" role="alert"><CircleAlert size={22} aria-hidden="true" /><span><strong>The scores could not be loaded.</strong> Check the internet connection, then try again.</span><button type="button" className="hm-retry" onClick={onRetry}><RefreshCw size={15} aria-hidden="true" /> Try again</button></div>
        : <div className="hm-numbers hm-over" aria-busy={wait || undefined}>{wait ? cards.map((c, i) => <div key={c.k} className="hm-card hm-number" style={{ "--n": i }}><i className="hm-bone" style={{ width: "60%" }} /><i className="hm-bone big" /><i className="hm-bone" style={{ width: "75%" }} />{!i && <span className="hm-sr" role="status">Loading the scores…</span>}</div>)
          : cards.map((c, i) => <Go key={c.k} className="hm-card hm-number hm-lift" style={{ "--n": i }} href={links[c.k].href} onOpen={links[c.k].open} {...tilt}><span>{c.label}</span><span className="hm-big"><b className={c.colour}><CountUp value={c.value} /></b>{c.art}</span><small>{c.note}</small></Go>)}</div>)}
      {hasScores && !error && <p className="hm-sync">{syncText}{moreFilters && <> <span className="hm-filters">The filters of Employee Performance are also ON here. <button type="button" onClick={clearFilters}>Clear them</button></span></>}</p>}

      <div className={`hm-two${team && (numbers || wait) ? "" : " one"}`}>
        <section aria-labelledby="hm-open">
          <div className="hm-head"><h2 id="hm-open" ref={list} tabIndex={-1}>Open a page</h2>
            <div role="group" aria-label="Show pages of">{groups.map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>{g}</button>)}</div></div>
          <div className="hm-pages" key={group}>{shown.map((p, i) => (
            <Go key={p.id} href={p.href} onOpen={p.open} className={`hm-page hm-lift${p.wide ? " wide" : ""}`} style={{ "--n": i, "--c": p.colour }} {...tilt}>
              <p.icon className="hm-ghost" size={62} strokeWidth={1.8} aria-hidden="true" /><span className="hm-tile"><p.icon size={17} aria-hidden="true" /></span>
              <strong>{p.label}<ArrowRight size={15} aria-hidden="true" /></strong><small>{p.text}</small>
            </Go>
          ))}</div>
          <Systems q={q} api={api} open={openSystem} none={!shown.length} clear={() => { setQ(""); setGroup("All"); }} />
        </section>

        {team && (numbers || wait) && <aside aria-label="People">
          <section className="hm-card hm-side"><h2>Most pending{inside}</h2>
            {wait ? <Bars /> : d.waiting.length ? <ol className="hm-bars">{d.waiting.map((p, i) => { const red = !i && d.farAhead; return <li key={p.name} style={{ "--n": i }} className={red ? "red" : ""}><button type="button" onClick={() => onPerson(p)} title={`Pending tasks of ${p.name}`}><span>{red && <i aria-hidden="true" />}{p.name}{red && <span className="hm-sr"> (far above the others)</span>}</span><b>{number(p.pending)}</b></button><div><i style={{ width: `${Math.max(2, (p.pending / d.waiting[0].pending) * 100)}%` }} /></div></li>; })}</ol>
              : <p className="hm-empty">No pending work right now.</p>}</section>
          <section className="hm-card hm-side hm-loop"><h2>Best scores{inside}</h2>
            {wait ? <Bars /> : d.best.length ? <ol className="hm-podium">{d.best.map((p, i) => <li key={p.name} className={`p${i + 1}`}>{!i && <Crown />}<Face name={p.name} /><strong title={p.name}>{p.name}</strong><em>{score(p.score)}</em><div><span>{i + 1}</span></div></li>)}</ol>
              : <p className="hm-empty">Nobody has planned work for this choice yet.</p>}</section>
        </aside>}
      </div>

      {team && (numbers || wait) && <FinishChart people={people} where={d.mill ? "" : d.where} wait={wait} onPerson={onPerson} />}

      <section className="hm-card hm-mill hm-loop" aria-labelledby="hm-mill">
        <h2 id="hm-mill">From grey fabric to finished cloth</h2>
        <p>Bhaskar Silk Mills does fabric job work in Surat. Parties send grey fabric, and the mill bleaches, dyes, prints and finishes it.</p>
        <FabricSteps />
        <dl><div><dd>2004</dd><dt>Company started</dt></div>
          {numbers && see.scope === "all" && all.length > 0 && <><div><dd><CountUp value={facts.depts} /></dd><dt>Departments on this dashboard</dt></div><div><dd><CountUp value={facts.people} /></dd><dt>Employees scored</dt></div></>}</dl>
      </section>
      <footer className="hm-foot"><span>Plot No. 21, Block No. 296, Kadodara Bardoli Road, Tantithaiya, Palsana, Surat 394327</span><span>Made by Shivam Sengar</span></footer>
    </div>
  );
}
const Bars = () => <div aria-hidden="true">{[90, 62, 48, 40].map((w) => <i key={w} className="hm-bone" style={{ width: `${w}%`, height: 16, margin: "14px 0" }} />)}</div>;

// The search also finds systems of All Systems that are ON for this person.
function Systems({ q, api, open, none, clear }) {
  const [list, setList] = useState([]), find = q.trim().toLowerCase(), on = find.length > 1;
  useEffect(() => { if (!on) return; let here = true; loadSystems(api).then((r) => here && setList(allSystems(r.groups).filter((s) => s.permissions?.length && s.fileUrl)), () => {}); return () => { here = false; }; }, [on]);
  const found = on ? list.filter((s) => `${s.name} ${s.department}`.toLowerCase().includes(find)).slice(0, 8) : [];
  return <>
    {found.length > 0 && <div className="hm-found"><h3>Systems</h3>{found.map((s) => <button key={`${s.name}|${s.fileUrl}`} type="button" onClick={() => open(s)}><span>{s.name}<small>{s.department}</small></span><ArrowRight size={15} aria-hidden="true" /></button>)}</div>}
    {none && !found.length && <div className="hm-card hm-none" role="status"><strong>No page matches{q.trim() ? ` “${q.trim()}”` : ""}</strong><span>Try another word, or show all pages.</span><button type="button" className="hm-retry" onClick={clear}>Show all pages</button></div>}
  </>;
}

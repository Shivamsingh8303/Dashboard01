import { useEffect, useRef, useState } from "react";
import { Avatar, Btn, Changes, Empty, Find, Load, timeText, useAdmin, useLoad } from "./kit";

const WORDS = { canWork: "can work in systems", fullName: "name", dept: "department", scope: "scores", perms: "permissions", data: "scores", rollout: "rollout date", colour: "colour" };
export const Entries = ({ list }) => (
  <ul className="ad-log">{list.map((e) => (
    <li key={e.id}><Avatar name={e.by} size={34} /><div><strong>{e.by}</strong> · {e.action}: <strong>{e.target}</strong> <br /><time dateTime={String(e.at)}>{timeText(e.at)}</time>
      {e.changes?.length > 0 && <Changes list={e.changes.map((c) => ({ ...c, field: WORDS[c.field] || c.field }))} />}</div></li>
  ))}</ul>
);
export default function ActivityLog() {
  const { api, say } = useAdmin(), [typed, setTyped] = useState(""), [q, setQ] = useState(""), first = useLoad("access/activity", { q, limit: 30 }), [older, setOlder] = useState([]), [more, setMore] = useState(false), [busy, setBusy] = useState(false), at = useRef(q);
  useEffect(() => { const x = setTimeout(() => setQ(typed.trim()), 350); return () => clearTimeout(x); }, [typed]);
  useEffect(() => { at.current = q; setOlder([]); setMore(!!first.data?.more); }, [first.data, q]);
  const next = async () => {
    setBusy(true);
    const r = await api("access/activity", { q, limit: 30, before: [...first.data.entries, ...older].at(-1).at });
    setBusy(false);
    if (!r.ok) return say(r.error, true);
    if (at.current === q) { setOlder([...older, ...r.entries]); setMore(r.more); }
  };
  return (
    <div className="ad-page">
      <div className="ad-bar"><Find value={typed} onChange={setTyped} label="Search a person, system or change" /><span className="ad-note">Entries cannot be changed or deleted here.</span></div>
      <Load of={first} what="the Activity Log">{(d) => (d.entries.length ? <section className="ad-card lk-enter"><Entries list={[...d.entries, ...older]} /></section> : <Empty title={q ? "Nothing found" : "Nothing has been changed yet"}>{q && <Btn onClick={() => setTyped("")}>Clear the search</Btn>}</Empty>)}</Load>
      {more && <div><Btn busy={busy} onClick={next}>Show older entries</Btn></div>}
    </div>
  );
}

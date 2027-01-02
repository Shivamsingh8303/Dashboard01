import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Pencil, Plus, Power } from "lucide-react";
import { Btn, Empty, Field, Find, Icon, IconBtn, Load, Pick, Pill, Sheet, statusTone, useAdmin, useLoad } from "./kit";
import { STATUSES } from "./rules";

const SYSTEM_ICONS = ["Layers", "ClipboardCheck", "Workflow", "Gauge", "FileText", "Package", "Truck", "Factory", "Wrench", "Calculator", "ShoppingCart", "Headphones", "Users", "Bot", "Star"], KINDS = ["Checklist", "FMS", "PMS", "Other"], STEP = 30;

export default function SystemsPage() {
  const all = useLoad("access/systems"), { api, say, path, go, depts } = useAdmin(), from = new URLSearchParams(path);
  const [q, setQ] = useState(""), [status, setStatus] = useState(from.get("status") || ""), [dept, setDept] = useState(""), [open, setOpen] = useState(from.get("new") ? { system: null } : null), [many, setMany] = useState(STEP), [busy, setBusy] = useState("");
  useEffect(() => { setMany(STEP); }, [q, status, dept]);
  const list = all.data?.systems || [], names = useMemo(() => [...new Set(list.flatMap((s) => s.depts || []))].sort(), [list]);
  const shown = list.filter((s) => (!status || s.status === status) && (!dept || s.depts?.includes(dept)) && `${s.name} ${s.step || ""} ${s.owner || ""}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const close = () => { setOpen(null); if (path === "new=1") go("a-systems", "", true); };
  const turn = async (s) => {
    const next = s.status === "Inactive" ? "Live" : "Inactive";
    if (next === "Inactive" && !window.confirm(`Deactivate ${s.name}?\n\nIt closes for everybody at once. The access of each person is kept for later.`)) return;
    setBusy(s._id);
    const r = await api("access/saveSystem", { ...s, id: s._id, status: next });
    setBusy(""); say(r.ok ? `${s.name} is now ${next}` : r.error || "It was not saved.", !r.ok); if (r.ok) all.reload();
  };
  return (
    <div className="ad-page">
      <div className="ad-bar"><Find value={q} onChange={setQ} label="Search system or owner" /><Pick label="Status" value={status} onChange={setStatus} options={[["", "All statuses"], ...STATUSES]} /><Pick label="Department" value={dept} onChange={setDept} options={[["", "All departments"], ...names]} /><span className="ad-gap" /><Btn look="main" icon={Plus} onClick={() => setOpen({ system: null })}>Add system</Btn></div>
      <p className="ad-note">Systems of the System Details sheet come in by themselves. What you change here is kept in the dashboard; the Google Sheet stays as it is. A new system is OFF for everybody.</p>
      <Load of={all} what="the systems">{() => (!shown.length ? <Empty title="No system matches"><Btn onClick={() => { setQ(""); setStatus(""); setDept(""); }}>Clear search and filters</Btn></Empty> : <>
        <p className="ad-note" aria-live="polite">{shown.length} of {list.length} systems</p>
        <div className="ad-grid">{shown.slice(0, many).map((s) => (
          <article key={s._id} className="ad-card ad-lift ad-user lk-tile">
            <div className="ad-who"><span className="ad-badge"><Icon name={s.icon} other={s._id === "bot" ? "Bot" : "Layers"} size={20} /></span><div><strong>{s.name}</strong>{s.step && <small>{s.step}</small>}</div></div>
            <div className="ad-pills"><Pill tone={statusTone(s.status)}>{s.status}</Pill>{s.manual && <Pill>Added here</Pill>}</div>
            <dl className="ad-facts"><dt>Department</dt><dd>{s.depts?.join(", ") || "–"}</dd><dt>Owner</dt><dd>{s.owner || "–"}</dd>{s.rollout && <><dt>Rollout</dt><dd>{s.rollout.split("-").reverse().join("/")}</dd></>}</dl>
            <div className="ad-acts"><IconBtn label={`Edit ${s.name}`} title="Edit" icon={Pencil} onClick={() => setOpen({ system: s })} /><IconBtn label={`${s.status === "Inactive" ? "Activate" : "Deactivate"} ${s.name}`} title={s.status === "Inactive" ? "Activate" : "Deactivate"} icon={Power} disabled={busy === s._id} look={s.status === "Inactive" ? "" : "bad"} onClick={() => turn(s)} />{s.link && <a className="ad-icon-btn" href={s.link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${s.name} in a new tab`} title="Open in a new tab"><ExternalLink size={17} /></a>}</div>
          </article>
        ))}</div>
        {shown.length > many && <div><Btn onClick={() => setMany(many + STEP)}>Show {Math.min(STEP, shown.length - many)} more</Btn></div>}
      </>)}</Load>
      {open && <SystemForm system={open.system} depts={[...new Set([...depts, ...names])].sort()} onClose={close} onSaved={all.reload} />}
    </div>
  );
}

function SystemForm({ system, depts, onClose, onSaved }) {
  const { api, say } = useAdmin(), [start] = useState({ name: "", step: "", depts: [], owner: "", link: "", icon: "Layers", format: "Other", rollout: "", status: "Live", ...system }), [f, setF] = useState(start), [busy, setBusy] = useState(false), [error, setError] = useState(""), [tried, setTried] = useState(false);
  const fromSheet = system && !system.manual, set = (k) => (e) => { setF({ ...f, [k]: e.target ? e.target.value : e }); setError(""); };
  const wrong = { name: !f.name.trim() && "Write the name of the system.", link: f.link.trim() && !/^https:\/\/\S+$/i.test(f.link.trim()) && "The link must start with https://" };
  const save = async () => {
    setTried(true); if (wrong.name || wrong.link) return;
    setBusy(true);
    const r = await api("access/saveSystem", { ...f, id: system?._id || "" });
    setBusy(false);
    if (!r.ok) return setError(r.error || "It was not saved. Try again.");
    say(`${f.name.trim()} saved`); onSaved(); onClose();
  };
  return (
    <Sheet title={system ? `Edit ${system.name}` : "Add system"} hint={system ? undefined : "OFF for everybody until you give access"} onClose={onClose} before={() => busy || JSON.stringify(f) === JSON.stringify(start) || window.confirm("Close without saving?")} foot={(close) => <><Btn onClick={close}>Cancel</Btn><Btn look="main" busy={busy} onClick={save}>Save system</Btn></>}>
      {error && <div className="ad-card ad-error" role="alert">{error}</div>}
      <Field label="Name" error={tried && wrong.name}>{(p) => <input {...p} value={f.name} maxLength={120} disabled={system?._id === "bot"} onChange={set("name")} />}</Field>
      <div className="ad-two">
        <Field label="Step name">{(p) => <input {...p} value={f.step} maxLength={120} onChange={set("step")} />}</Field>
        <Field label="Owner">{(p) => <input {...p} value={f.owner} maxLength={120} onChange={set("owner")} />}</Field>
        <Field label="Status" hint={f.status === "Planned" || f.status === "Inactive" ? "Nobody can open it in this status" : undefined}>{(p) => <select {...p} value={f.status} onChange={set("status")}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>}</Field>
        <Field label="Rollout date">{(p) => <input {...p} type="date" value={f.rollout} onChange={set("rollout")} />}</Field>
        {!fromSheet && <Field label="Type" hint="Where it stands in All Systems">{(p) => <select {...p} value={f.format} onChange={set("format")}>{KINDS.map((s) => <option key={s}>{s}</option>)}</select>}</Field>}
      </div>
      <Field label="Link" error={tried && wrong.link} hint={fromSheet ? "Comes from the System Details sheet" : "A Google Sheet opens inside the dashboard. Share it with the dashboard's Gmail as Editor."}>{(p) => <input {...p} type="url" value={f.link} disabled={fromSheet} onChange={set("link")} />}</Field>
      <div className="ad-field"><label>Icon</label><div className="ad-swatches">{SYSTEM_ICONS.map((n) => <button key={n} type="button" aria-pressed={f.icon === n} aria-label={`Icon ${n}`} onClick={() => set("icon")(n)}><Icon name={n} /></button>)}</div></div>
      <div className="ad-field"><label>Departments</label><div className="ad-two">{[...new Set([...depts, ...f.depts])].map((d) => <label key={d} className="ad-line"><input type="checkbox" className="ad-check" checked={f.depts.includes(d)} onChange={() => set("depts")(f.depts.includes(d) ? f.depts.filter((x) => x !== d) : [...f.depts, d])} />{d}</label>)}</div></div>
    </Sheet>
  );
}

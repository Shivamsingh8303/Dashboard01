// Which systems a person may open, and what they may do there.
import { useMemo, useState } from "react";
import { Eye } from "lucide-react";
import { Btn, Changes, Find, Icon, Load, Pill, Sheet, Switch, statusTone, useAdmin, useLoad } from "./kit";
import { PERMISSIONS, SCOPES, USED, inWords, isAdminRole, resultOf, roleGives, rolePerms, slug, tidy, today } from "./rules";

const sameOwn = (a, b) => inWords(a) === inWords(b);
// before, after: { systemId: own setting or null } -> the changes for the server, and the same as words
export function changesOf(systems, before, after) {
  const list = systems.filter((s) => s.id in after && !sameOwn(before[s.id], after[s.id]));
  return { send: list.map((s) => (after[s.id] ? { system: s.id, ...after[s.id] } : { system: s.id, reset: true })), words: list.map((s) => ({ field: s.name, from: inWords(before[s.id]), to: inWords(after[s.id]) })) };
}

// value: { systemId: own setting or null }
export function AccessEditor({ systems, role, dept, value, onChange }) {
  const [q, setQ] = useState(""), find = q.trim().toLowerCase();
  const groups = useMemo(() => { const m = new Map(); for (const s of systems) { if (find && !`${s.name} ${(s.depts || []).join(" ")}`.toLowerCase().includes(find)) continue; const d = s.depts?.[0] || "Other"; m.set(d, [...(m.get(d) || []), s]); } return [...m].sort((a, b) => a[0].localeCompare(b[0])); }, [systems, find]);
  const set = (list, make) => onChange({ ...value, ...Object.fromEntries(list.map((s) => [s.id, tidy(make(value[s.id], s), role, s, dept)])) });
  const turn = (on) => (own) => ({ allow: [], block: [], until: null, ...own, on });
  const count = systems.filter((s) => resultOf({ role, system: s, own: value[s.id], dept }).on).length, shown = groups.flatMap(([, l]) => l);
  if (isAdminRole(role?.name)) return <p className="ad-note">{role.name} has full access to every system, so there is nothing to choose.</p>;
  return (
    <>
      <div className="ad-bar"><Find value={q} onChange={setQ} label="Search system or department" /><strong aria-live="polite">{count} of {systems.length} ON</strong></div>
      <div className="ad-bar"><Btn onClick={() => set(shown, turn(true))}>Allow all{find && " shown"}</Btn><Btn onClick={() => set(shown, turn(false))}>Remove all{find && " shown"}</Btn></div>
      <p className="ad-note">The dashboard uses View and Edit today. Add, Delete, Export and Approve are saved, and will count as soon as a system has them.</p>
      {groups.map(([d, list]) => (
        <section key={d} className="ad-dept">
          <div><h3>{d} ({list.length})</h3><span><Btn look="text" onClick={() => set(list, turn(true))} aria-label={`Allow all systems of ${d}`}>Allow all</Btn><Btn look="text" onClick={() => set(list, turn(false))} aria-label={`Remove all systems of ${d}`}>Remove all</Btn></span></div>
          {list.map((s) => <One key={s.id} s={s} role={role} dept={dept} own={value[s.id] || null} set={(own) => set([s], () => own)} />)}
        </section>
      ))}
      {!groups.length && <p className="ad-note">No system matches “{q}”.</p>}
    </>
  );
}
function One({ s, role, dept, own, set }) {
  const { on, has } = resultOf({ role, system: s, own, dept }), base = { allow: [], block: [], until: null, ...own, on }, over = !!own?.until && own.until < today();
  const press = (p) => {
    const fromRole = rolePerms(role, s.id).includes(p), k = fromRole ? "block" : "allow", list = base[k];
    set({ ...base, [k]: list.includes(p) ? list.filter((x) => x !== p) : [...list, p], ...(fromRole ? {} : { block: base.block.filter((x) => x !== p) }) });
  };
  return (
    <div className={`ad-card ad-system${on ? " on" : ""}`}>
      <div className="ad-who"><span className="ad-badge"><Icon name={s.icon} other={s.id === "bot" ? "Bot" : "Layers"} size={20} /></span>
        <div><strong>{s.name}</strong><span className="ad-pills"><Pill tone={statusTone(s.status)}>{s.status}</Pill>{own ? <Pill tone="info">Custom</Pill> : roleGives(role, s, dept) && <Pill>From role</Pill>}{over && <Pill tone="bad">Ended</Pill>}</span></div>
        <Switch on={on} onChange={(x) => set({ ...base, on: x })} label={`${s.name}: access`} /></div>
      {on && <div className="lk-appear">
        <div className="ad-perms">{PERMISSIONS.filter(([p]) => s.id !== "bot" || p === "view").map(([p, label]) => {
          const blocked = own?.block?.includes(p), allowed = own?.allow?.includes(p) && !blocked;
          return <button key={p} type="button" aria-pressed={has.has(p)} className={blocked ? "blocked" : ""} onClick={() => press(p)} title={USED.has(p) ? undefined : "Not used yet"}>{label}<small>{blocked ? "Custom blocked" : allowed ? "Custom allowed" : rolePerms(role, s.id).includes(p) ? "From role" : "Off"}</small></button>;
        })}</div>
        {!has.has("view") && <p className="ad-note" style={{ marginTop: 8 }}>Without View this system cannot be opened.</p>}
        <div className="ad-more"><label>Last day (optional)<input type="date" value={own?.until || ""} onChange={(e) => set({ ...base, until: e.target.value || null })} /></label>{own && <Btn look="text" onClick={() => set(null)}>Reset to role default</Btn>}</div>
      </div>}
      {!on && own && <div className="ad-more"><span>Switched OFF for this person</span><Btn look="text" onClick={() => set(null)}>Reset to role default</Btn></div>}
    </div>
  );
}
export const ownOf = (list) => Object.fromEntries(list.map((s) => [s.id, s.own]));

export function ManageAccess({ user, role, onClose, onSaved }) {
  const all = useLoad("access/user", { username: user.username });
  if (!all.data) return <Sheet wide title={`Systems of ${user.fullName || user.username}`} onClose={onClose}><Load of={all} what="the access" /></Sheet>;
  return <Load of={all} what="the access">{(d) => <Manage key={user.username} {...{ user, role, onClose, onSaved }} systems={d.systems} />}</Load>;
}
function Manage({ user, role, systems, onClose, onSaved }) {
  const { api, say } = useAdmin(), [before] = useState(() => ownOf(systems)), [value, setValue] = useState(before), [review, setReview] = useState(false), [busy, setBusy] = useState(false), [look, setLook] = useState(false), [error, setError] = useState("");
  const { send, words } = changesOf(systems, before, value);
  const save = async (close) => {
    setBusy(true); setError("");
    const r = await api("access/save", { username: user.username, changes: send });
    setBusy(false);
    if (!r.ok) return setError(r.error || "It was not saved. Try again.");
    say(`Access of ${user.username} saved`); onSaved(); onClose();
  };
  return (
    <Sheet wide title={`Systems of ${user.fullName || user.username}`} hint={`${user.username} · ${user.role}`} onClose={onClose} before={() => !send.length || busy || window.confirm("Close without saving the changes?")}
      foot={(close) => (review ? <><Btn onClick={() => setReview(false)} disabled={busy}>Back</Btn><Btn look="main" busy={busy} onClick={() => save(close)}>Save {send.length} {send.length === 1 ? "change" : "changes"}</Btn></>
        : <><Btn icon={Eye} onClick={() => setLook(true)}>Preview as this user</Btn><span className="ad-gap" /><Btn look="main" disabled={!send.length} onClick={() => setReview(true)}>Review changes{send.length > 0 && ` (${send.length})`}</Btn></>)}>
      {error && <div className="ad-card ad-error" role="alert">{error}</div>}
      {review ? <div className="ad-step"><h3>These changes start at once</h3><Changes list={words} /></div> : <AccessEditor systems={systems} role={role} dept={user.dept} value={value} onChange={setValue} />}
      {look && <Preview username={user.username} unsaved={send.length > 0} onClose={() => setLook(false)} />}
    </Sheet>
  );
}

export function Preview({ username, unsaved, onClose }) {
  const all = useLoad("access/preview", { username });
  return (
    <Sheet title="Preview as this user" hint={`${username} · only to look at, nothing can be changed here`} onClose={onClose}>
      {unsaved && <p className="ad-note">This is the saved access. Your unsaved changes are not in it.</p>}
      <Load of={all} what="the preview">{(d) => <>
        <dl className="ad-facts"><dt>Role</dt><dd>{d.user.role}</dd><dt>Status</dt><dd>{d.user.status}</dd><dt>Scores</dt><dd>{seeWords(d.see)}</dd><dt>Admin Panel</dt><dd>{d.adminPanel ? "Yes" : "No"}</dd></dl>
        <h3>Pages in the menu</h3>
        <div className="ad-pills">{pagesOf(d).map((p) => <Pill key={p}>{p}</Pill>)}</div>
        <h3>{d.systems.length ? `${d.systems.length} ${d.systems.length === 1 ? "system" : "systems"}` : "No system is switched ON"}</h3>
        {d.systems.map((s) => <div key={s.id} className="ad-card ad-system on"><strong>{s.name}</strong><div className="ad-pills" style={{ marginTop: 6 }}>{s.permissions.map((p) => <Pill key={p} tone="good">{PERMISSIONS.find(([x]) => x === p)[1]}</Pill>)}</div></div>)}
      </>}</Load>
    </Sheet>
  );
}
export const seeWords = (see) => (see.missing === "employee" ? "None: no employee is linked to this user yet" : see.missing === "department" ? "None: this user has no department yet" : { all: "All scores", department: `Department ${see.dept}`, own: `Only ${see.employee}`, none: "None" }[see.scope]);
const pagesOf = (d) => [...(d.see.scope !== "none" ? ["Score pages"] : []), ...(d.see.scope === "all" || d.systems.some((s) => s.id !== "bot") ? ["FMS pages"] : []), "All Systems", "Employee Form", "Customer Survey", "Correction", ...(d.systems.some((s) => s.id === "bot") ? ["Marketing Automation Bot"] : []), ...(d.adminPanel ? ["Admin Panel"] : [])];
export { SCOPES, slug };

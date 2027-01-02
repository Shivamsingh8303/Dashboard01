// Users and Access: the roles on the left, and what the chosen role may do in every system on the right.
import { useEffect, useMemo, useState } from "react";
import { Copy, Lock, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { Chip, FilterPills, SaveBar, SearchBox, SidePanel } from "../ui/kit";
import { PAGE_COLOURS, hueOf } from "../ui/tokens";
import { Btn, Field, Icon, IconBtn, Load, Switch, statusTone, useAdmin, useLoad } from "./kit";
import { PERMISSIONS, SCOPES, isAdminRole, rolePerms, slug } from "./rules";

const COLOURS = ["#1A73E8", "#00838F", "#156105", "#5F35AE", "#C2267E", "#A03C00", "#B26A00", "#C5221F", "#5F6368"], ROLE_ICONS = ["User", "Users", "Briefcase", "ClipboardCheck", "ListChecks", "Keyboard", "Code", "Calculator", "Package", "Truck", "Factory", "Wrench", "ShoppingCart", "Headphones", "Star"];
const same = (a, b) => a.on === b.on && (!a.on || PERMISSIONS.every(([p]) => a.perms.includes(p) === b.perms.includes(p)));

export default function RolesPage() {
  const roles = useLoad("access/roles"), systems = useLoad("access/systems"), { path, go } = useAdmin(), asked = new URLSearchParams(path), [chosen, setChosen] = useState(asked.get("role") || "manager"), [open, setOpen] = useState(asked.get("new") ? { role: null } : null), [dirty, setDirty] = useState(false);
  const close = () => { setOpen(null); if (path === "new=1") go("a-roles", "", true); };
  const choose = (id) => { if (id === chosen) return; if (dirty && !window.confirm("Leave this role without saving the changes?")) return; setDirty(false); setChosen(id); };
  const reload = () => roles.reload(), count = (r, all) => (isAdminRole(r.name) ? all.length : all.filter((s) => r.systems?.includes(s._id)).length);
  return <Load of={roles} what="the roles">{(d) => <Load of={systems} what="the systems">{({ systems: all }) => {
    const role = d.roles.find((r) => r.id === chosen) || d.roles[0];
    return (
      <div className="ad-matrix">
        <aside className="ui-card ad-roles"><h2>Roles</h2>
          <ul>{d.roles.map((r) => <li key={r.id}><button type="button" aria-pressed={r.id === role.id} onClick={() => choose(r.id)}><i style={{ background: r.colour }}><Icon name={r.icon} size={17} /></i><span><strong>{r.name}</strong><small>{r.users} {r.users === 1 ? "user" : "users"}</small></span><em aria-label={`${count(r, all)} of ${all.length} systems`}>{count(r, all)}</em></button></li>)}</ul>
          <AddRole roles={d.roles} onAdded={async (id) => { await reload(); setDirty(false); setChosen(id); }} />
        </aside>
        <Matrix key={`${role.id}|${JSON.stringify([role.systems, role.own, role.perms])}`} role={role} systems={all} onDirty={setDirty} onSaved={reload} onOpen={setOpen} />
        {open && !open.del && <RoleForm role={open.role} all={d.roles} onClose={close} onSaved={(id) => { reload(); setChosen(id); }} />}
        {open?.del && <DeleteRole role={open.del} onClose={close} onSaved={reload} />}
      </div>
    );
  }}</Load>}</Load>;
}

function AddRole({ roles, onAdded }) {
  const { api, say } = useAdmin(), [name, setName] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const add = async (e) => {
    e.preventDefault();
    const id = slug(name);
    if (!id) return setError("Write a name with English letters or numbers.");
    if (roles.some((r) => r.id === id)) return setError("A role with this name already exists.");
    setBusy(true);
    const r = await api("access/saveRole", { name: name.trim(), data: "none", perms: ["view"], systems: [], colour: COLOURS[1], icon: "User", description: "" }); // no scores and no system until somebody chooses them
    setBusy(false);
    if (!r.ok) return setError(r.error || "It was not saved. Try again.");
    say(`Role ${name.trim()} added`); setName(""); onAdded(r.id);
  };
  return <form className="ad-newrole" onSubmit={add}><Field label="New role name" error={error}>{(p) => <input {...p} value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setError(""); }} />}</Field><Btn type="submit" look="main" icon={Plus} busy={busy}>Add role</Btn></form>;
}

function Matrix({ role, systems, onDirty, onSaved, onOpen }) {
  const { api, say, go } = useAdmin(), fixed = isAdminRole(role.name), [q, setQ] = useState(""), [show, setShow] = useState("all"), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const start = useMemo(() => Object.fromEntries(systems.map((s) => [s._id, { on: fixed || !!role.systems?.includes(s._id), perms: fixed ? PERMISSIONS.map(([p]) => p) : rolePerms(role, s._id) }])), []);
  const [value, setValue] = useState(start), changed = systems.filter((s) => !same(start[s._id], value[s._id])), on = systems.filter((s) => value[s._id].on).length, find = q.trim().toLowerCase();
  useEffect(() => { onDirty(changed.length > 0); }, [changed.length > 0]);
  const shown = useMemo(() => systems.filter((s) => (!find || `${s.name} ${(s.depts || []).join(" ")}`.toLowerCase().includes(find)) && (show === "all" || start[s._id].on === (show === "on"))).sort((a, b) => a.name.localeCompare(b.name)), [find, show]);
  const withView = (perms) => (perms.includes("view") ? perms : ["view", ...perms]);
  const set = (list, make) => setValue((v) => ({ ...v, ...Object.fromEntries(list.map((s) => [s._id, make(v[s._id])])) }));
  const press = (s, p) => set([s], (v) => (p === "view" && v.on ? { ...v, on: false } : !v.on ? { on: true, perms: withView([p]) } : { on: true, perms: v.perms.includes(p) ? v.perms.filter((x) => x !== p) : [...v.perms, p] }));
  const save = async () => {
    setBusy(true); setError("");
    const r = await api("access/saveRoleAccess", { id: role.id, changes: changed.map((s) => ({ system: s._id, on: value[s._id].on, perms: value[s._id].perms })) });
    setBusy(false);
    if (!r.ok) return setError(r.error || "It was not saved. Try again.");
    say(`Access of ${role.name} saved`); onSaved();
  };
  return (
    <section className="ad-side" aria-labelledby="ad-role">
      <header className="ad-side-head">
        <div><h2 id="ad-role">{role.name} can open {on} of {systems.length} systems</h2><p>{role.description && `${role.description} `}User Management stays with Owner and Admin.</p>
          <div className="ad-pills"><Chip>Scores: {SCOPES.find(([x]) => x === role.data)?.[1]}</Chip>{role.scope === "department" && <Chip>Also the systems of the own department</Chip>}</div></div>
        <div className="ad-bar"><Btn icon={UserPlus} onClick={() => go("a-users", "new=1")}>Add new user</Btn><Btn look="text" onClick={() => go("a-users", `role=${role.id}`)}>Show {role.users} {role.users === 1 ? "user" : "users"}</Btn>
          {!fixed && <><IconBtn label={`Edit ${role.name}`} icon={Pencil} onClick={() => onOpen({ role })} /><IconBtn label={`Duplicate ${role.name}`} icon={Copy} onClick={() => onOpen({ role: { ...role, id: "", builtin: false, name: `${role.name} copy` } })} />{!role.builtin && <IconBtn label={`Delete ${role.name}`} look="bad" icon={Trash2} onClick={() => onOpen({ del: role })} />}</>}</div>
      </header>
      {fixed ? <p className="ui-card ad-fixed"><Lock size={18} aria-hidden="true" /> {role.name} always has every system and every right, so there is nothing to choose here.</p> : <>
        <div className="ui-tools"><SearchBox label="Search system or department" value={q} onChange={setQ} /><FilterPills label="Show" value={show} onChange={setShow} options={[["all", "All"], ["on", "ON"], ["off", "OFF"]]} />
          <span className="ad-gap" /><Btn onClick={() => set(shown, (v) => ({ on: true, perms: withView(v.perms) }))}>Allow all{shown.length < systems.length && " shown"}</Btn><Btn onClick={() => set(shown, (v) => ({ ...v, on: false }))}>Remove all{shown.length < systems.length && " shown"}</Btn></div>
        {error && <p className="ui-card ad-error" role="alert">{error}</p>}
        {shown.length ? <div className="ad-systems">{shown.map((s) => { const v = value[s._id], hue = s._id === "bot" ? PAGE_COLOURS.bot : hueOf(s.name); return (
          <article key={s._id} className={`ui-card ad-sys${v.on ? " on" : ""}`} style={{ "--c": hue }}>
            <div className="ad-who"><i className="ad-sys-icon"><Icon name={s.icon} other={s._id === "bot" ? "Bot" : "Layers"} size={19} /></i><div><strong>{s.name}</strong><small>{[(s.depts || []).join(", "), s.status !== "Live" && s.status].filter(Boolean).join(" · ") || (s._id === "bot" ? "App" : "No department")}</small></div><Switch on={v.on} onChange={(x) => set([s], (o) => ({ on: x, perms: withView(o.perms) }))} label={`${role.name}: ${s.name}`} /></div>
            <div className="ad-rights" role="group" aria-label={`Rights in ${s.name}`}>{PERMISSIONS.filter(([p]) => s._id !== "bot" || p === "view").map(([p, l]) => <button key={p} type="button" aria-pressed={v.on && v.perms.includes(p)} onClick={() => press(s, p)}>{l}</button>)}</div>
          </article>
        ); })}</div> : <p className="ui-card ad-fixed">No system matches.</p>}
        <p className="ad-note">A single person can still be allowed or blocked differently: open Users, then Manage access. The systems inside the dashboard use View and Edit today. Add, Delete, Export and Approve are saved, and count as soon as a system has them.</p>
        <SaveBar changes={changed.length} busy={busy} onUndo={() => setValue(start)} onSave={save} action="Save access" />
      </>}
    </section>
  );
}

function RoleForm({ role, all, onClose, onSaved }) {
  const { api, say } = useAdmin(), [f, setF] = useState({ id: "", name: "", description: "", colour: COLOURS[1], icon: "User", data: "own", perms: ["view"], systems: [], ...role }), [first] = useState(f), [busy, setBusy] = useState(false), [error, setError] = useState(""), [tried, setTried] = useState(false);
  const set = (k, v) => { setF({ ...f, [k]: v }); setError(""); }, id = slug(f.name), dirty = JSON.stringify(f) !== JSON.stringify(first);
  const wrong = !id ? "Write a name with English letters or numbers." : isAdminRole(f.name) ? "No other role can be called Owner or Admin." : all.some((r) => r.id === id && r.id !== f.id) ? "A role with this name already exists." : "";
  const save = async () => {
    setTried(true); if (wrong) return;
    setBusy(true);
    const r = await api("access/saveRole", f);
    const more = r.ok && !f.id && Object.keys(f.own || {}).length ? await api("access/saveRoleAccess", { id: r.id, changes: f.systems.filter((s) => f.own[s]).map((s) => ({ system: s, on: true, perms: f.own[s] })) }) : r; // a copy keeps the rights of each system
    setBusy(false);
    if (!more.ok) return setError(more.error || "It was not saved. Try again.");
    say(`Role ${f.name.trim()} saved`); onSaved(r.id); onClose();
  };
  return (
    <SidePanel title={f.id ? `Edit ${role.name}` : "Add role"} text={f.id && role.users ? `The change starts at once for ${role.users} ${role.users === 1 ? "user" : "users"}` : "A role never opens User Management"} onClose={onClose} before={() => busy || !dirty || window.confirm("Close without saving?")}
      foot={(close) => <><Btn onClick={close}>Cancel</Btn><Btn look="main" busy={busy} onClick={save}>Save role</Btn></>}>
      <div className="ad-form">
        {error && <div className="ui-card ad-error" role="alert">{error}</div>}
        <Field label="Name" error={(tried || f.name) && wrong} hint={role?.builtin ? "The name of a built-in role stays" : undefined}>{(p) => <input {...p} value={f.name} maxLength={40} disabled={role?.builtin} onChange={(e) => set("name", e.target.value)} />}</Field>
        <Field label="Description">{(p) => <textarea {...p} value={f.description} maxLength={200} onChange={(e) => set("description", e.target.value)} />}</Field>
        <div className="ad-field"><label>Colour</label><div className="ad-swatches">{COLOURS.map((c) => <button key={c} type="button" aria-pressed={f.colour === c} aria-label={`Colour ${c}`} onClick={() => set("colour", c)}><i style={{ background: c }} /></button>)}</div></div>
        <div className="ad-field"><label>Icon</label><div className="ad-swatches">{ROLE_ICONS.map((n) => <button key={n} type="button" aria-pressed={f.icon === n} aria-label={`Icon ${n}`} onClick={() => set("icon", n)}><Icon name={n} /></button>)}</div></div>
        <Field label="Whose scores">{(p) => <select {...p} value={f.data} onChange={(e) => set("data", e.target.value)}>{SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
        <div className="ad-field"><label>Rights in a system without its own choice</label><div className="ad-two">{PERMISSIONS.map(([p, l]) => <label key={p} className="ad-line"><input type="checkbox" className="ad-check" checked={f.perms.includes(p)} onChange={() => set("perms", f.perms.includes(p) ? f.perms.filter((x) => x !== p) : [...f.perms, p])} />{l}</label>)}</div>{!f.perms.includes("view") && <small>Without View such a system cannot be opened.</small>}</div>
      </div>
    </SidePanel>
  );
}
function DeleteRole({ role, onClose, onSaved }) {
  const { api, say } = useAdmin(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async () => { setBusy(true); const r = await api("access/deleteRole", { id: role.id }); setBusy(false); if (!r.ok) return setError(r.error); say(`Role ${role.name} deleted`); onSaved(); onClose(); };
  return <SidePanel small title={`Delete the role ${role.name}?`} text={role.users ? `${role.users} ${role.users === 1 ? "user has" : "users have"} this role. Give them another role first.` : "Nobody has this role, so nobody loses access."} onClose={onClose} foot={(close) => <><Btn onClick={close}>{role.users ? "Close" : "Cancel"}</Btn>{!role.users && <Btn look="bad full" busy={busy} onClick={run}>Delete role</Btn>}</>}>{error && <div className="ui-card ad-error" role="alert">{error}</div>}</SidePanel>;
}

import { useState } from "react";
import { Copy, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { SystemTicks } from "./Users";
import { Btn, Field, Icon, IconBtn, Load, Pill, Sheet, useAdmin, useLoad } from "./kit";
import { PERMISSIONS, SCOPES, isAdminRole, slug } from "./rules";

const COLOURS = ["#1A73E8", "#00838F", "#156105", "#5F35AE", "#C2267E", "#A03C00", "#B26A00", "#C5221F", "#5F6368"], ROLE_ICONS = ["User", "Users", "Briefcase", "ClipboardCheck", "ListChecks", "Keyboard", "Code", "Calculator", "Package", "Truck", "Factory", "Wrench", "ShoppingCart", "Headphones", "Star"];

export default function RolesPage() {
  const all = useLoad("access/roles"), { path, go } = useAdmin(), [open, setOpen] = useState(new URLSearchParams(path).get("new") ? { role: null } : null);
  const close = () => { setOpen(null); if (path === "new=1") go("a-roles", "", true); };
  return (
    <div className="ad-page">
      <div className="ad-bar"><p className="ad-note" style={{ flex: "1 1 260px" }}>A role says what its people may do in a system that is ON for them. Single people can still be allowed or blocked differently.</p><Btn look="main" icon={Plus} onClick={() => setOpen({ role: null })}>Add role</Btn></div>
      <Load of={all} what="the roles">{(d) => <div className="ad-grid">{d.roles.map((r) => (
        <article key={r.id} className="ad-card ad-lift ad-user lk-tile">
          <div className="ad-who"><span className="ad-badge" style={{ "--c": r.colour }}><Icon name={r.icon} size={20} /></span><div><strong>{r.name}</strong><small>{r.builtin ? "Built-in" : "Custom"}</small></div><button type="button" className="ad-btn text" onClick={() => go("a-users", `role=${r.id}`)} aria-label={`Show the ${r.users} users with the role ${r.name}`}>{r.users} {r.users === 1 ? "user" : "users"}</button></div>
          <p className="ad-note">{r.description}</p>
          <dl className="ad-facts"><dt>Scores</dt><dd>{SCOPES.find(([x]) => x === r.data)?.[1]}</dd><dt>Systems</dt><dd>{isAdminRole(r.name) ? "All" : r.scope === "department" ? "Own department" : r.systems?.length ? `${r.systems.length} ON by default` : "Chosen for each person"}</dd></dl>
          <div className="ad-pills">{PERMISSIONS.filter(([p]) => r.perms.includes(p)).map(([p, l]) => <Pill key={p}>{l}</Pill>)}</div>
          <div className="ad-acts">{isAdminRole(r.name) ? <span className="ad-note" style={{ display: "flex", gap: 6, alignItems: "center", minHeight: 40 }}><Lock size={15} aria-hidden="true" /> Fixed role</span> : <><IconBtn label={`Edit ${r.name}`} icon={Pencil} onClick={() => setOpen({ role: r })} /><IconBtn label={`Duplicate ${r.name}`} icon={Copy} onClick={() => setOpen({ role: { ...r, id: "", builtin: false, name: `${r.name} copy` } })} />{!r.builtin && <IconBtn label={`Delete ${r.name}`} look="bad" icon={Trash2} onClick={() => setOpen({ del: r })} />}</>}</div>
        </article>
      ))}</div>}</Load>
      {open && !open.del && <RoleForm role={open.role} all={all.data?.roles || []} onClose={close} onSaved={all.reload} />}
      {open?.del && <DeleteRole role={open.del} onClose={close} onSaved={all.reload} />}
    </div>
  );
}

function RoleForm({ role, all, onClose, onSaved }) {
  const { api, say } = useAdmin(), systems = useLoad("access/systems"), [f, setF] = useState({ id: "", name: "", description: "", colour: COLOURS[1], icon: "User", data: "own", perms: ["view"], systems: [], ...role }), [q, setQ] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [tried, setTried] = useState(false);
  const set = (k, v) => { setF({ ...f, [k]: v }); setError(""); }, id = slug(f.name);
  const wrong = !id ? "Write a name with English letters or numbers." : isAdminRole(f.name) ? "No other role can be called Owner or Admin." : all.some((r) => r.id === id && r.id !== f.id) ? "A role with this name already exists." : "";
  const save = async () => {
    setTried(true); if (wrong) return;
    setBusy(true);
    const r = await api("access/saveRole", f);
    setBusy(false);
    if (!r.ok) return setError(r.error || "It was not saved. Try again.");
    say(`Role ${f.name.trim()} saved`); onSaved(); onClose();
  };
  return (
    <Sheet title={f.id ? `Edit ${role.name}` : "Add role"} hint={f.id && role.users ? `The change starts at once for ${role.users} ${role.users === 1 ? "user" : "users"}` : "A role never opens the Admin Panel"} onClose={onClose} before={() => busy || JSON.stringify(f) === JSON.stringify({ ...f, ...role }) || window.confirm("Close without saving?")}
      foot={(close) => <><Btn onClick={close}>Cancel</Btn><Btn look="main" busy={busy} onClick={save}>Save role</Btn></>}>
      {error && <div className="ad-card ad-error" role="alert">{error}</div>}
      <Field label="Name" error={(tried || f.name) && wrong} hint={role?.builtin ? "The name of a built-in role stays" : undefined}>{(p) => <input {...p} value={f.name} maxLength={40} disabled={role?.builtin} onChange={(e) => set("name", e.target.value)} />}</Field>
      <Field label="Description">{(p) => <textarea {...p} value={f.description} maxLength={200} onChange={(e) => set("description", e.target.value)} />}</Field>
      <div className="ad-field"><label>Colour</label><div className="ad-swatches">{COLOURS.map((c) => <button key={c} type="button" aria-pressed={f.colour === c} aria-label={`Colour ${c}`} onClick={() => set("colour", c)}><i style={{ background: c }} /></button>)}</div></div>
      <div className="ad-field"><label>Icon</label><div className="ad-swatches">{ROLE_ICONS.map((n) => <button key={n} type="button" aria-pressed={f.icon === n} aria-label={`Icon ${n}`} onClick={() => set("icon", n)}><Icon name={n} /></button>)}</div></div>
      <Field label="Whose scores">{(p) => <select {...p} value={f.data} onChange={(e) => set("data", e.target.value)}>{SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
      <div className="ad-field"><label>In a system that is ON, this role may</label><div className="ad-two">{PERMISSIONS.map(([p, l]) => <label key={p} className="ad-line"><input type="checkbox" className="ad-check" checked={f.perms.includes(p)} onChange={() => set("perms", f.perms.includes(p) ? f.perms.filter((x) => x !== p) : [...f.perms, p])} />{l}</label>)}</div>{!f.perms.includes("view") && <small>Without View no system can be opened.</small>}</div>
      <div className="ad-field"><label>Systems that are ON for everybody with this role</label><Load of={systems} what="the systems">{(d) => <SystemTicks systems={d.systems} ids={new Set(f.systems)} setIds={(s) => set("systems", [...s])} q={q} setQ={setQ} />}</Load></div>
    </Sheet>
  );
}
function DeleteRole({ role, onClose, onSaved }) {
  const { api, say } = useAdmin(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async () => { setBusy(true); const r = await api("access/deleteRole", { id: role.id }); setBusy(false); if (!r.ok) return setError(r.error); say(`Role ${role.name} deleted`); onSaved(); onClose(); };
  return <Sheet small title={`Delete the role ${role.name}?`} onClose={onClose} foot={(close) => <><Btn onClick={close}>{role.users ? "Close" : "Cancel"}</Btn>{!role.users && <Btn look="bad full" busy={busy} onClick={run}>Delete role</Btn>}</>}>{error && <div className="ad-card ad-error" role="alert">{error}</div>}<p>{role.users ? `${role.users} ${role.users === 1 ? "user has" : "users have"} this role. Give them another role first.` : "Nobody has this role, so nobody loses access."}</p></Sheet>;
}

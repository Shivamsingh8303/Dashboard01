import { useCallback, useState, type FormEvent } from "react";
import { Pencil, Plus } from "lucide-react";
import { AREAS, type Access, type Area, type Level } from "../shared/access.ts";
import type { Person, Role } from "../shared/api.ts";
import { api } from "../api.ts";
import { Button, Dialog, ErrorNote, Field, IconButton, Initials, Loading, messageOf, phoneText, useAction, useLoad } from "../ui.tsx";

const ROLES: Record<Role, string> = {
  Admin: "Everything, including the team", MIS: "What the page Roles says", Sales: "What the page Roles says", CRM: "What the page Roles says",
};

export function TeamPage() {
  const { data, error, reload } = useLoad(useCallback(() => api<Person[]>("GET", "/team"), []));
  const [editing, setEditing] = useState<Person | "new" | null>(null);
  return (
    <div className="page">
      <header className="page-head"><h1>Team members</h1><Button look="main" onClick={() => setEditing("new")}><Plus size={17} /> Add person</Button></header>
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      {!data ? !error && <Loading /> : (
        <div className="scroll">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>WhatsApp for alerts</th><th>Role</th><th>Login</th><th><span className="sr">Actions</span></th></tr></thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className={p.active ? "" : "off"}>
                  <td><span className="who"><Initials name={p.name} /><strong>{p.name}</strong></span></td><td>{p.email}</td><td className="nowrap">{p.phone && phoneText(p.phone)}</td><td>{p.role}</td><td className="nowrap">{p.active ? <span className="badge badge-on">Can log in</span> : <span className="badge">Switched off</span>}</td>
                  <td className="actions"><IconButton label={`Edit ${p.name}`} onClick={() => setEditing(p)}><Pencil size={16} /></IconButton></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <PersonDialog person={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
    </div>
  );
}

function PersonDialog({ person, onClose, onSaved }: { person: Person | null; onClose: () => void; onSaved: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [role, setRole] = useState<Role>(person?.role ?? "Sales");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password") ?? "");
    const fields = { name: form.get("name"), phone: form.get("phone"), role };
    try {
      if (person) await api("PATCH", `/team/${person.id}`, { ...fields, active: form.get("active") === "on", ...(password ? { password } : {}) });
      else await api("POST", "/team", { ...fields, email: form.get("email"), password });
      onSaved();
    } catch (err) { setError(messageOf(err)); }
  }
  return (
    <Dialog title={person ? person.name : "Add person"} onClose={onClose}>
      <form onSubmit={submit}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Field label="Name">{(id) => <input id={id} name="name" defaultValue={person?.name} required maxLength={100} />}</Field>
        {!person && <Field label="Email">{(id) => <input id={id} name="email" type="email" autoComplete="off" required />}</Field>}
        <Field label="WhatsApp number (optional)" hint="Bots can send alerts here.">{(id) => <input id={id} name="phone" type="tel" defaultValue={person?.phone ?? ""} />}</Field>
        <Field label="Role" hint={ROLES[role]}>{(id) => <select id={id} value={role} onChange={(e) => setRole(e.target.value as Role)}>{Object.keys(ROLES).map((r) => <option key={r}>{r}</option>)}</select>}</Field>
        <Field label={person ? "New password (optional)" : "First password"} hint="At least 10 characters. They can change it after logging in.">
          {(id) => <input id={id} name="password" type="text" autoComplete="off" minLength={10} maxLength={72} required={!person} />}
        </Field>
        {person && <label className="check"><input type="checkbox" name="active" defaultChecked={person.active} /> Can log in</label>}
        <Button look="main" type="submit">{person ? "Save changes" : "Add person"}</Button>
      </form>
    </Dialog>
  );
}

type Roles = Record<Exclude<Role, "Admin">, Access>;
const LEVELS: Record<Level, string> = { no: "No", see: "See", change: "Change" };

/** What each role may see and change. Each choice counts at once. */
export function RolesPage() {
  const { data, error, reload, setData } = useLoad(useCallback(() => api<Roles>("GET", "/team/roles"), []));
  const { error: failed, run } = useAction();
  const roles = Object.keys(data ?? {}) as (keyof Roles)[];
  function set(role: keyof Roles, area: Area, level: Level) {
    const access = { ...data![role], [area]: level };
    setData((all) => all && { ...all, [role]: access });
    void run(() => api("PUT", `/team/roles/${role}`, access)).then((ok) => { if (!ok) void reload(); });
  }
  return (
    <div className="page">
      <h1>Roles</h1>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      <p className="muted">An Admin may do everything. For the others, choose here. A change counts from the next page they open.</p>
      {!data ? !error && <Loading /> : (
        <div className="scroll">
          <table className="roles">
            <thead><tr><th>Part of the app</th>{roles.map((r) => <th key={r}>{r}</th>)}</tr></thead>
            <tbody>
              {(Object.entries(AREAS) as [Area, (typeof AREAS)[Area]][]).map(([area, { name, about, levels }]) => (
                <tr key={area}>
                  <td><strong>{name}</strong><p className="muted small">{about}</p></td>
                  {roles.map((r) => <td key={r}><select aria-label={`${name} for ${r}`} className={`level-${data[r][area]}`} value={data[r][area]} onChange={(e) => set(r, area, e.target.value as Level)}>{levels.map((l) => <option key={l} value={l}>{LEVELS[l]}</option>)}</select></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

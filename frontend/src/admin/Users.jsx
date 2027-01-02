import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Ban, Check, ChevronLeft, ChevronRight, KeyRound, LayoutGrid, Pencil, SlidersHorizontal, Table2, Trash2, UserPlus } from "lucide-react";
import { ManageAccess } from "./Access";
import { ResetPassword, UserPanel } from "./UserPanel";
import { Avatar, Btn, Empty, Field, Find, IconBtn, Load, Pick, Pill, Sheet, statusTone, timeText, useAdmin, useLoad } from "./kit";
import { slug } from "./rules";

const PAGE = 12, VIEW = "bsm-admin-view";
const SORTS = [["name", "Sort: name"], ["role", "Sort: role"], ["dept", "Sort: department"], ["login", "Sort: last login"], ["systems", "Sort: systems"]];
const keyOf = { name: (u) => (u.fullName || u.username).toLowerCase(), role: (u) => u.role.toLowerCase(), dept: (u) => u.dept.toLowerCase() || "~", login: (u) => -(Date.parse(u.lastLogin) || 0), systems: (u) => -u.systems };

export default function UsersPage() {
  const all = useLoad("listUsers"), roles = useLoad("access/roles");
  return <Load of={all} what="the users">{(d) => <List users={d.users} mayGive={d.roles} roles={roles.data?.roles || []} reload={() => { all.reload(); roles.reload(); }} />}</Load>;
}

function List({ users, mayGive, roles, reload }) {
  const { api, say, me, path, go, look } = useAdmin(), from = new URLSearchParams(path);
  const [view, setView] = useState(() => { try { return localStorage.getItem(VIEW) || "cards"; } catch { return "cards"; } });
  const [q, setQ] = useState(""), [role, setRole] = useState(from.get("role") || ""), [dept, setDept] = useState(""), [status, setStatus] = useState(from.get("status") || ""), [sort, setSort] = useState("name"), [page, setPage] = useState(0);
  const [picked, setPicked] = useState(new Set()), [open, setOpen] = useState(from.get("new") ? { what: "edit", user: null } : null), [busy, setBusy] = useState("");
  useEffect(() => { setPage(0); }, [q, role, dept, status, sort]);
  const turn = (v) => { setView(v); try { localStorage.setItem(VIEW, v); } catch { /* only not remembered */ } };
  const shown = useMemo(() => {
    const find = q.trim().toLowerCase(), key = keyOf[sort];
    return users.filter((u) => (!find || `${u.fullName} ${u.username} ${u.email} ${u.employee}`.toLowerCase().includes(find)) && (!role || slug(u.role) === role) && (!dept || u.dept === dept) && (!status || (status === "Blocked") === /^blocked$/i.test(u.status)))
      .sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : a.username.localeCompare(b.username); });
  }, [users, q, role, dept, status, sort]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE)), at = Math.min(page, pages - 1), now = shown.slice(at * PAGE, at * PAGE + PAGE), chosen = users.filter((u) => picked.has(u.username));
  const pick = (u) => setPicked((p) => { const n = new Set(p); if (!n.delete(u.username)) n.add(u.username); return n; });
  const roleOf = (u) => roles.find((r) => r.id === slug(u.role));
  const block = async (u) => {
    const next = /^blocked$/i.test(u.status) ? "Active" : "Blocked";
    if (next === "Blocked" && !window.confirm(`Block ${u.fullName || u.username}?\n\nEvery login of this user ends at once.`)) return;
    setBusy(u.username);
    const r = await api("setUserStatus", { username: u.username, status: next });
    setBusy("");
    say(r.ok ? `${u.username} is now ${next}` : r.error || "It was not saved.", !r.ok); if (r.ok) reload();
  };
  const acts = (u) => <>
    <IconBtn label={`Edit ${u.username}`} icon={Pencil} disabled={!u.mayEdit} title={u.mayEdit ? "Edit" : "Only the Owner can change an Admin or an Owner"} onClick={() => setOpen({ what: "edit", user: u })} />
    <IconBtn label={`Manage access of ${u.username}`} title="Manage access" icon={SlidersHorizontal} disabled={!u.mayChange || ["owner", "admin"].includes(slug(u.role))} onClick={() => setOpen({ what: "access", user: u })} />
    <IconBtn label={`Reset password of ${u.username}`} title="Reset password" icon={KeyRound} disabled={!u.mayChange} onClick={() => setOpen({ what: "password", user: u })} />
    <IconBtn label={`${/^blocked$/i.test(u.status) ? "Unblock" : "Block"} ${u.username}`} title={/^blocked$/i.test(u.status) ? "Unblock" : "Block"} icon={/^blocked$/i.test(u.status) ? Check : Ban} disabled={!u.mayChange || busy === u.username} onClick={() => block(u)} />
    <IconBtn label={`Delete ${u.username}`} title="Delete" look="bad" icon={Trash2} disabled={!u.mayChange} onClick={() => setOpen({ what: "delete", user: u })} />
  </>;
  const tick = (u) => <label className="ad-tick"><input type="checkbox" className="ad-check" checked={picked.has(u.username)} onChange={() => pick(u)} aria-label={`Choose ${u.username}`} /></label>;
  const close = () => { setOpen(null); if (path === "new=1") go("a-users", "", true); };

  return (
    <div className={`ad-page${chosen.length ? " ad-room" : ""}`}>
      <div className="ad-bar">
        <Find value={q} onChange={setQ} label="Search name, user ID or email" />
        <Pick label="Role" value={role} onChange={setRole} options={[["", "All roles"], ...roles.map((r) => [r.id, r.name])]} />
        <Pick label="Department" value={dept} onChange={setDept} options={[["", "All departments"], ...[...new Set(users.map((u) => u.dept).filter(Boolean))].sort()]} />
        <Pick label="Status" value={status} onChange={setStatus} options={[["", "Active and blocked"], "Active", "Blocked"]} />
        <Pick label="Sort" value={sort} onChange={setSort} options={SORTS} />
        <span><IconBtn label="Cards" icon={LayoutGrid} aria-pressed={view === "cards"} onClick={() => turn("cards")} style={{ display: "inline-grid" }} /><IconBtn label="Table" icon={Table2} aria-pressed={view === "table"} onClick={() => turn("table")} style={{ display: "inline-grid" }} /></span>
        <span className="ad-gap" />
        <Btn look="main" icon={UserPlus} onClick={() => setOpen({ what: "edit", user: null })}>Add user</Btn>
      </div>
      <p className="ad-note" aria-live="polite">{shown.length} of {users.length} users</p>

      {!shown.length ? <Empty title="No user matches"><Btn onClick={() => { setQ(""); setRole(""); setDept(""); setStatus(""); }}>Clear search and filters</Btn></Empty>
        : view === "cards" ? <div className="ad-grid">{now.map((u) => (
          <article key={u.username} className={`ad-card ad-lift ad-user lk-tile${picked.has(u.username) ? " picked" : ""}`}>
            <div className="ad-who"><Avatar name={u.fullName || u.username} /><div><strong>{u.fullName || u.username}{u.username === me.username && " (you)"}</strong><small>{u.username}</small></div>{tick(u)}</div>
            <div className="ad-pills"><Pill colour={roleOf(u)?.colour}>{u.role}</Pill><Pill tone={statusTone(u.status)}>{u.status}</Pill></div>
            <dl className="ad-facts"><dt>Department</dt><dd>{u.dept || "–"}</dd><dt>Systems</dt><dd>{u.systems}</dd><dt>Last login</dt><dd>{timeText(u.lastLogin)}</dd></dl>
            <div className="ad-acts">{acts(u)}</div>
          </article>
        ))}</div>
          : <div className="ad-card ad-table lk-enter"><table><thead><tr><th>Choose</th><th>Name</th><th>User ID</th><th>Department</th><th>Role</th><th>Status</th><th>Systems</th><th>Last login</th><th>Actions</th></tr></thead>
            <tbody>{now.map((u) => <tr key={u.username}><td>{tick(u)}</td><td><strong>{u.fullName || "–"}</strong></td><td>{u.username}</td><td>{u.dept || "–"}</td><td><Pill colour={roleOf(u)?.colour}>{u.role}</Pill></td><td><Pill tone={statusTone(u.status)}>{u.status}</Pill></td><td>{u.systems}</td><td>{timeText(u.lastLogin)}</td><td><span style={{ display: "flex" }}>{acts(u)}</span></td></tr>)}</tbody></table></div>}
      {pages > 1 && <nav className="ad-bar" aria-label="Pages"><IconBtn label="Previous page" icon={ChevronLeft} disabled={!at} onClick={() => setPage(at - 1)} /><span>Page {at + 1} of {pages}</span><IconBtn label="Next page" icon={ChevronRight} disabled={at >= pages - 1} onClick={() => setPage(at + 1)} /></nav>}

      {chosen.length > 0 && createPortal(<div className="ad ad-card ad-bulk" style={look} role="region" aria-label="Chosen users"><strong>{chosen.length} chosen</strong><Btn onClick={() => setOpen({ what: "bulk", kind: "role" })}>Change role</Btn><Btn onClick={() => setOpen({ what: "bulk", kind: "give" })}>Give access</Btn><Btn onClick={() => setOpen({ what: "bulk", kind: "remove" })}>Remove access</Btn><Btn look="bad" onClick={() => setOpen({ what: "bulk", kind: "block" })}>Block</Btn><span className="ad-gap" /><Btn look="text" onClick={() => setPicked(new Set(shown.map((u) => u.username)))}>Choose all {shown.length}</Btn><Btn look="text" onClick={() => setPicked(new Set())}>Clear</Btn></div>, document.body)}

      {open?.what === "edit" && <UserPanel user={open.user} users={users} mayGive={mayGive} onClose={close} onSaved={reload} />}
      {open?.what === "access" && <ManageAccess user={open.user} role={roleOf(open.user)} onClose={close} onSaved={reload} />}
      {open?.what === "password" && <ResetPassword user={open.user} onClose={close} onSaved={reload} />}
      {open?.what === "delete" && <Delete user={open.user} onClose={close} onSaved={reload} />}
      {open?.what === "bulk" && <Bulk kind={open.kind} users={chosen} mayGive={mayGive} onClose={close} onSaved={() => { setPicked(new Set()); reload(); }} />}
    </div>
  );
}

function Delete({ user, onClose, onSaved }) {
  const { api, say } = useAdmin(), [typed, setTyped] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async (e) => {
    e.preventDefault(); setBusy(true);
    const r = await api("deleteUser", { username: user.username, confirm: typed.trim() });
    setBusy(false);
    if (!r.ok) return setError(r.error || "It was not deleted. Try again.");
    say(`${user.username} deleted`); onSaved(); onClose();
  };
  return (
    <Sheet small title={`Delete ${user.fullName || user.username}?`} onClose={onClose} foot={(close) => <><Btn onClick={close}>Cancel</Btn><Btn look="bad full" type="submit" form="ad-delete" busy={busy} disabled={typed.trim() !== user.username}>Delete user</Btn></>}>
      <p>This user is logged out at once and cannot log in any more. The entries in the Activity Log stay.</p>
      <form id="ad-delete" onSubmit={run}><Field label={`Type the user ID ${user.username} to confirm`} error={error}>{(p) => <input {...p} value={typed} onChange={(e) => { setTyped(e.target.value); setError(""); }} autoComplete="off" autoCapitalize="none" spellCheck={false} />}</Field></form>
    </Sheet>
  );
}

const WHAT = { role: ["Change role", "Change role"], give: ["Give access to systems", "Give access"], remove: ["Remove access to systems", "Remove access"], block: ["Block users", "Block"] };
function Bulk({ kind, users, mayGive, onClose, onSaved }) {
  const { api, say } = useAdmin(), systems = useLoad("access/systems"), needs = kind === "give" || kind === "remove", [role, setRole] = useState(""), [ids, setIds] = useState(new Set()), [q, setQ] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [result, setResult] = useState(null);
  const no = users.filter((u) => !u.mayChange || (needs && ["owner", "admin"].includes(slug(u.role))));
  const run = async () => {
    setBusy(true); setError("");
    const r = await api("bulkUsers", { what: kind, role, systems: [...ids], usernames: users.map((u) => u.username) });
    setBusy(false);
    if (!r.ok) return setError(r.error || "It was not saved. Try again.");
    onSaved(); setResult(r);
    if (!r.skipped.length) { say(`${r.done.length} ${r.done.length === 1 ? "user" : "users"} changed`); onClose(); }
  };
  if (result) return <Sheet small title={`${result.done.length} changed, ${result.skipped.length} skipped`} onClose={onClose} foot={(close) => <Btn look="main" onClick={close}>Done</Btn>}><ul className="ad-log ad-card">{result.skipped.map((s) => <li key={s.username}><div><strong>{s.username}</strong><br />{s.reason}</div></li>)}</ul></Sheet>;
  return (
    <Sheet small title={WHAT[kind][0]} hint={`${users.length} chosen: ${users.map((u) => u.username).join(", ")}`} onClose={onClose} foot={(close) => <><Btn onClick={close}>Cancel</Btn><Btn look={kind === "block" ? "bad full" : "main"} busy={busy} disabled={no.length === users.length || (kind === "role" && !role) || (needs && !ids.size)} onClick={run}>{WHAT[kind][1]}</Btn></>}>
      {error && <div className="ad-card ad-error" role="alert">{error}</div>}
      {no.length > 0 && <p className="ad-note">You may not change these, so they are skipped: <strong>{no.map((u) => u.username).join(", ")}</strong></p>}
      {kind === "role" && <Field label="New role">{(p) => <select {...p} value={role} onChange={(e) => setRole(e.target.value)}><option value="">Choose a role</option>{mayGive.map((r) => <option key={r}>{r}</option>)}</select>}</Field>}
      {kind === "block" && <p>Every login of these users ends at once.</p>}
      {needs && <Load of={systems} what="the systems">{(d) => <SystemTicks systems={d.systems} ids={ids} setIds={setIds} q={q} setQ={setQ} />}</Load>}
    </Sheet>
  );
}
export function SystemTicks({ systems, ids, setIds, q, setQ }) {
  const list = systems.filter((s) => `${s.name} ${(s.depts || []).join(" ")}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  const turn = (id) => { const n = new Set(ids); if (!n.delete(id)) n.add(id); setIds(n); };
  return <><Find value={q} onChange={setQ} label="Search system or department" /><div className="ad-card ad-scroll">{list.map((s) => <label key={s._id} className="ad-line"><input type="checkbox" className="ad-check" checked={ids.has(s._id)} onChange={() => turn(s._id)} /><span>{s.name}</span></label>)}{!list.length && <p className="ad-note">No system matches.</p>}</div><span className="ad-note" aria-live="polite">{ids.size} chosen</span></>;
}

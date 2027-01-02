// Add or edit a user: details, role, systems, and a summary before saving.
import { useState } from "react";
import { shake } from "../motion";
import { AccessEditor, changesOf, ownOf } from "./Access";
import { Btn, Changes, Field, Icon, Load, Sheet, useAdmin, useLoad } from "./kit";
import { PasswordField } from "./PasswordField";
import { SCOPES, isAdminRole, resultOf, slug, strength } from "./rules";

const STEPS = ["Details", "Role", "Systems", "Summary"];
const LABELS = { fullName: "Name", username: "User ID", email: "Email", mobile: "Mobile", dept: "Department", employee: "Employee", status: "Status", role: "Role", scope: "Scores" };
const scopeWord = (v) => SCOPES.find(([x]) => x === v)?.[1] || "As the role says";

export function UserPanel(props) { // user: null = a new one
  const roles = useLoad("access/roles"), systems = useLoad(props.user ? "access/user" : "access/systems", props.user ? { username: props.user.username } : {});
  const bad = roles.error ? roles : systems;
  if (!roles.data || !systems.data) return <Sheet title={props.user ? "Edit user" : "Add user"} onClose={props.onClose}><Load of={{ ...bad, data: null }} what="the form" /></Sheet>;
  return <Form {...props} roles={roles.data.roles} systems={systems.data.systems.map((s) => ({ ...s, id: s.id || s._id }))} />;
}

function Form({ user, users, mayGive, roles, systems, onClose, onSaved }) {
  const { api, say, depts, employees } = useAdmin(), fixed = user && !user.mayChange; // own details: role, status and systems stay
  const [start] = useState(() => ({ fullName: "", username: "", email: "", mobile: "", dept: "", employee: "", status: "Active", role: "Employee", scope: "", ...Object.fromEntries(Object.entries(user || {}).filter(([k]) => k in LABELS)) }));
  const [f, setF] = useState(start), [password, setPassword] = useState(""), [own0] = useState(() => (user ? ownOf(systems) : Object.fromEntries(systems.map((s) => [s.id, null])))), [own, setOwn] = useState(own0);
  const [step, setStep] = useState(0), [seen, setSeen] = useState({}), [busy, setBusy] = useState(false), [error, setError] = useState(""), [made, setMade] = useState(false);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target ? e.target.value : e }); setSeen({ ...seen, [k]: false }); setError(""); }, left = (k) => () => setSeen((s) => ({ ...s, [k]: true }));
  const role = roles.find((r) => slug(r.name) === slug(f.role)), others = users.filter((u) => u.username !== user?.username), low = (v) => String(v || "").trim().toLowerCase();

  const wrong = {
    fullName: !f.fullName.trim() && "Write the full name.",
    username: !user && (!/^[\w.@-]{2,60}$/.test(f.username.trim()) ? "2 to 60 letters, numbers, dots, - or _, without spaces." : others.some((u) => [low(u.username), low(u.email)].includes(low(f.username))) && "This user ID is already used."),
    email: f.email.trim() && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim()) ? "This email address is not complete." : others.some((u) => [low(u.username), low(u.email)].includes(low(f.email))) && "This email is already used by another user."),
    mobile: f.mobile.trim() && !/^\+?[\d\s-]{10,16}$/.test(f.mobile.trim()) && "Write a mobile number with at least 10 digits.",
    password: (password || !user) && strength(password) < 2 && "At least 8 characters, with a letter and a number.",
  };
  const show = (k) => (seen[k] && wrong[k]) || undefined, ok = !Object.values(wrong).some(Boolean);
  const { send, words } = changesOf(systems, own0, own);
  const fields = Object.keys(LABELS).filter((k) => String(f[k]).trim() !== String(start[k]).trim() || (!user && f[k] && k !== "scope"));
  const list = [...fields.map((k) => ({ field: LABELS[k], from: user ? (k === "scope" ? scopeWord(start[k]) : start[k]) : "", to: k === "scope" ? scopeWord(f[k]) : f[k] })), ...(password ? [{ field: "Password", from: "", to: user ? "a new one, to be changed at the next login" : "to be changed at the first login" }] : []), ...(isAdminRole(f.role) ? [] : words)];
  if (user && fixed && password) list.find((c) => c.field === "Password").to = "a new one";

  const goTo = (n) => {
    if (n > 0 && !ok) { setStep(0); setSeen({ fullName: 1, username: 1, email: 1, mobile: 1, password: 1 }); setTimeout(() => { const el = document.querySelector(".ad-sheet [aria-invalid=true]"); el?.focus(); shake(el?.closest(".ad-field")); }, 30); return; }
    setStep(n);
  };
  const save = async () => {
    setBusy(true); setError("");
    const username = user?.username || f.username.trim(), body = { username, ...(password && { password }) };
    for (const k of user ? fields : Object.keys(LABELS)) if (k !== "username") body[k] = String(f[k]).trim();
    if (!made) {
      const r = await api(user ? "updateUser" : "createUser", body);
      if (!r.ok) { setBusy(false); return setError(r.error || "It was not saved. Try again."); }
      setMade(true); onSaved(); // a second try then only saves the systems
    }
    if (send.length && !isAdminRole(f.role)) {
      const r = await api("access/save", { username, changes: send });
      if (!r.ok) { setBusy(false); return setError(`The user is saved, but the systems are not: ${r.error || "try again."}`); }
    }
    say(user ? `${username} saved` : `${username} added`); onSaved(); onClose();
  };
  const steps = fixed ? [0, 3] : [0, 1, 2, 3], at = steps.indexOf(step);

  return (
    <Sheet wide={step === 2} title={user ? `Edit ${user.fullName || user.username}` : "Add user"} hint={user ? user.username : undefined} onClose={onClose} before={() => !list.length || made || (!user && !f.fullName && !f.username && !password) || window.confirm("Close without saving?")}
      foot={<>{at > 0 && <Btn disabled={busy} onClick={() => goTo(steps[at - 1])}>Back</Btn>}{step === 3 ? <Btn look="main" busy={busy} disabled={!list.length} onClick={save}>{user ? "Save changes" : "Add user"}</Btn> : <Btn look="main" onClick={() => goTo(steps[at + 1])}>Next</Btn>}</>}>
      <ol className="ad-steps">{steps.map((n) => <li key={n}><button type="button" aria-current={n === step ? "step" : undefined} onClick={() => goTo(n)}>{STEPS[n]}</button></li>)}</ol>
      {error && <div className="ad-card ad-error" role="alert">{error}</div>}
      <div className="ad-step" key={step}>
        {step === 0 && <>
          <div className="ad-two">
            <Field label="Full name" error={show("fullName")}>{(p) => <input {...p} value={f.fullName} onChange={set("fullName")} onBlur={left("fullName")} autoComplete="off" />}</Field>
            <Field label="User ID" error={show("username")} hint={user ? "Cannot be changed" : "Used to log in"}>{(p) => <input {...p} value={f.username} disabled={!!user} onChange={set("username")} onBlur={left("username")} autoComplete="off" autoCapitalize="none" spellCheck={false} />}</Field>
            <Field label="Email" error={show("email")}>{(p) => <input {...p} type="email" value={f.email} onChange={set("email")} onBlur={left("email")} autoComplete="off" />}</Field>
            <Field label="Mobile" error={show("mobile")}>{(p) => <input {...p} type="tel" value={f.mobile} onChange={set("mobile")} onBlur={left("mobile")} autoComplete="off" />}</Field>
            <Field label="Department">{(p) => <select {...p} value={f.dept} disabled={fixed} onChange={set("dept")}><option value="">Not chosen</option>{[...new Set([...depts, f.dept].filter(Boolean))].map((d) => <option key={d}>{d}</option>)}</select>}</Field>
            <Field label="Status" hint={fixed ? "You cannot change your own status" : undefined}>{(p) => <select {...p} value={f.status} disabled={fixed} onChange={set("status")}><option>Active</option><option>Blocked</option></select>}</Field>
          </div>
          <Field label="Employee in the scores" hint="Links this login to the person's own score and pending work.">{(p) => <select {...p} value={f.employee} disabled={fixed} onChange={set("employee")}><option value="">Not linked</option>{f.employee && !employees.some((e) => e.name === f.employee) && <option>{f.employee}</option>}{employees.map((e) => <option key={e.name} value={e.name}>{e.name} ({e.dept})</option>)}</select>}</Field>
          <PasswordField label={user ? "New password (empty = keep the old one)" : "Password"} value={password} onChange={(v) => { setPassword(v); setSeen({ ...seen, password: false }); }} error={show("password")} hint={user && fixed ? undefined : "The user has to choose an own password at the next login."} />
        </>}
        {step === 1 && <>
          <div className="ad-choice">{roles.filter((r) => mayGive.includes(r.name) || slug(r.name) === slug(f.role)).map((r) => (
            <button key={r.id} type="button" className="ad-card ad-lift" aria-pressed={slug(f.role) === r.id} onClick={() => set("role")(r.name)}><span className="ad-badge" style={{ "--c": r.colour }}><Icon name={r.icon} /></span><span><strong>{r.name}</strong><small>{r.description}</small></span></button>
          ))}</div>
          {!isAdminRole(f.role) && <Field label="Whose scores" hint={f.scope ? "Only for this person" : `The role says: ${scopeWord(role?.data)}`}>{(p) => <select {...p} value={f.scope} onChange={set("scope")}><option value="">As the role says</option>{SCOPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>}
          {!isAdminRole(f.role) && (f.scope || role?.data) === "own" && !f.employee && <p className="ad-note">No employee is linked yet, so this person sees no score. Choose the employee under Details.</p>}
          {!isAdminRole(f.role) && (f.scope || role?.data) === "department" && !f.dept && <p className="ad-note">No department is chosen yet, so this person sees no score. Choose it under Details.</p>}
        </>}
        {step === 2 && <AccessEditor systems={systems} role={role} dept={f.dept} value={own} onChange={setOwn} />}
        {step === 3 && <><h3>{list.length ? "Check before saving" : "Nothing has been changed"}</h3><Changes list={list} />
          {!isAdminRole(f.role) && !fixed && <p className="ad-note">{systems.filter((s) => resultOf({ role, system: s, own: own[s.id], dept: f.dept }).has.size).length} systems can be opened after saving.</p>}</>}
      </div>
    </Sheet>
  );
}

export function ResetPassword({ user, onClose, onSaved }) {
  const { api, say } = useAdmin(), [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const save = async () => {
    if (strength(password) < 2) return setError("At least 8 characters, with a letter and a number.");
    setBusy(true);
    const r = await api("updateUser", { username: user.username, password });
    setBusy(false);
    if (!r.ok) return setError(r.error || "It was not saved. Try again.");
    say(`Password of ${user.username} changed`); onSaved(); onClose();
  };
  return (
    <Sheet small title="Reset password" hint={user.fullName || user.username} onClose={onClose} foot={(close) => <><Btn onClick={close}>Cancel</Btn><Btn look="main" busy={busy} onClick={save}>Reset password</Btn></>}>
      <PasswordField label="New password" value={password} onChange={(v) => { setPassword(v); setError(""); }} error={error} hint="Copy it now: it cannot be shown again. All logins of this user end, and a new password is asked at the next login." />
    </Sheet>
  );
}

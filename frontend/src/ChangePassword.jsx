// The first thing after a login with a password from the Admin: an own one. Nothing else works before that.
import { useState } from "react";
import { Admin, Btn } from "./admin/kit";
import { lookOf } from "./admin/look";
import { strength } from "./admin/rules";
import { PasswordField } from "./admin/PasswordField";

export default function ChangePassword({ t, name, onSave, onCancel }) {
  const [current, setCurrent] = useState(""), [next, setNext] = useState(""), [again, setAgain] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (strength(next) < 2) return setError("The new password needs at least 8 characters, with a letter and a number.");
    if (next !== again) return setError("The two new passwords are not the same.");
    setBusy(true); const r = await onSave(current, next); setBusy(false);
    if (!r.ok) setError(r.error || "It was not saved. Try again.");
  };
  return (
    <Admin.Provider value={{}}>
      <main className="ad" style={{ ...lookOf(t, false), position: "fixed", inset: 0, overflow: "auto", display: "grid", placeItems: "center", padding: 20, background: t.bg, fontFamily: "'Inter','Google Sans','Segoe UI',Roboto,system-ui,sans-serif" }}>
        <form className="ad-card ad-user" style={{ width: "min(430px,100%)", padding: 24 }} onSubmit={save}>
          <h1 style={{ margin: 0, fontSize: 20 }}>Choose your own password</h1>
          <p className="ad-note">{name}, the password from the Admin is only for the first login.</p>
          {error && <div className="ad-card ad-error" role="alert">{error}</div>}
          <PasswordField label="Password from the Admin" value={current} onChange={(v) => { setCurrent(v); setError(""); }} generate={false} meter={false} autoComplete="current-password" />
          <PasswordField label="New password" value={next} onChange={(v) => { setNext(v); setError(""); }} generate={false} hint="At least 8 characters, with a letter and a number." />
          <PasswordField label="New password again" value={again} onChange={(v) => { setAgain(v); setError(""); }} generate={false} meter={false} />
          <Btn look="main" type="submit" busy={busy} disabled={!current || !next || !again}>Save and continue</Btn>
          <Btn look="text" onClick={onCancel}>Back to the login</Btn>
        </form>
      </main>
    </Admin.Provider>
  );
}

import { useState } from "react";
import { Copy, Eye, EyeOff, Wand2 } from "lucide-react";
import { Btn, Field, IconBtn, useAdmin } from "./kit";
import { makePassword, strength } from "./rules";

export function PasswordField({ label, value, onChange, error, hint, generate = true, meter = true, autoComplete = "new-password" }) {
  const { say } = useAdmin() || {}, [show, setShow] = useState(false), n = strength(value), tone = ["var(--border)", "var(--danger)", "var(--warn)", "var(--primary)", "var(--good)"][n];
  return (
    <Field label={label} error={error} hint={hint}>{(p) => <>
      <div className="ad-pass"><input {...p} type={show ? "text" : "password"} value={value} autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)} />
        <IconBtn label={show ? "Hide password" : "Show password"} icon={show ? EyeOff : Eye} onClick={() => setShow(!show)} />
        {generate && value && <IconBtn label="Copy password" icon={Copy} onClick={() => navigator.clipboard.writeText(value).then(() => say?.("Password copied"), () => { setShow(true); say?.("Copy it by hand", true); })} />}</div>
      {meter && value && <div className="ad-meter" role="img" aria-label={`Password strength: ${["", "weak", "fair", "good", "strong"][n]}`}>{[1, 2, 3, 4].map((i) => <i key={i} style={i <= n ? { background: tone } : undefined} />)}</div>}
      {generate && <div><Btn icon={Wand2} onClick={() => { onChange(makePassword()); setShow(true); }}>Generate</Btn></div>}
    </>}</Field>
  );
}


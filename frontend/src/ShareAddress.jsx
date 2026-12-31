// The Google account that a sheet has to be shared with (as Editor) before it opens inside the dashboard, ready to copy.
// The server gives it only to people who may work in systems; everybody else sees what to do to get it.
import { useEffect, useRef, useState } from "react";
import { Check, Copy, LogIn, RefreshCw, UserPlus } from "lucide-react";

let known = ""; // it does not change while the page is open

export default function ShareAddress({ t, api, loggedIn = true, onLogin, style }) {
  const [address, setAddress] = useState(known), [copied, setCopied] = useState(""), [error, setError] = useState(""), text = useRef(null);
  const load = () => {
    setError("");
    api("work/call", { fn: "shareAddress" }).then((r) => {
      if (r.ok && r.data) setAddress((known = r.data));
      else setError(r.ok ? "The server has no Google account set up." : /does not exist/.test(r.error) ? "The server is still updating. Try again in a few minutes." : r.error || "The Gmail could not be loaded.");
    });
  };
  useEffect(() => { if (loggedIn && !known) load(); }, [loggedIn]);
  useEffect(() => { if (!copied) return; const x = setTimeout(() => setCopied(""), 2500); return () => clearTimeout(x); }, [copied]);
  const login = onLogin && (!loggedIn || /log in/i.test(error)), ready = loggedIn && address;
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setCopied("Copied"); } catch { // an older browser: select it, so it can be copied by hand
      getSelection().selectAllChildren(text.current);
      setCopied(document.execCommand("copy") ? "Copied" : "Press Ctrl + C");
    }
  };
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 14px", padding: "12px 16px", border: `1px solid ${t.primary}55`, borderRadius: 12, background: `${t.primary}12`, color: t.text, fontSize: 13, ...style }}>
      <UserPlus size={19} color={t.primary} aria-hidden="true" style={{ flexShrink: 0 }} />
      <div style={{ flex: "1 1 240px", minWidth: 0 }}>
        <div style={{ color: t.sub, marginBottom: 3 }}>To open a sheet here, share it as <b style={{ color: t.text }}>Editor</b> with this Gmail:</div>
        {ready ? <div ref={text} style={{ fontSize: 14, fontWeight: 600, overflowWrap: "anywhere", userSelect: "all" }}>{address}</div>
          : <div role="status" style={{ fontSize: 14, fontWeight: 600, overflowWrap: "anywhere" }}>{!loggedIn ? "Log in to see the Gmail and copy it." : error || "Loading…"}</div>}
      </div>
      {(ready || login || error) && <button className="lk-hover" onClick={ready ? copy : login ? onLogin : load} aria-live="polite" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minWidth: 104, minHeight: 40, padding: "8px 16px", border: "none", borderRadius: 22, background: t.primary, color: t.onPrimary, fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer" }}>
        {ready ? <>{copied === "Copied" ? <Check size={15} /> : <Copy size={15} />} {copied || "Copy"}</> : login ? <><LogIn size={15} /> Log in</> : <><RefreshCw size={15} /> Try again</>}
      </button>}
    </div>
  );
}

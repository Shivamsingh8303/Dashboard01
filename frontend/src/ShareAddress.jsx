// The Google account that a sheet has to be shared with (as Editor) before it opens inside the dashboard, ready to copy.
// The server gives it only to people who may work in systems.
import { useEffect, useRef, useState } from "react";
import { Check, Copy, UserPlus } from "lucide-react";

let known = ""; // it does not change while the page is open

export default function ShareAddress({ t, api, style }) {
  const [address, setAddress] = useState(known), [copied, setCopied] = useState(""), text = useRef(null);
  useEffect(() => { if (!known) api("work/call", { fn: "shareAddress" }).then((r) => { if (r.ok && r.data) setAddress((known = r.data)); }); }, []);
  useEffect(() => { if (!copied) return; const x = setTimeout(() => setCopied(""), 2500); return () => clearTimeout(x); }, [copied]);
  if (!address) return null;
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
        <div ref={text} style={{ fontSize: 14, fontWeight: 600, overflowWrap: "anywhere", userSelect: "all" }}>{address}</div>
      </div>
      <button className="lk-hover" onClick={copy} aria-live="polite" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7, minWidth: 104, minHeight: 40, padding: "8px 16px", border: "none", borderRadius: 22, background: t.primary, color: t.onPrimary, fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer" }}>
        {copied === "Copied" ? <Check size={15} /> : <Copy size={15} />} {copied || "Copy"}
      </button>
    </div>
  );
}

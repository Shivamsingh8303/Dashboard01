// The Task Requests app (Google Apps Script), opened inside the dashboard.
// It stays loaded after closing, so a half-filled form is still there when it is opened again.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Wrench } from "lucide-react";

export const CORRECTION_URL = (import.meta.env.VITE_CORRECTION_URL || "").trim();

export function CorrectionCard({ onOpen }) {
  return (
    <section className="lk-deck closed">
      <button className="lk-deck-bar" onClick={onOpen} aria-haspopup="dialog">
        <span className="lk-deck-icon" aria-hidden="true"><Wrench size={21} /></span>
        <span style={{ minWidth: 0 }}>
          <span className="lk-deck-title">Correction</span>
          <span className="lk-deck-hint">Tap to add or see system requests</span>
        </span>
      </button>
    </section>
  );
}

export function CorrectionPage({ t, open, onClose, url = CORRECTION_URL }) {
  const [used, setUsed] = useState(open), [loading, setLoading] = useState(true);
  const back = useRef(null), close = useRef(onClose);
  close.current = onClose;
  if (open && !used) setUsed(true); // the app is only loaded when it is first needed

  useEffect(() => {
    if (!open) return;
    // The phone's Back button closes this page instead of leaving the dashboard.
    history.pushState({ correction: true }, "");
    const pop = () => close.current(), key = (e) => { if (e.key === "Escape") history.back(); };
    addEventListener("popstate", pop); addEventListener("keydown", key);
    const before = document.activeElement, scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    back.current?.focus();
    return () => { removeEventListener("popstate", pop); removeEventListener("keydown", key); document.body.style.overflow = scroll; before?.focus?.(); };
  }, [open]);

  if (!used) return null;
  const btn = { display: "inline-flex", alignItems: "center", gap: 7, minHeight: 44, padding: "0 12px", border: "none", borderRadius: 10, background: "transparent", color: t.text, fontSize: 14, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", textDecoration: "none" };
  return (
    <div role="dialog" aria-modal="true" aria-label="Correction" style={{ position: "fixed", inset: 0, zIndex: 1000, display: open ? "flex" : "none", flexDirection: "column", background: t.bg, color: t.text }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "calc(4px + env(safe-area-inset-top)) 8px 4px", background: t.card, borderBottom: `1px solid ${t.border}` }}>
        <button ref={back} onClick={() => history.back()} style={btn}><ArrowLeft size={18} /> Dashboard</button>
        <span style={{ flex: 1, textAlign: "center", fontSize: 15, fontWeight: 600 }}>Correction</span>
        {url ? <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open in a new tab" title="Open in a new tab" style={btn}><ExternalLink size={18} /></a> : <span style={{ width: 42 }} />}
      </div>
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        {url ? <>
          {loading && <p role="status" style={{ position: "absolute", inset: "40px 0 auto", margin: 0, textAlign: "center", color: t.sub, fontSize: 14 }}>Opening the requests…</p>}
          <iframe src={url} title="Correction requests" allow="clipboard-write" onLoad={() => setLoading(false)} style={{ position: "relative", display: "block", width: "100%", height: "100%", border: "none" }} />
        </> : <p role="status" style={{ margin: 0, padding: 32, textAlign: "center", color: t.sub, fontSize: 14 }}>This page is not connected yet. The link of the Task Requests app is missing.</p>}
      </div>
    </div>
  );
}

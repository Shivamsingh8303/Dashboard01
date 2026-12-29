// The task requests page (public/correction.html), opened inside the dashboard. Its server part is backend/correction.
// It stays loaded after closing, so a half-filled form is still there when it is opened again.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Wrench } from "lucide-react";
import { SPEED, calm } from "./motion";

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

export function CorrectionPage({ t, apiUrl, token, open, onClose, onExpired }) {
  const [used, setUsed] = useState(open), [loading, setLoading] = useState(true);
  const back = useRef(null), close = useRef(onClose);
  close.current = onClose;
  // Read by the page inside, which is on the same website.
  window.bsmCorrection = { api: apiUrl, token, expired: onExpired };
  useEffect(() => () => { delete window.bsmCorrection; }, []);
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

  const [shown, setShown] = useState(open); // stays a moment longer than `open`, so the page can fade out
  useEffect(() => {
    const id = setTimeout(() => setShown(open), open || calm() ? 0 : SPEED.fast);
    return () => clearTimeout(id);
  }, [open]);

  if (!used) return null;
  const btn = { display: "inline-flex", alignItems: "center", gap: 7, minHeight: 44, padding: "0 12px", border: "none", borderRadius: 10, background: "transparent", color: t.text, fontSize: 14, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", textDecoration: "none" };
  return (
    <div role="dialog" aria-modal="true" aria-label="Correction" className={open ? "lk-over" : "lk-over closing"} style={{ position: "fixed", inset: 0, zIndex: 1000, display: open || shown ? "flex" : "none", flexDirection: "column", background: t.bg, color: t.text }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "calc(4px + env(safe-area-inset-top)) 8px 4px", background: t.card, borderBottom: `1px solid ${t.border}` }}>
        <button ref={back} onClick={() => history.back()} style={btn}><ArrowLeft size={18} /> Dashboard</button>
        <span style={{ flex: 1, textAlign: "center", fontSize: 15, fontWeight: 600 }}>Correction</span>
        <span style={{ width: 118 }} />
      </div>
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        {loading && <div role="status" className="lk-frame-wait"><span className="lk-spinner" /> Opening the requests…</div>}
        <iframe src="/correction.html" title="Correction requests" onLoad={() => setLoading(false)} className={loading ? "lk-frame" : "lk-frame ready"} />
      </div>
    </div>
  );
}

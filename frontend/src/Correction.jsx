// The task requests (public/correction.html), as a page of the dashboard. Its server part is backend/correction.
// It stays loaded when another page opens, so a half-filled form is still there on the way back.
import { useEffect, useState } from "react";
import { ArrowRight, Wrench } from "lucide-react";

export const CorrectionCard = ({ onOpen }) => (
  <button type="button" className="ui-card ui-go" onClick={onOpen} style={{ "--c": "var(--ui-hue-correction)" }}>
    <i aria-hidden="true"><Wrench size={20} /></i><span><strong>Correction</strong><small>Add or see system requests</small></span><ArrowRight size={18} aria-hidden="true" />
  </button>
);

export function CorrectionPage({ apiUrl, token, open, dark, onExpired }) {
  const [used, setUsed] = useState(open), [loading, setLoading] = useState(true);
  // Read by the page inside, which is on the same website. It adds `theme` to this object, so the object stays the same.
  window.bsmCorrection = Object.assign(window.bsmCorrection || {}, { api: apiUrl, token, expired: onExpired });
  useEffect(() => () => { delete window.bsmCorrection; }, []);
  useEffect(() => { window.bsmCorrection?.theme?.(dark); }, [dark]);
  if (open && !used) setUsed(true); // it is only loaded when it is first needed
  if (!used) return null;
  return (
    <div className="ui-inside" hidden={!open}>
      {loading && <div role="status" className="lk-frame-wait"><span className="lk-spinner" /> Opening the requests…</div>}
      <iframe src="/correction.html" title="Correction requests" onLoad={() => setLoading(false)} className={loading ? "lk-frame" : "lk-frame ready"} />
    </div>
  );
}

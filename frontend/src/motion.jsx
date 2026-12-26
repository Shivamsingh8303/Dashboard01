// Shared motion for the dashboard. Everything here is visual only.
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

export const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// Keeps its children on screen for a moment after `open` turns false, so they can animate out.
export function Reveal({ open, ms = 160, children }) {
  const [shown, setShown] = useState(open);
  const last = useRef(children);
  if (open) last.current = children;
  useEffect(() => {
    if (open) { setShown(true); return; }
    const id = setTimeout(() => setShown(false), calm() ? 0 : ms);
    return () => clearTimeout(id);
  }, [open, ms]);
  if (!open && !shown) return null;
  return <div className={open ? "lk-reveal" : "lk-reveal lk-closing"} aria-hidden={open ? undefined : true}>{last.current}</div>;
}

// Three bars that turn into a cross.
export const MenuIcon = ({ open }) => <span className={open ? "lk-burger open" : "lk-burger"} aria-hidden="true"><i /><i /><i /></span>;

// Counts up to a value such as "26,321", "-15.76" or "90.7%", and always ends on exactly that text.
export function CountUp({ value }) {
  const text = String(value), target = Number(text.replace(/[,%]/g, ""));
  const decimals = (text.split(".")[1] || "").replace(/\D/g, "").length;
  const [now, setNow] = useState(null); // null = show the real text
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    if (!Number.isFinite(target) || calm() || start === target || document.hidden) { from.current = target || 0; setNow(null); return; }
    let id, t0;
    const step = (ts) => {
      t0 ??= ts;
      const p = Math.min(1, (ts - t0) / 700), v = start + (target - start) * (1 - (1 - p) ** 3);
      from.current = v;
      if (p < 1) { setNow(v); id = requestAnimationFrame(step); } else { from.current = target; setNow(null); }
    };
    id = requestAnimationFrame(step);
    const settle = setTimeout(() => { cancelAnimationFrame(id); from.current = target; setNow(null); }, 1200); // a paused tab never keeps a half-way number
    return () => { cancelAnimationFrame(id); clearTimeout(settle); };
  }, [target]);
  if (now === null) return text;
  return now.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + (text.endsWith("%") ? "%" : "");
}

// Changes the theme with a circle that grows out of the pressed button.
export function switchTheme(button, apply) {
  if (!document.startViewTransition || calm()) { apply(); return; }
  const r = button.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const size = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  document.startViewTransition(() => flushSync(apply)).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${size}px at ${x}px ${y}px)`] },
      { duration: 450, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
    );
  }).catch(() => { /* the theme has changed; only the effect was skipped */ });
}

// Shown while the first data load runs: the shape of the page instead of an empty screen.
export function LoadingPage({ t }) {
  return (
    <div style={{ minHeight: "100vh", padding: "28px 24px", boxSizing: "border-box", fontFamily: "'Inter',sans-serif", background: t.bg }}>
      <style>{`body{margin:0}${motionCss(t)}`}</style>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div role="status" style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 24 }}>
          <span className="lk-spinner" />
          <span>
            <span style={{ display: "block", color: t.text, fontWeight: 600, fontSize: 16 }}>Loading data from Database…</span>
            <span style={{ display: "block", color: t.sub, fontSize: 13, marginTop: 4 }}>This may take a few seconds for large datasets</span>
          </span>
        </div>
        <div aria-hidden="true" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fill,minmax(140px,1fr))" }}>
          {Array.from({ length: 8 }, (_, i) => <div key={i} className="lk-skeleton" style={{ height: 130 }} />)}
          <div className="lk-skeleton" style={{ height: 260, gridColumn: "1/-1" }} />
        </div>
      </div>
    </div>
  );
}

export const motionCss = (t) => `
  @keyframes lkSpin{to{transform:rotate(360deg)}}
  @keyframes lkShine{to{transform:translateX(100%)}}
  @keyframes lkPopOut{to{opacity:0;transform:translateY(-6px) scale(.96)}}
  @keyframes lkPopScale{from{opacity:0;transform:translateY(-8px) scale(.94)}}
  @keyframes lkFade{from{opacity:0}}
  @keyframes lkFadeOut{to{opacity:0}}
  @keyframes lkPage{from{opacity:0;transform:translateY(14px)}}
  @keyframes lkTurnIn{from{opacity:0;transform:rotate(-90deg) scale(.4)}}
  @keyframes lkRing{20%{transform:rotate(14deg)}40%{transform:rotate(-11deg)}60%{transform:rotate(7deg)}80%{transform:rotate(-4deg)}}
  @keyframes lkBar{from{transform:translateY(-50%) scaleY(0)}}
  @keyframes lkSlideIn{from{opacity:0;transform:translateX(-14px)}}
  .lk-spinner{width:34px;height:34px;flex:none;border:3px solid ${t.border};border-top-color:${t.primary};border-radius:50%;animation:lkSpin .7s linear infinite}
  .lk-skeleton{position:relative;overflow:hidden;border-radius:16px;background:${t.track}}
  .lk-skeleton::after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(90deg,transparent,${t.card}99,transparent);animation:lkShine 1.4s ease-in-out infinite}

  /* popups: open from their button, and close instead of vanishing */
  .lk-reveal{display:contents}
  .lk-reveal .lk-pop,.lk-reveal .lk-daterange-pop{transform-origin:top right;animation:lkPopScale .22s cubic-bezier(.16,1,.3,1) backwards!important}
  .lk-reveal .lk-multiselect-menu{transform-origin:top left}
  .lk-reveal.lk-closing>*{pointer-events:none}
  .lk-reveal.lk-closing .lk-pop,.lk-reveal.lk-closing .lk-daterange-pop{animation:lkPopOut .16s ease-in both!important}
  .lk-backdrop{animation:lkFade .25s ease-out backwards}
  .lk-reveal.lk-closing .lk-backdrop{animation:lkFadeOut .25s ease-in both}

  /* menu icon */
  .lk-burger{position:relative;display:block;width:20px;height:20px}
  .lk-burger i{position:absolute;left:1px;right:1px;top:9px;height:2px;border-radius:2px;background:currentColor;transition:transform .3s cubic-bezier(.4,0,.2,1),opacity .15s ease}
  .lk-burger i:nth-child(1){transform:translateY(-6px)}
  .lk-burger i:nth-child(3){transform:translateY(6px)}
  .lk-burger.open i:nth-child(1){transform:rotate(45deg)}
  .lk-burger.open i:nth-child(2){opacity:0;transform:scaleX(0)}
  .lk-burger.open i:nth-child(3){transform:rotate(-45deg)}
  .lk-drawer-close{display:none}

  .lk-page{display:flex;flex-direction:column;gap:20px;min-width:0;animation:lkPage .35s cubic-bezier(.16,1,.3,1) backwards}
  .lk-kpi-val{font-variant-numeric:tabular-nums}
  .lk-kpi-icon,.lk-nav-item svg,.lk-spin-hover svg{transition:transform .3s cubic-bezier(.16,1,.3,1)}
  .lk-nav-mark{animation:lkBar .25s cubic-bezier(.16,1,.3,1) backwards}
  .lk-theme-icon{display:grid;animation:lkTurnIn .4s cubic-bezier(.16,1,.3,1) backwards}
  @media(hover:hover){
    .lk-kpi-card:hover .lk-kpi-icon{transform:scale(1.12) rotate(-6deg)}
    .lk-nav-item:hover svg{transform:scale(1.15)}
    .lk-spin-hover:hover:enabled svg{transform:rotate(90deg)}
    .lk-bell:hover svg{animation:lkRing .6s ease}
  }
  button:focus-visible,select:focus-visible,tr:focus-visible{outline:2px solid ${t.primary};outline-offset:2px}
  tr:focus-visible{outline-offset:-2px}
  ::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}

  @media(max-width:860px){
    .lk-sidebar{visibility:hidden;transition:transform .3s cubic-bezier(.4,0,.2,1),visibility 0s .3s!important}
    .lk-sidebar.open{visibility:visible;transition:transform .3s cubic-bezier(.16,1,.3,1)!important}
    .lk-sidebar.open .lk-nav-item{animation:lkSlideIn .35s cubic-bezier(.16,1,.3,1) calc(60ms + var(--i,0)*25ms) backwards}
    .lk-drawer-close{display:grid;place-items:center;position:absolute;top:6px;right:6px;width:38px;height:38px;border:none;border-radius:10px;background:${t.hover};color:${t.text};cursor:pointer;z-index:1}
  }
  @media(max-width:640px){
    .lk-page{gap:14px}
    /* filters and cards sit two in a row, so the page starts higher up */
    .lk-filters{grid-template-columns:repeat(2,minmax(0,1fr))!important}
    .lk-filters>span{grid-column:1/-1}
    .lk-filters>select{min-height:44px}
    .lk-date-button{overflow:hidden}
    .lk-multiselect+.lk-multiselect .lk-multiselect-menu{left:auto!important;right:0!important}
    .lk-reveal .lk-multiselect+.lk-multiselect .lk-multiselect-menu{transform-origin:top right}
  }
  @media(prefers-reduced-motion:reduce){
    *,*::before,*::after{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important;transition-delay:0s!important}
  }
`;

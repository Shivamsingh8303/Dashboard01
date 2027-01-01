// Shared motion for the dashboard. Everything here is visual only.
import { Component, createContext, createRef, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";

export const calm = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// The one set of timings (ms) and curves. In CSS use var(--lk-fast), var(--lk-ease) and so on.
export const SPEED = { fast: 160, base: 240, slow: 420, chart: 500, count: 700 };
export const EASE = { out: "cubic-bezier(.16,1,.3,1)", move: "cubic-bezier(.4,0,.2,1)", spring: "cubic-bezier(.34,1.56,.64,1)" };

// Spread on a Recharts Bar, Line, Area or Pie. Recharts animates in JavaScript, so the CSS rule below cannot calm it.
export const chartMotion = () => ({ isAnimationActive: !calm(), animationBegin: 0, animationDuration: SPEED.chart, animationEasing: "ease-out" });

// Turns off movement for people who ask their device for less of it. Put it in every page's stylesheet.
// The repeated :root makes it win over the !important rules in motionCss.
export const calmCss = `
  @media(prefers-reduced-motion:reduce){
    :root:root:root:root *,:root:root:root:root *::before,:root:root:root:root *::after{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important;transition-delay:0s!important}
  }
`;

// Keeps its children on screen for a moment after `open` turns false, so they can animate out.
export function Reveal({ open, ms = SPEED.fast, children }) {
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

const onScreen = (el) => { const r = el?.getBoundingClientRect(); return !!r && r.bottom > 0 && r.top < window.innerHeight; };

// Counts up to a value such as "26,321", "-15.76" or "90.7%", and always ends on exactly that text.
// Only numbers that can be seen are counted, so a long table stays smooth on a phone.
export function CountUp({ value }) {
  const text = String(value), target = Number(text.replace(/[,%]/g, ""));
  const decimals = (text.split(".")[1] || "").replace(/\D/g, "").length;
  const [now, setNow] = useState(null); // null = show the real text
  const from = useRef(0), box = useRef(null);
  useEffect(() => {
    const start = from.current;
    if (!Number.isFinite(target) || calm() || start === target || document.hidden || !onScreen(box.current)) { from.current = target || 0; setNow(null); return; }
    let id, t0, drawn = 0;
    const step = (ts) => {
      t0 ??= ts;
      const p = Math.min(1, (ts - t0) / SPEED.count), v = start + (target - start) * (1 - (1 - p) ** 3);
      from.current = v;
      if (p < 1) { if (ts - drawn >= 48) { drawn = ts; setNow(v); } id = requestAnimationFrame(step); } // 20 steps a second look the same and keep a table of these smooth on a phone
      else { from.current = target; setNow(null); }
    };
    id = requestAnimationFrame(step);
    const settle = setTimeout(() => { cancelAnimationFrame(id); from.current = target; setNow(null); }, SPEED.count + 500); // a paused tab never keeps a half-way number
    return () => { cancelAnimationFrame(id); clearTimeout(settle); };
  }, [target]);
  return <span ref={box}>{now === null ? text : now.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + (text.endsWith("%") ? "%" : "")}</span>;
}

// The mark beside the open menu item. A new one is drawn in the new item, starting from where the old one stood.
// `place` is a ref that outlives it.
export function NavMark({ place, color }) {
  const mark = useRef(null);
  useLayoutEffect(() => {
    const top = mark.current.parentElement.offsetTop + mark.current.parentElement.offsetHeight / 2, from = place.current;
    place.current = top;
    if (from == null || from === top || calm()) return;
    mark.current.animate({ transform: [`translateY(calc(-50% + ${from - top}px))`, "translateY(-50%)"] }, { duration: SPEED.slow, easing: EASE.out });
  }, []);
  return <span ref={mark} style={{ position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)", width: 3, height: 18, borderRadius: 3, background: color }} />;
}

// "next" or "back" once a month has been changed, so its days slide in from that side; "" before that.
// The picker sets its first month while it opens: that is not a change.
export function useMonthTurn(view) {
  const [born] = useState(() => performance.now()), at = useRef({ time: view.getTime(), turn: "" });
  if (view.getTime() !== at.current.time) at.current = { time: view.getTime(), turn: performance.now() - born < SPEED.base ? "" : view.getTime() > at.current.time ? "next" : "back" };
  return at.current.turn;
}

// The id of somebody whom new data has just brought to first place, until `done` is called; otherwise null.
// `plain` = no filter is on. Sharing the top score already is not news, and neither is a filter.
export function useNewLeader(ranked, stamp, plain) {
  const was = useRef(null);
  const [news, setNews] = useState(null);
  useEffect(() => {
    if (!plain || !ranked.length) return;
    const before = was.current, { id, score } = ranked[0];
    was.current = { stamp, top: new Set(ranked.filter((r) => r.score === score).map((r) => r.id)) };
    if (before && before.stamp !== stamp && !before.top.has(id)) setNews(id);
  }, [ranked, stamp, plain]);
  return [news, () => setNews(null)];
}

// A small burst from the element it sits in (which needs position: relative), as soon as that is on the screen.
export function Confetti({ go, onDone, colors }) {
  const spot = useRef(null);
  const [at, setAt] = useState(null);
  useEffect(() => {
    if (!go) return;
    if (calm()) { onDone(); return; }
    let id;
    const seen = new IntersectionObserver((es) => {
      if (!es.at(-1).isIntersecting) return;
      seen.disconnect();
      id = setTimeout(() => { // after the row has slid to the top
        const r = spot.current.getBoundingClientRect();
        setAt({ left: r.left + r.width / 2, top: r.top + r.height / 2 });
        id = setTimeout(() => { setAt(null); onDone(); }, 1000);
      }, SPEED.slow);
    });
    seen.observe(spot.current);
    return () => { seen.disconnect(); clearTimeout(id); };
  }, [go]);
  return (
    <>
      <span ref={spot} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} />
      {at && createPortal(
        <div className="lk-confetti" aria-hidden="true" style={at}>
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i / 24) * 2 * Math.PI, far = 46 + ((i * 37) % 50);
            return <i key={i} style={{ background: colors[i % colors.length], "--x": `${Math.cos(a) * far}px`, "--y": `${Math.sin(a) * far - 24}px`, "--r": `${(i * 97) % 540}deg` }} />;
          })}
        </div>, document.body)}
    </>
  );
}

const DECK_CLOSE = 480; // the cards fly back within this time
// Changes only when new data arrives, so a filter or another period is not taken for a changed score.
export const DataStamp = createContext(null);

// About as wide as the final number, so its box keeps still while it counts. A minus and a dot are half a digit wide.
const widthOf = (text) => `${text.length - text.replace(/\d/g, "").length / 2}ch`;

// A score that counts up, and flashes green when new data raised it and red when it dropped.
// Give it a key when its row can start showing somebody else.
export function Score({ value }) {
  const stamp = useContext(DataStamp), last = useRef({ value, stamp });
  const [flash, setFlash] = useState(null); // { up, n }
  useEffect(() => {
    const was = last.current;
    last.current = { value, stamp };
    if (calm() || was.stamp === stamp || was.value == null || value == null || Number(was.value) === Number(value)) return;
    setFlash((f) => ({ up: Number(value) > Number(was.value), n: (f?.n || 0) + 1 }));
  }, [value, stamp]);
  if (value == null) return <span title="No planned work, so no score">–</span>;
  return (
    <span className="lk-score" style={{ minWidth: widthOf(String(value)) }}>
      {flash && <i key={flash.n} className={flash.up ? "lk-flash up" : "lk-flash"} aria-hidden="true" onAnimationEnd={() => setFlash(null)} />}
      <CountUp value={value} />
    </span>
  );
}

// One page of the dashboard. While it is "fresh" its first rows come in one after another (.lk-fresh in motionCss):
// from the moment it opens until what it loads is there. After that, sorting and filtering only slide the rows.
export function Page({ children }) {
  const box = useRef(null), [fresh, setFresh] = useState(true);
  useEffect(() => {
    if (!fresh) return;
    let quiet = 0;
    const id = setInterval(() => { quiet = box.current?.querySelector(".lk-bones") ? 0 : quiet + 1; if (quiet > 1) setFresh(false); }, 700);
    return () => clearInterval(id);
  }, [fresh]);
  return <div ref={box} className={fresh ? "lk-page lk-fresh" : "lk-page"}>{children}</div>;
}

// Rows that slide to their new place when `order` changes (a new ranking, a sort, a filter); rows that are new fade in.
// `order` is a text of the row keys. Every row needs a React key that stays with its person or department.
export class SlideRows extends Component {
  box = createRef();
  running = new WeakMap(); // row -> its animation
  getSnapshotBeforeUpdate(prev) {
    if (prev.order === this.props.order || calm()) return null;
    const top = this.box.current.getBoundingClientRect().top;
    return new Map([...this.box.current.children].map((el) => [el, el.getBoundingClientRect().top - top])); // where the eye sees it, even in mid-slide
  }
  componentDidUpdate(_, __, before) {
    if (!before) return;
    const rows = [...this.box.current.children];
    rows.forEach((el) => this.running.get(el)?.cancel());
    const top = this.box.current.getBoundingClientRect().top; // read everything first, then move
    const moves = rows.map((el, i) => {
      const r = el.getBoundingClientRect();
      if (i >= 40 && (r.bottom < -200 || r.top > window.innerHeight + 200)) return null; // nobody would see it
      return before.has(el) ? before.get(el) - (r.top - top) : "new";
    });
    rows.forEach((el, i) => {
      const m = moves[i];
      if (m === "new") this.running.set(el, el.animate({ opacity: [0, 1] }, { duration: SPEED.base, easing: "ease-out" }));
      else if (m && Math.abs(m) >= 1) this.running.set(el, el.animate({ transform: [`translateY(${Math.max(-400, Math.min(400, m))}px)`, "none"] }, { duration: SPEED.slow, easing: EASE.move }));
    });
  }
  render() {
    const { as: Tag = "tbody", children } = this.props;
    return <Tag ref={this.box} className={Tag === "div" ? "lk-ranks" : undefined}>{children}</Tag>;
  }
}

// Unfolds its children when `open` turns true and folds them away before removing them.
export function Expand({ open, children, wrap = (x) => x }) {
  const [shown, setShown] = useState(open), [moving, setMoving] = useState(open);
  const last = useRef(children);
  if (open) last.current = children;
  useLayoutEffect(() => { // before the first paint, so it never shows unfolded for a moment
    if (open) { setShown(true); setMoving(true); }
    const id = setTimeout(() => (open ? setMoving(false) : setShown(false)), calm() ? 0 : SPEED.base);
    return () => clearTimeout(id);
  }, [open]);
  if (!open && !shown) return null;
  return wrap(<div className={open ? (moving ? "lk-expand" : undefined) : "lk-expand closing"} aria-hidden={open ? undefined : true}><div>{last.current}</div></div>);
}

const SPARKS = Array.from({ length: 14 }, (_, i) => i);

// A bar with an icon. The cards stay hidden until it is pressed, fly out of the icon, and fly back into it.
export function CardDeck({ title, hint, children }) {
  const [phase, setPhase] = useState("closed"); // closed | open | closing
  const [presses, setPresses] = useState(0);
  const icon = useRef(null), grid = useRef(null);
  const open = phase === "open";
  useLayoutEffect(() => { // tell every card where the icon is
    if (phase === "closed" || !grid.current) return;
    const from = icon.current.getBoundingClientRect(), box = grid.current.getBoundingClientRect(), cards = [...grid.current.children];
    cards.forEach((c, i) => { // offsets ignore any animation that is still running
      c.style.setProperty("--dx", `${from.left + from.width / 2 - (box.left + c.offsetLeft + c.offsetWidth / 2)}px`);
      c.style.setProperty("--dy", `${from.top + from.height / 2 - (box.top + c.offsetTop + c.offsetHeight / 2)}px`);
      c.style.setProperty("--i", i);
      c.style.setProperty("--back", cards.length - 1 - i);
    });
  }, [phase]);
  useEffect(() => {
    if (phase !== "closing") return;
    const id = setTimeout(() => setPhase("closed"), calm() ? 0 : DECK_CLOSE);
    return () => clearTimeout(id);
  }, [phase]);
  return (
    <section className={`lk-deck ${phase}`}>
      <button className="lk-deck-bar" onClick={() => { setPhase(open ? "closing" : "open"); setPresses(presses + 1); }} aria-expanded={open}>
        <span ref={icon} className="lk-deck-icon" aria-hidden="true">
          <span className="lk-tiles"><i /><i /><i /><i /></span>
          {presses > 0 && <span key={presses} className="lk-sparks">{SPARKS.map((i) => <i key={i} style={{ "--a": `${(360 / SPARKS.length) * i}deg` }} />)}</span>}
        </span>
        <span style={{ minWidth: 0 }}>
          <span className="lk-deck-title">{title}</span>
          <span className="lk-deck-hint">{open ? "Tap to hide" : hint}</span>
        </span>
      </button>
      {phase !== "closed" && (
        <div className="lk-deck-body"><div className="lk-deck-inner" aria-hidden={open ? undefined : true}>
          <div ref={grid} className="lk-kpis" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fill,minmax(215px,1fr))" }}>{children}</div>
        </div></div>
      )}
    </section>
  );
}

// Changes the theme with a circle that grows out of the pressed button.
export function switchTheme(button, apply) {
  if (!document.startViewTransition || calm()) { apply(); return; }
  const r = button.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const size = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  document.startViewTransition(() => flushSync(apply)).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${size}px at ${x}px ${y}px)`] },
      { duration: SPEED.slow, easing: EASE.move, pseudoElement: "::view-transition-new(root)" },
    );
  }).catch(() => { /* the theme has changed; only the effect was skipped */ });
}

// Grey lines in place of rows that are still loading.
export function Bones({ n = 4, label = "Loading…" }) {
  return (
    <div role="status" aria-label={label} className="lk-bones">
      {Array.from({ length: n }, (_, i) => <div key={i} className="lk-skeleton" />)}
    </div>
  );
}

// Turns an icon while `busy`, and lets the last turn finish instead of snapping back.
export function Spin({ busy, children }) {
  const [on, setOn] = useState(busy);
  useEffect(() => { if (busy || calm()) setOn(busy); }, [busy]);
  return <span className={on ? "lk-spin on" : "lk-spin"} onAnimationIteration={() => { if (!busy) setOn(false); }}>{children}</span>;
}

// A page of another site, behind a loader until it appears. A page that never reports back is shown after 15 seconds.
export function Frame({ src, title, t }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setReady(true), 15000);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="lk-enter" style={{ position: "relative", width: "100%", height: "calc(100vh - 120px)", overflow: "hidden", borderRadius: 12, background: ready ? "#fff" : t.card, border: `1px solid ${t.border}` }}>
      {!ready && (
        <div role="status" className="lk-frame-wait"><span className="lk-spinner" /> Opening {title}…</div>
      )}
      <iframe src={src} title={title} onLoad={() => setReady(true)} className={ready ? "lk-frame ready" : "lk-frame"} />
    </div>
  );
}

// "No": a short shake of a form that was refused.
export const shake = (el) => {
  if (!calm()) el?.animate({ transform: [0, -8, 7, -5, 3, 0].map((x) => `translateX(${x}px)`) }, { duration: SPEED.slow, easing: "ease-out" });
};

// The little wheel inside a button that is working. It takes the colour of the button's text.
export const ButtonSpin = () => <span className="lk-spinner small" aria-hidden="true" />;

// A short message at the bottom of the screen. "" closes it. It sits in <body>, because the blurred header would hold it inside itself.
export function Toast({ text, bad = false, good = false }) { // `good` is green and comes from the top
  return createPortal(
    <Reveal open={!!text}><div role="status" className={`lk-toast${bad ? " bad" : ""}${good ? " good" : ""}`}>{text}</div></Reveal>,
    document.body,
  );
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
  :root{--lk-fast:${SPEED.fast}ms;--lk-base:${SPEED.base}ms;--lk-slow:${SPEED.slow}ms;--lk-ease:${EASE.out};--lk-move:${EASE.move};--lk-spring:${EASE.spring}}
  @keyframes lkSpin{to{transform:rotate(360deg)}}
  @keyframes lkShine{to{transform:translateX(100%)}}
  @keyframes lkPopOut{to{opacity:0;transform:translateY(-6px) scale(.96)}}
  @keyframes lkPopScale{from{opacity:0;transform:translateY(-8px) scale(.94)}}
  @keyframes lkFade{from{opacity:0}}
  @keyframes lkFadeOut{to{opacity:0}}
  @keyframes lkPage{from{opacity:0;transform:translateY(14px)}}
  @keyframes lkTurnIn{from{opacity:0;transform:rotate(-90deg) scale(.4)}}
  @keyframes lkRing{20%{transform:rotate(14deg)}40%{transform:rotate(-11deg)}60%{transform:rotate(7deg)}80%{transform:rotate(-4deg)}}
  @keyframes lkNext{from{opacity:0;transform:translateX(16px)}}
  @keyframes lkBack{from{opacity:0;transform:translateX(-16px)}}
  @keyframes lkSlideIn{from{opacity:0;transform:translateX(-14px)}}
  .lk-spinner{width:34px;height:34px;flex:none;border:3px solid ${t.border};border-top-color:${t.primary};border-radius:50%;animation:lkSpin .7s linear infinite}
  .lk-spinner.small{width:16px;height:16px;border-width:2px;border-color:currentColor;border-top-color:transparent}
  .lk-modal-backdrop{animation:lkFade var(--lk-base) ease-out backwards}
  .lk-admin-modal{animation:lkPage var(--lk-base) var(--lk-ease) backwards}
  .lk-closing .lk-modal-backdrop{animation:lkFadeOut var(--lk-fast) ease-in both}
  .lk-skeleton{position:relative;overflow:hidden;border-radius:16px;background:${t.track}}
  .lk-skeleton::after{content:"";position:absolute;inset:0;transform:translateX(-100%);background:linear-gradient(90deg,transparent,${t.card}99,transparent);animation:lkShine 1.4s ease-in-out infinite}

  /* a score that has just changed */
  @keyframes lkFlash{0%{opacity:0}20%{opacity:.5}to{opacity:0}}
  .lk-score{position:relative;isolation:isolate;display:inline-block;text-align:right;font-variant-numeric:tabular-nums}
  .lk-flash{position:absolute;z-index:-1;inset:-3px -8px;border-radius:12px;background:${t.danger};opacity:0;pointer-events:none;animation:lkFlash ${SPEED.count}ms ease-out}
  .lk-flash.up{background:${t.success}}

  /* a row or box that unfolds */
  @keyframes lkUnfold{from{grid-template-rows:0fr;opacity:0}}
  @keyframes lkFold{to{grid-template-rows:0fr;opacity:0}}
  .lk-expand{display:grid;grid-template-rows:1fr;animation:lkUnfold var(--lk-base) var(--lk-move) backwards}
  .lk-scroll td.lk-unfold-cell{padding:0!important}
  .lk-expand>div{min-height:0;min-width:0;overflow:hidden}
  .lk-expand.closing{pointer-events:none;animation:lkFold var(--lk-base) var(--lk-move) both}

  /* popups: open from their button, and close instead of vanishing */
  .lk-reveal{display:contents}
  .lk-reveal .lk-pop,.lk-reveal .lk-daterange-pop{transform-origin:top right;animation:lkPopScale var(--lk-base) var(--lk-ease) backwards!important}
  .lk-reveal .lk-multiselect-menu{transform-origin:top left}
  .lk-reveal.lk-closing>*{pointer-events:none}
  .lk-reveal.lk-closing .lk-pop,.lk-reveal.lk-closing .lk-daterange-pop{animation:lkPopOut var(--lk-fast) ease-in both!important}
  .lk-backdrop{animation:lkFade var(--lk-base) ease-out backwards}
  .lk-reveal.lk-closing .lk-backdrop{animation:lkFadeOut var(--lk-base) ease-in both}

  /* menu icon */
  .lk-burger{position:relative;display:block;width:20px;height:20px}
  .lk-burger i{position:absolute;left:1px;right:1px;top:9px;height:2px;border-radius:2px;background:currentColor;transition:transform var(--lk-base) var(--lk-move),opacity var(--lk-fast) ease}
  .lk-burger i:nth-child(1){transform:translateY(-6px)}
  .lk-burger i:nth-child(3){transform:translateY(6px)}
  .lk-burger.open i:nth-child(1){transform:rotate(45deg)}
  .lk-burger.open i:nth-child(2){opacity:0;transform:scaleX(0)}
  .lk-burger.open i:nth-child(3){transform:rotate(-45deg)}
  .lk-drawer-close{display:none}

  .lk-page{display:flex;flex-direction:column;gap:20px;min-width:0}
  /* cards come in one after another: once when the dashboard opens, and on every change of tab */
  .lk-main>.lk-deck,.lk-main>.lk-panel,.lk-page .lk-panel,.lk-page .lk-enter{animation:lkPage var(--lk-slow) var(--lk-ease) backwards}
  .lk-main>.lk-deck~.lk-deck,.lk-page .lk-panel:nth-child(2){animation-delay:60ms}
  .lk-main>.lk-panel,.lk-page>.lk-panel~.lk-chart-grid .lk-panel{animation-delay:120ms}
  .lk-page>.lk-panel~.lk-chart-grid .lk-panel:nth-child(2){animation-delay:180ms}

  /* the same on every page: the first rows and tiles come in one after another (later ones are below the screen) */
  .lk-fresh tbody>tr:nth-child(-n+14),.lk-fresh .lk-ranks>div,.lk-fresh .lk-tile{animation:lkRow var(--lk-slow) var(--lk-ease) calc(80ms + var(--n,0)*28ms) backwards}
  @keyframes lkRow{from{opacity:0;transform:translateY(10px)}}
  ${Array.from({ length: 13 }, (_, i) => `.lk-fresh tbody>tr:nth-child(${i + 2}),.lk-fresh .lk-ranks>div:nth-child(${i + 2}),.lk-fresh .lk-tile:nth-child(${i + 2}){--n:${i + 1}}`).join("")}

  /* small things that turn up beside others, and the days of another month */
  .lk-appear{animation:lkPopScale var(--lk-base) var(--lk-ease) backwards}
  .lk-days.next{animation:lkNext var(--lk-base) var(--lk-ease)}
  .lk-days.back{animation:lkBack var(--lk-base) var(--lk-ease)}

  /* Leaderboard: the name opens the pending tasks, the question mark the reasons of the score */
  .lk-case-name{border:none;background:none;padding:0;color:inherit;font:inherit;text-align:left;text-decoration:underline dotted;text-underline-offset:3px;cursor:pointer;overflow-wrap:anywhere}
  .lk-case-why{flex:none;display:grid;place-items:center;width:40px;height:40px;margin:-7px 0;border:1px solid transparent;border-radius:50%;background:${t.primary}14;color:${t.primary};cursor:pointer}
  /* menu: a coloured tile for each icon, and a line above each part */
  .lk-sidebar>*{flex-shrink:0}
  .lk-sidebar>.lk-nav-item:last-of-type{margin-bottom:14px}
  .lk-nav-tile{flex:none;display:grid;place-items:center;transition:background var(--lk-fast) ease,color var(--lk-fast) ease}
  .lk-nav-title{font-size:12px;font-weight:600;padding:12px 10px 4px;margin-top:8px;border-top:1px solid}
  .lk-sidebar img+.lk-nav-title{border-top:none;margin-top:0;padding-top:0}

  /* hover, only where there is a real pointer */
  /* 3D: light on the top edge, a thick side below, and a soft shadow on the page */
  .lk-kpi-card{--top:${t.bg === "#F5F6F8" ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.18)"};box-shadow:inset 0 2px 0 var(--top),0 5px 0 var(--tone),0 12px 18px -4px var(--glow);transition:transform var(--lk-base) var(--lk-move),box-shadow var(--lk-base) var(--lk-move)}
  .lk-hover{transition:background var(--lk-fast) ease,border-color var(--lk-fast) ease,box-shadow var(--lk-fast) ease,transform var(--lk-fast) ease}
  @media(hover:hover){
    .lk-hover:hover:enabled{border-color:${t.primary}80!important;box-shadow:0 2px 10px rgba(60,64,67,.16)}
    .lk-kpi-card:hover{box-shadow:inset 0 2px 0 var(--top),0 7px 0 var(--tone),0 24px 30px -6px var(--glow)}
    .lk-nav-item:hover{padding-left:14px!important}
    .lk-nav-item.lk-nav-sub:hover{padding-left:48px!important}
    .lk-nav-item.lk-nav-in:hover{padding-left:24px!important}
  }

  .lk-bones{display:grid;gap:9px;padding:6px 2px}
  .lk-bones .lk-skeleton{height:18px;border-radius:6px}
  .lk-bones .lk-skeleton:nth-child(3n+2){width:88%}
  .lk-bones .lk-skeleton:nth-child(3n){width:94%}
  .lk-spin{display:grid;place-items:center}
  .lk-spin.on{animation:lkSpin .7s linear infinite}
  @media(prefers-reduced-motion:reduce){.lk-spin.on{opacity:.45}}
  .lk-fade{animation:lkFade var(--lk-slow) ease-out}
  .lk-frame-wait{position:absolute;inset:56px 0 auto;display:flex;align-items:center;justify-content:center;gap:14px;color:${t.sub};font-size:14px}
  .lk-frame{position:relative;display:block;width:100%;height:100%;border:none;opacity:0;transition:opacity var(--lk-slow) ease-out}
  .lk-frame.ready{opacity:1}
  .lk-over{animation:lkPage var(--lk-base) var(--lk-ease) backwards}
  .lk-over.closing{pointer-events:none;animation:lkFadeOut var(--lk-fast) ease-in both}
  @keyframes lkConfetti{0%{transform:scale(.4)}55%{opacity:1;transform:translate(var(--x),var(--y)) rotate(var(--r))}100%{opacity:0;transform:translate(calc(var(--x)*1.15),calc(var(--y) + 60px)) rotate(calc(var(--r)*1.6))}}
  .lk-confetti{position:fixed;z-index:70;pointer-events:none}
  .lk-confetti i{position:absolute;left:-4px;top:-3px;width:8px;height:6px;border-radius:1.5px;animation:lkConfetti .95s cubic-bezier(.2,.7,.4,1) both}
  @keyframes lkToast{from{opacity:0;transform:translate(-50%,16px)}}
  @keyframes lkToastOut{to{opacity:0;transform:translate(-50%,8px)}}
  .lk-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:1100;box-sizing:border-box;max-width:calc(100vw - 32px);padding:10px 18px;border-radius:10px;background:#202124;color:#fff;font:400 13.5px/1.4 'Inter',sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);animation:lkToast var(--lk-base) var(--lk-ease)}
  .lk-toast.bad{background:${t.danger}}
  .lk-toast.good{top:22px;bottom:auto;width:max-content;height:max-content;padding:12px 20px;background:#1E8E3E;font-weight:500;box-shadow:0 8px 24px rgba(30,142,62,.35)}
  .lk-closing .lk-toast{animation:lkToastOut var(--lk-fast) ease-in both}
  .lk-reveal .lk-back-top{animation:lkPopScale var(--lk-base) var(--lk-ease) backwards}
  .lk-reveal.lk-closing .lk-back-top{animation:lkPopOut var(--lk-fast) ease-in both}
  @media(max-width:640px){.lk-toast:not(.good){bottom:84px;width:max-content}}

  /* summary cards */
  @keyframes lkDeal{0%{opacity:0;transform:perspective(900px) translate(var(--dx,0),var(--dy,0)) scale(.08) rotateZ(-40deg) rotateY(180deg)}25%{opacity:1}70%{transform:perspective(900px) translate(0,0) scale(1.05) rotateZ(2deg) rotateY(-12deg)}100%{transform:perspective(900px) translate(0,0) scale(1) rotateZ(0) rotateY(0)}}
  @keyframes lkGather{0%{transform:perspective(900px) translate(0,0) scale(1) rotateZ(0) rotateY(0)}18%{transform:perspective(900px) translate(0,0) scale(1.05) rotateZ(-2deg) rotateY(0)}80%{opacity:1}100%{opacity:0;transform:perspective(900px) translate(var(--dx,0),var(--dy,0)) scale(.05) rotateZ(50deg) rotateY(-120deg)}}
  @keyframes lkRowsOpen{from{grid-template-rows:0fr;padding-top:0}}
  @keyframes lkRowsClose{to{grid-template-rows:0fr;padding-top:0}}
  @keyframes lkCardShine{to{transform:translateX(130%) skewX(-18deg)}}
  @keyframes lkSpark{0%{opacity:1;transform:rotate(var(--a)) translateY(-14px) scale(1)}100%{opacity:0;transform:rotate(var(--a)) translateY(-58px) scale(.2)}}
  @keyframes lkHalo{0%,55%{opacity:0;transform:scale(1)}60%{opacity:.5}100%{opacity:0;transform:scale(1.55)}}
  @keyframes lkTileWave{0%,70%,100%{scale:1}80%{scale:.55}90%{scale:1.15}}
  @keyframes lkGulp{0%,45%{transform:scale(1)}75%{transform:scale(1.22)}100%{transform:scale(1)}}
  .lk-deck{position:relative;z-index:2}
  .lk-deck-bar{position:relative;display:flex;align-items:center;gap:14px;width:100%;padding:12px 16px;border:1px solid ${t.border};border-radius:16px;background:linear-gradient(110deg,${t.primary}1C,${t.card} 55%);color:${t.text};text-align:left;cursor:pointer;box-shadow:0 1px 2px rgba(60,64,67,.06),0 2px 8px rgba(60,64,67,.04)}
  .lk-deck-title{display:block;font-size:15px;font-weight:600;letter-spacing:-.2px}
  .lk-deck-hint{display:block;margin-top:2px;font-size:12.5px;color:${t.sub}}
  .lk-deck-icon{position:relative;flex:none;display:grid;place-items:center;width:46px;height:46px;border-radius:14px;background:${t.primary};color:${t.onPrimary};transition:border-radius var(--lk-slow) ease,transform var(--lk-slow) var(--lk-spring)}
  .lk-deck.open .lk-deck-icon{border-radius:50%;transform:rotate(180deg)}
  .lk-deck.closing .lk-deck-icon{animation:lkGulp .48s ease}
  .lk-deck-icon::before{content:"";position:absolute;inset:0;border-radius:inherit;border:2px solid ${t.primary};opacity:0;pointer-events:none}
  .lk-deck.closed .lk-deck-icon::before{animation:lkHalo 3.2s ease-out infinite}
  .lk-tiles{position:relative;width:20px;height:20px}
  .lk-tiles i{position:absolute;width:8px;height:8px;left:6px;top:6px;border-radius:2.5px;background:currentColor;transition:transform var(--lk-slow) var(--lk-spring),border-radius var(--lk-base) ease}
  .lk-tiles i:nth-child(1){transform:translate(-5.5px,-5.5px)}
  .lk-tiles i:nth-child(2){transform:translate(5.5px,-5.5px)}
  .lk-tiles i:nth-child(3){transform:translate(-5.5px,5.5px)}
  .lk-tiles i:nth-child(4){transform:translate(5.5px,5.5px)}
  .lk-deck.closed .lk-tiles i{animation:lkTileWave 3.2s ease-in-out infinite}
  .lk-deck.closed .lk-tiles i:nth-child(2){animation-delay:.1s}.lk-deck.closed .lk-tiles i:nth-child(3){animation-delay:.2s}.lk-deck.closed .lk-tiles i:nth-child(4){animation-delay:.3s}
  .lk-deck.open .lk-tiles i{border-radius:1px}
  .lk-deck.open .lk-tiles i:nth-child(1){transform:translate(-3.2px,-3.2px) rotate(45deg) scale(1.3,.32)}
  .lk-deck.open .lk-tiles i:nth-child(2){transform:translate(3.2px,-3.2px) rotate(-45deg) scale(1.3,.32)}
  .lk-deck.open .lk-tiles i:nth-child(3){transform:translate(-3.2px,3.2px) rotate(-45deg) scale(1.3,.32)}
  .lk-deck.open .lk-tiles i:nth-child(4){transform:translate(3.2px,3.2px) rotate(45deg) scale(1.3,.32)}
  .lk-sparks{position:absolute;left:50%;top:50%;pointer-events:none}
  .lk-sparks i{position:absolute;left:-3px;top:-3px;width:6px;height:6px;border-radius:50%;background:${t.primary};opacity:0;animation:lkSpark var(--lk-slow) var(--lk-ease) both}
  .lk-sparks i:nth-child(3n){background:${t.success}}
  .lk-sparks i:nth-child(3n+1){background:${t.warning}}
  .lk-deck-body{display:grid;grid-template-rows:1fr;padding-top:16px;animation:lkRowsOpen var(--lk-slow) var(--lk-ease) backwards}
  .lk-deck.closing .lk-deck-body{pointer-events:none;animation:lkRowsClose var(--lk-base) ease-in .22s both}
  .lk-deck-inner{min-height:0;min-width:0}
  .lk-deck-inner .lk-kpis{position:relative;row-gap:22px!important;padding-bottom:8px}
  .lk-kpi-icon{box-shadow:inset 0 1.5px 0 rgba(255,255,255,.4),inset 0 -2px 0 rgba(0,0,0,.18),0 4px 8px var(--glow)}
  @media(min-width:1000px){.lk-deck-inner .lk-kpis{grid-template-columns:repeat(4,minmax(0,1fr))!important}}
  .lk-deck .lk-kpi-card{position:relative;overflow:hidden;animation:lkDeal .5s cubic-bezier(.22,1,.36,1) calc(var(--i,0)*40ms) backwards!important}
  .lk-deck.closing .lk-kpi-card{animation:lkGather .3s cubic-bezier(.5,0,.75,0) calc(var(--back,0)*20ms) both!important}
  .lk-deck .lk-kpi-card::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(100deg,transparent 35%,${t.primary}38 50%,transparent 65%);transform:translateX(-130%) skewX(-18deg);animation:lkCardShine var(--lk-slow) ease-out calc(var(--i,0)*40ms + .4s) backwards}
  .lk-kpi-val .lk-score{min-width:0!important}
  .lk-kpi-val{white-space:nowrap;font-variant-numeric:tabular-nums}
  .lk-kpi-icon,.lk-nav-item svg,.lk-spin-hover svg{transition:transform var(--lk-base) var(--lk-ease)}
  .lk-theme-icon{display:grid;animation:lkTurnIn var(--lk-slow) var(--lk-ease) backwards}
  @media(hover:hover) and (prefers-reduced-motion:no-preference){
    .lk-kpi-card:hover{transform:perspective(700px) translateY(-6px) rotateX(var(--rx,0deg)) rotateY(var(--ry,0deg))}
    .lk-deck.closed .lk-deck-bar:hover .lk-deck-icon{transform:scale(1.1) rotate(-8deg)}
    .lk-kpi-card:hover .lk-kpi-icon{transform:scale(1.12) rotate(-6deg)}
    .lk-nav-item:hover svg{transform:scale(1.15)}
    .lk-spin-hover:hover:enabled svg{transform:rotate(90deg)}
    .lk-bell:hover svg{animation:lkRing var(--lk-slow) ease}
  }
  button:focus-visible,select:focus-visible,tr:focus-visible{outline:2px solid ${t.primary};outline-offset:2px}
  tr:focus-visible{outline-offset:-2px}
  ::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}

  @media(max-width:860px){
    .lk-sidebar{visibility:hidden;transition:transform var(--lk-base) var(--lk-move),visibility 0s var(--lk-base)!important}
    .lk-sidebar.open{visibility:visible;transition:transform var(--lk-base) var(--lk-ease)!important}
    .lk-sidebar.open .lk-nav-item{animation:lkSlideIn var(--lk-slow) var(--lk-ease) calc(60ms + var(--i,0)*25ms) backwards}
    .lk-drawer-close{display:grid;place-items:center;position:absolute;top:6px;right:6px;width:38px;height:38px;border:none;border-radius:10px;background:${t.hover};color:${t.text};cursor:pointer;z-index:1}
  }
  .lk-filter-toggle{border:none;background:none;padding:0;cursor:default}
  .lk-filter-arrow,.lk-dept-sub{display:none}
  /* phones, upright or on their side */
  @media(max-width:640px),(max-width:950px) and (max-height:500px){
    .lk-page{gap:14px}
    /* the page itself comes first: filters wait behind one button, the request card and the AI notes follow the table */
    .lk-filters{display:grid!important;width:100%;gap:8px!important;grid-template-columns:repeat(2,minmax(0,1fr))!important}
    .lk-filters:not(.open)>*:not(.lk-filter-toggle):not(.lk-clear){display:none!important}
    .lk-filters>.lk-filter-toggle{grid-column:1/-1;justify-content:center;min-height:44px;border:1px solid ${t.border};border-radius:22px;background:${t.card};color:${t.text}!important;cursor:pointer}
    .lk-filters>.lk-clear{grid-column:1/-1}
    .lk-filter-arrow{display:block;transition:transform var(--lk-base) var(--lk-move)}
    .lk-filters.open .lk-filter-arrow{transform:rotate(180deg)}
    .lk-main>.lk-deck~.lk-deck,.lk-main>.lk-panel{order:1}
    .lk-deck-bar{padding:8px 12px}
    .lk-deck-icon{width:40px;height:40px;border-radius:12px}
    /* tables: edge to edge, the name stays in view while the numbers slide, the department sits under the name */
    .lk-page .lk-scroll{padding:0!important}
    .lk-page .lk-panel-body>.lk-scroll{max-width:none}
    .lk-long{display:none}
    .lk-named>tbody>tr>td:nth-child(2){position:sticky;left:0;z-index:1;background:${t.card}}
    .lk-named>thead>tr>th:nth-child(2){left:0;z-index:21!important}
    .lk-persons>*>tr>:nth-child(3){display:none}
    .lk-dept-sub{display:block;margin-top:1px;font-size:11.5px;font-weight:400;color:${t.sub}}
    /* finger-sized */
    .lk-doer{display:inline-block;padding:11px 0;margin:-11px 0;min-width:44px}
    .lk-main button,.lk-main select,.lk-main input:not([type=checkbox]):not([type=radio]),.lk-notification-pop button,.lk-chat button{min-height:40px}
    .lk-main select,.lk-main input,.lk-main textarea,.lk-filters select,.lk-filters input{font-size:16px!important}
    .lk-chat header button{min-width:40px!important}
    .lk-header-actions>button,.lk-header-actions>div>button,.lk-mobtog{min-width:40px!important;min-height:40px!important;justify-content:center;place-items:center}
    .lk-bell{display:grid}
    /* dates: the box stays inside the screen (a blur on the title bar would hold it lower) */
    .lk-titlebar{backdrop-filter:none!important}
    .lk-titlebar:has(.lk-daterange-pop){z-index:51!important} /* above the top bar and the chat button */
    .lk-date-button,.lk-multiselect>button{min-height:44px}
    .lk-daterange-pop>div{flex-shrink:0}
    .lk-daterange-pop button{min-height:36px;font-size:13px!important}
    .lk-calendar button[aria-label]{min-width:40px}
    .lk-date-actions button{min-height:44px}
    .lk-filters>select{min-height:44px}
    .lk-date-button{overflow:hidden}
    .lk-multiselect+.lk-multiselect .lk-multiselect-menu{left:auto!important;right:0!important}
    .lk-reveal .lk-multiselect+.lk-multiselect .lk-multiselect-menu{transform-origin:top right}
  }
${calmCss}`;

// Which page of the dashboard is open. Every step is also a step in the browser's history, so the Back button on the
// page, the one of the browser and the one of a phone all lead to the page that was open before.
import { useEffect, useRef, useState } from "react";
import { mayLeave } from "./automation/parts.js";

const HOME = { tab: "emp", type: "", work: null }; // type and work: the kind and the system that is open in All Systems
const same = (a, b) => a.tab === b.tab && a.type === b.type && a.work?.fileUrl === b.work?.fileUrl;

export function usePlace(onMove) {
  const [place, setPlace] = useState({ ...HOME, depth: 0, prev: null }), now = useRef(place), moved = useRef(onMove);
  now.current = place; moved.current = onMove;
  const show = (p) => { now.current = p; setPlace(p); };
  useEffect(() => {
    history.replaceState({ lk: now.current }, "");
    const pop = (e) => {
      if (e.state?.lk && !mayLeave(e.state.lk.tab)) { history.pushState({ lk: now.current }, ""); return; } // stays on the canvas
      if (e.state?.lk) { show(e.state.lk); moved.current?.(); } };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);
  const go = (x) => {
    const { depth, prev, ...from } = now.current, to = { ...HOME, ...x };
    if (same(from, to) || !mayLeave(to.tab)) return;
    const next = { ...to, depth: depth + 1, prev: from };
    history.pushState({ lk: next }, ""); show(next);
  };
  // The same step under another name: the browser's Back button does not see it.
  const swap = (x) => { const { depth, prev } = now.current, next = { ...HOME, ...x, depth, prev }; history.replaceState({ lk: next }, ""); show(next); };
  const back = () => {
    const was = now.current;
    if (!was.depth) return go(HOME);
    history.back();
    // A form inside the page can have its own steps in the history. Then the dashboard goes back by itself.
    setTimeout(() => { if (now.current === was) { const p = { ...was.prev, depth: 0, prev: null }; history.replaceState({ lk: p }, ""); show(p); } }, 600);
  };
  return { ...place, go, swap, back, atHome: !place.depth && place.tab === HOME.tab };
}

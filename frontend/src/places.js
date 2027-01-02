// Which page of the dashboard is open, and its address. Every step is also a step in the browser's history, so the Back
// button on the page, the one of the browser and the one of a phone all lead to the page that was open before.
import { useEffect, useRef, useState } from "react";
import { mayLeave } from "./automation/parts.js";

const HOME = { tab: "home", type: "", work: null }; // type: the kind of system, or the place inside a page; work: the system that is open in All Systems
const PATHS = {
  home: "", emp: "employee-performance", dept: "department-score", deptTop: "highest-scorer", deptLow: "lowest-scorer", scores: "score-summary", board: "leaderboard", form: "employee-form", survey: "customer-survey",
  "a-home": "admin", "a-users": "admin/users", "a-roles": "admin/roles", "a-systems": "admin/systems", "a-activity": "admin/activity", erp: "admin/erp", connectors: "admin/connectors",
};
const TABS = Object.fromEntries(Object.entries(PATHS).map(([tab, path]) => [path, tab]));
TABS["admin/emails"] = "home"; // a page that was removed: old links open Home
const sheetOf = (url) => /\/spreadsheets\/d\/([\w-]+)/.exec(url || "")?.[1];
const same = (a, b) => a.tab === b.tab && a.type === b.type && a.work?.fileUrl === b.work?.fileUrl;

export function addressOf({ tab, type, work }) {
  const path = `/${PATHS[tab] ?? tab}`, q = new URLSearchParams(tab.startsWith("a-") ? type : { ...(type && { at: type }), ...(work && { open: sheetOf(work.fileUrl) }) }).toString();
  return q ? `${path}?${q}` : path;
}
export function readAddress({ pathname, search }) {
  const path = pathname.replace(/^\/+|\/+$/g, "").replace(/^index\.html$/, ""), tab = TABS[path] ?? path, q = new URLSearchParams(search), open = q.get("open");
  if (tab.startsWith("a-")) return { ...HOME, tab, type: q.toString() };
  return { tab, type: q.get("at") || "", work: tab === "systems" && /^[\w-]{20,}$/.test(open || "") ? { name: "", fileUrl: `https://docs.google.com/spreadsheets/d/${open}/edit` } : null };
}

export function usePlace(onMove) {
  const [place, setPlace] = useState(() => history.state?.lk || { ...readAddress(location), depth: 0, prev: null }), now = useRef(place), moved = useRef(onMove);
  now.current = place; moved.current = onMove;
  const show = (p) => { now.current = p; setPlace(p); };
  useEffect(() => {
    history.replaceState({ lk: now.current }, "", addressOf(now.current));
    const pop = (e) => {
      if (e.state?.lk && !mayLeave(e.state.lk.tab)) { history.pushState({ lk: now.current }, "", addressOf(now.current)); return; } // stays on the canvas
      if (e.state?.lk) { show(e.state.lk); moved.current?.(); } };
    addEventListener("popstate", pop);
    return () => removeEventListener("popstate", pop);
  }, []);
  const go = (x) => {
    const { depth, prev, ...from } = now.current, to = { ...HOME, ...x };
    if (same(from, to) || !mayLeave(to.tab)) return;
    const next = { ...to, depth: depth + 1, prev: from };
    history.pushState({ lk: next }, "", addressOf(next)); show(next);
  };
  // The same step under another name: the browser's Back button does not see it.
  const swap = (x) => { const { depth, prev } = now.current, next = { ...HOME, ...x, depth, prev }; history.replaceState({ lk: next }, "", addressOf(next)); show(next); };
  const back = () => {
    const was = now.current;
    if (!was.depth) return go(HOME);
    history.back();
    // A form inside the page can have its own steps in the history. Then the dashboard goes back by itself.
    setTimeout(() => { if (now.current === was) { const p = { ...was.prev, depth: 0, prev: null }; history.replaceState({ lk: p }, "", addressOf(p)); show(p); } }, 600);
  };
  return { ...place, go, swap, back, atHome: !place.depth && place.tab === HOME.tab };
}

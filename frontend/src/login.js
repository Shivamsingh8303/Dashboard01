// The login of this browser. "Remember me" keeps it when the browser is closed; the server ends it after 12 hours anyway.
import { forget } from "./savedData";
const KEY = "bsm-login";
const boxes = () => { try { return [sessionStorage, localStorage]; } catch { return []; } };
export function readLogin() {
  for (const box of boxes()) try { const u = JSON.parse(box.getItem(KEY)); if (/^[a-f0-9]{64}$/.test(u?.token)) return u; } catch { /* not readable: a new login */ }
  return null;
}
export function keepLogin(user, remember) { // remember undefined: where it already is
  const [session, local] = boxes(); if (!session) return;
  const box = remember ?? !!local.getItem(KEY) ? local : session;
  try { for (const b of [session, local]) if (b !== box) b.removeItem(KEY); box.setItem(KEY, JSON.stringify(user)); } catch { /* only for this page then */ }
}
export function dropLogin() { for (const b of boxes()) b.removeItem(KEY); forget(); }

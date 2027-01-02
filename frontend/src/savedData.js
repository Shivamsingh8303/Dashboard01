// Keeps the last /getData answer in the browser, so the dashboard opens at once with the numbers of the last
// visit while the server is asked for newer ones. Everything here may fail (private window, full disk): then it
// simply loads the way it did before. Stored compressed: about 20 MB of text becomes 0.5 MB.
const NAME = "bsm-data-v2", KEY = (who) => `/saved/getData/${encodeURIComponent(who)}`, MAX_AGE = 7 * 86400_000;

export async function readSaved(who) {
  try {
    const hit = await (await caches.open(NAME)).match(KEY(who));
    const at = Number(hit?.headers.get("x-saved-at"));
    if (!at || Date.now() - at > MAX_AGE) return null;
    const r = await new Response(hit.body.pipeThrough(new DecompressionStream("gzip"))).json();
    return r.ok && r.rows?.length ? { ...r, at } : null;
  } catch { return null; }
}

export async function save(res, who) { // `res` is a copy of the server's answer
  try {
    const packed = await new Response(res.body.pipeThrough(new CompressionStream("gzip"))).blob();
    await (await caches.open(NAME)).put(KEY(who), new Response(packed, { headers: { "x-saved-at": String(Date.now()) } }));
  } catch { /* next time it loads from the server */ }
}

// At logout, so that nobody finds the numbers on a shared computer. v1 was kept for everybody.
export function forget() { try { for (const n of ["bsm-data-v1", NAME]) caches.delete(n).catch(() => {}); } catch { /* nothing was kept */ } }

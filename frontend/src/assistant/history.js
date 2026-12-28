// Saved chats. They stay in this browser only, one list per dashboard user.
const MAX_CHATS = 50, MAX_TITLE = 60;
const keyOf = (user) => `bsm-chats:${user}`;

export function loadChats(user, store = localStorage) {
  try {
    const list = JSON.parse(store.getItem(keyOf(user)));
    return Array.isArray(list) ? list.filter((c) => c?.id && Array.isArray(c.msgs) && c.msgs.length) : [];
  } catch { return []; }
}

const order = (list) => [...list].sort((a, b) => Boolean(b.pinned) - Boolean(a.pinned) || b.at - a.at);

// Saves the list; when the browser is out of space the oldest chats that are not pinned go first.
// -> the list as it was really saved, or null if nothing could be saved
function write(user, list, store) {
  let keep = order(list);
  const loose = keep.filter((c) => !c.pinned).slice(MAX_CHATS);
  keep = keep.filter((c) => !loose.includes(c));
  for (;;) {
    try { store.setItem(keyOf(user), JSON.stringify(keep)); return keep; } catch {
      const last = keep.findLastIndex((c) => !c.pinned);
      if (last < 1) return null; // never drop the chat in use
      keep = keep.toSpliced(last, 1);
    }
  }
}

export const titleOf = (msgs) => {
  const q = (msgs.find((m) => m.role === "user")?.text || "New chat").replace(/\s+/g, " ").trim();
  return q.length > MAX_TITLE ? `${q.slice(0, MAX_TITLE - 1)}…` : q;
};

// Each change reads the list again first, so two open tabs do not wipe each other's chats.
export function saveChat(user, id, msgs, store = localStorage, now = Date.now()) {
  const list = loadChats(user, store), old = list.find((c) => c.id === id);
  const clean = msgs.map((m) => (m.state === "wait" || m.state === "stream" ? { ...m, state: "stopped" } : m)); // an answer cut off by closing the page
  return write(user, [{ title: titleOf(msgs), ...old, id, at: now, msgs: clean }, ...list.filter((c) => c !== old)], store);
}
export const editChat = (user, id, change, store = localStorage) => write(user, loadChats(user, store).map((c) => (c.id === id ? { ...c, ...change } : c)), store);
export const deleteChat = (user, id, store = localStorage) => write(user, loadChats(user, store).filter((c) => c.id !== id), store);
export const restoreChat = (user, chat, store = localStorage) => write(user, [chat, ...loadChats(user, store).filter((c) => c.id !== chat.id)], store);
export const deleteAll = (user, store = localStorage) => write(user, [], store);

// Search looks in the title and in every message.
export function groupChats(list, search = "", now = new Date()) {
  const s = search.trim().toLowerCase();
  const found = order(list).filter((c) => !s || c.title.toLowerCase().includes(s) || c.msgs.some((m) => m.text?.toLowerCase().includes(s)));
  const day = (back) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back).getTime();
  const names = ["Pinned", "Today", "Yesterday", "Previous 7 days", "Older"];
  const groupOf = (c) => (c.pinned ? 0 : c.at >= day(0) ? 1 : c.at >= day(1) ? 2 : c.at >= day(7) ? 3 : 4);
  return names.map((name, i) => ({ name, chats: found.filter((c) => groupOf(c) === i) })).filter((g) => g.chats.length);
}

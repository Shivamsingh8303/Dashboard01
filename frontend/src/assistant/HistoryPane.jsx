import { useState } from "react";
import { Pencil, Pin, PinOff, Search, SquarePen, Trash2, X } from "lucide-react";
import { deleteAll, deleteChat, editChat, groupChats, restoreChat } from "./history";

// The list of saved chats: open, search, rename, pin, delete.
export default function HistoryPane({ t, user, chats, setChats, current, onOpen, onNew, onClose, btn }) {
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // { id, title }
  const [removed, setRemoved] = useState(null); // last deleted chat, for Undo
  const [sure, setSure] = useState(false);
  const groups = groupChats(chats, search);
  const keep = (list) => { if (list) setChats(list); };
  const rename = () => {
    const title = editing?.title.trim();
    if (title) keep(editChat(user, editing.id, { title: title.slice(0, 80) }));
    setEditing(null);
  };
  const remove = (c) => { keep(deleteChat(user, c.id)); setRemoved(c); if (c.id === current) onNew(); };
  const field = { boxSizing: "border-box", width: "100%", height: 36, borderRadius: 8, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontFamily: "inherit" };

  return (
    <aside className="lk-side" aria-label="Chat history" style={{ background: t.card, borderRight: `1px solid ${t.border}` }}>
      <div style={{ padding: 10, display: "grid", gap: 8 }}>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={onNew} style={{ ...btn, flex: 1, height: 36, justifyContent: "flex-start", padding: "0 10px", fontSize: 13, color: t.primary, border: `1px solid ${t.primary}55` }}><SquarePen size={15} /> New chat</button>
          <button onClick={onClose} aria-label="Close history" title="Close history" style={{ ...btn, height: 36 }}><X size={16} /></button>
        </div>
        <div style={{ position: "relative" }}>
          <Search size={14} color={t.sub} aria-hidden="true" style={{ position: "absolute", left: 10, top: 11 }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search chats" placeholder="Search chats" style={{ ...field, padding: "0 10px 0 30px" }} />
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "0 8px 8px" }}>
        {!groups.length && <p style={{ margin: "14px 8px", fontSize: 12.5, lineHeight: 1.5, color: t.sub }}>{search ? "No chat matches this search." : "Your chats will be saved here."}</p>}
        {groups.map((g) => (
          <section key={g.name}>
            <h4 style={{ margin: "10px 8px 4px", fontSize: 11.5, fontWeight: 600, color: t.sub }}>{g.name}</h4>
            {g.chats.map((c) => editing?.id === c.id ? (
              <input key={c.id} autoFocus value={editing.title} aria-label="Chat name" maxLength={80} onChange={(e) => setEditing({ id: c.id, title: e.target.value })} onBlur={rename}
                onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") { e.stopPropagation(); setEditing(null); } }} style={{ ...field, padding: "0 8px" }} />
            ) : (
              <div key={c.id} className="lk-chatrow" style={{ borderRadius: 8, background: c.id === current ? `${t.primary}22` : undefined }}>
                <button onClick={() => onOpen(c)} aria-current={c.id === current || undefined} title={c.title} style={{ flex: 1, minWidth: 0, height: 36, padding: "0 8px", border: "none", background: "transparent", color: t.text, cursor: "pointer", textAlign: "left", fontSize: 13, fontFamily: "inherit", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.title}</button>
                <span className="lk-rowbtns">
                  <button onClick={() => keep(editChat(user, c.id, { pinned: !c.pinned }))} aria-label={c.pinned ? "Unpin chat" : "Pin chat"} title={c.pinned ? "Unpin" : "Pin"} style={{ ...btn, minWidth: 26, padding: 0 }}>{c.pinned ? <PinOff size={13} /> : <Pin size={13} />}</button>
                  <button onClick={() => setEditing({ id: c.id, title: c.title })} aria-label="Rename chat" title="Rename" style={{ ...btn, minWidth: 26, padding: 0 }}><Pencil size={13} /></button>
                  <button onClick={() => remove(c)} aria-label="Delete chat" title="Delete" style={{ ...btn, minWidth: 26, padding: 0 }}><Trash2 size={13} /></button>
                </span>
              </div>
            ))}
          </section>
        ))}
      </div>
      <div style={{ padding: "8px 12px", borderTop: `1px solid ${t.border}`, fontSize: 11.5, lineHeight: 1.5, color: t.sub }}>
        <div role="status">{removed && <span>Chat deleted. <button onClick={() => { keep(restoreChat(user, removed)); setRemoved(null); }} style={{ ...btn, height: 24, color: t.primary }}>Undo</button></span>}</div>
        Saved in this browser only.
        {chats.length > 0 && (sure
          ? <div>Delete all {chats.length} chats? <button onClick={() => { keep(deleteAll(user)); setRemoved(null); setSure(false); onNew(); }} style={{ ...btn, height: 26, color: t.danger }}>Delete all</button><button onClick={() => setSure(false)} style={{ ...btn, height: 26 }}>Cancel</button></div>
          : <button onClick={() => setSure(true)} style={{ ...btn, height: 26 }}>Delete all</button>)}
      </div>
    </aside>
  );
}

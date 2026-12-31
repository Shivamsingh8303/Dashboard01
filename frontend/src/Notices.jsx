// The list behind the bell. The notices come from noticeRules.js; a press on one shows the names.
import { useState } from "react";
import { AlertTriangle, ChevronDown, CircleAlert, Info, Trophy } from "lucide-react";

const GROUPS = [["", "All"], ["data", "Data mistakes"], ["work", "Pending & late"], ["good", "Good news"]];
const ICON = { error: CircleAlert, warn: AlertTriangle, good: Trophy, info: Info };

export default function Notices({ t, list, onPick }) {
  const [group, setGroup] = useState(""), [open, setOpen] = useState("");
  const colour = { error: t.danger, warn: t.warning, good: t.success, info: t.primary };
  const shown = (list || []).filter((x) => !group || x.group === group), count = (g) => (list || []).filter((x) => !g || x.group === g).length;
  return (
    <>
      <div style={{ position: "sticky", top: 0, zIndex: 1, background: t.card, borderBottom: `1px solid ${t.border}`, padding: "12px 16px 10px" }}>
        <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 9 }}>Notifications</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {GROUPS.map(([id, label]) => (
            <button key={id} onClick={() => setGroup(id)} aria-pressed={group === id} style={{
              padding: "6px 11px", borderRadius: 16, border: `1px solid ${group === id ? t.primary : t.border}`, cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: "inherit",
              background: group === id ? `${t.primary}1A` : "transparent", color: group === id ? t.primary : t.sub
            }}>{label} {count(id)}</button>
          ))}
        </div>
      </div>
      {!shown.length && <div style={{ padding: "26px 16px", textAlign: "center", fontSize: 13, color: t.sub }}>{list ? "Nothing here. All good." : "Checking the data…"}</div>}
      {shown.map((x) => {
        const Icon = ICON[x.level], isOpen = open === x.id;
        return (
          <div key={x.id} style={{ borderBottom: `1px solid ${t.border}` }}>
            <button onClick={() => setOpen(isOpen ? "" : x.id)} aria-expanded={isOpen} className="lk-hover" style={{
              display: "flex", gap: 11, width: "100%", padding: "12px 16px", border: "none", background: "transparent", color: t.text, textAlign: "left", cursor: "pointer", fontFamily: "inherit"
            }}>
              <span style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, display: "grid", placeItems: "center", background: `${colour[x.level]}22`, color: colour[x.level] }}><Icon size={15} /></span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.4 }}>
                <span style={{ display: "block", fontWeight: 600, overflowWrap: "anywhere" }}>{x.title}</span>
                <span style={{ display: "block", color: t.sub, fontSize: 12, marginTop: 2 }}>{x.detail}</span>
              </span>
              {x.people.length > 0 && <ChevronDown size={16} color={t.sub} aria-hidden="true" style={{ flexShrink: 0, marginTop: 7, transform: isOpen ? "rotate(180deg)" : "none", transition: "transform var(--lk-base) var(--lk-move)" }} />}
            </button>
            {isOpen && x.people.length > 0 && (
              <div style={{ padding: "0 16px 12px 57px" }}>
                {x.people.map((p) => (
                  <button key={p.name} onClick={() => onPick(p.name)} title={`Show ${p.name}`} style={{
                    display: "flex", justifyContent: "space-between", gap: 12, width: "100%", minHeight: 34, alignItems: "center", padding: "5px 0", border: "none", borderTop: `1px solid ${t.border}`,
                    background: "transparent", cursor: "pointer", fontSize: 12.5, fontFamily: "inherit", textAlign: "left"
                  }}>
                    <span style={{ color: t.primary, fontWeight: 600, overflowWrap: "anywhere" }}>{p.name}</span>
                    <span style={{ color: t.sub, textAlign: "right" }}>{p.note}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

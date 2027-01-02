import { Ban, Layers, Plus, ShieldCheck, UserCheck, UserPlus, Users } from "lucide-react";
import { CountUp } from "../motion";
import { Btn, Load, useAdmin, useLoad } from "./kit";
import { Entries } from "./ActivityLog";

const CARDS = [
  ["users", "Total users", Users, "#1A73E8", "a-users", ""], ["active", "Active users", UserCheck, "#137333", "a-users", "status=Active"], ["blocked", "Blocked users", Ban, "#C5221F", "a-users", "status=Blocked"],
  ["roles", "Roles", ShieldCheck, "#5F35AE", "a-roles", ""], ["live", "Live systems", Layers, "#00838F", "a-systems", "status=Live"],
];
export default function Overview() {
  const { go } = useAdmin(), all = useLoad("access/overview");
  return (
    <div className="ad-page">
      <div className="ad-bar">
        <Btn look="main" icon={UserPlus} onClick={() => go("a-users", "new=1")}>Add user</Btn>
        <Btn icon={Plus} onClick={() => go("a-roles", "new=1")}>Add role</Btn>
        <Btn icon={Plus} onClick={() => go("a-systems", "new=1")}>Add system</Btn>
      </div>
      <Load of={all} what="the overview">{(d) => <>
        <div className="ad-counts">{CARDS.map(([k, label, I, c, tab, type]) => (
          <button key={k} type="button" className="ad-card ad-lift ad-count lk-tile" onClick={() => go(tab, type)}><span className="ad-badge" style={{ "--c": c }}><I size={20} aria-hidden="true" /></span><b><CountUp value={d[k]} /></b><span>{label}</span></button>
        ))}</div>
        <section className="ad-card">
          <div className="ad-head"><h3>Recent activity</h3><Btn look="text" onClick={() => go("a-activity")}>See all</Btn></div>
          {d.recent.length ? <Entries list={d.recent} /> : <p className="ad-note" style={{ padding: 18 }}>Nothing has been changed yet.</p>}
        </section>
      </>}</Load>
    </div>
  );
}

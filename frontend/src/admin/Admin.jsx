// The Admin Panel: only for Owner and Admin. The server checks every request again.
import { useMemo } from "react";
import { Admin } from "./kit";
import { lookOf } from "./look";
import ActivityLog from "./ActivityLog";
import Overview from "./Overview";
import Roles from "./Roles";
import Systems from "./Systems";
import Users from "./Users";

const PAGES = { "a-home": Overview, "a-users": Users, "a-roles": Roles, "a-systems": Systems, "a-activity": ActivityLog };

export default function AdminPanel({ tab, path, t, dark, api, me, go, say, depts, employees }) {
  const look = useMemo(() => lookOf(t, dark), [t, dark]), Page = PAGES[tab];
  return <Admin.Provider value={{ api, me, go, path, say, look, dark, depts, employees }}><div className="ad" style={look}><Page key={`${tab}?${path.replace(/^new=1$/, "")}`} /></div></Admin.Provider>;
}

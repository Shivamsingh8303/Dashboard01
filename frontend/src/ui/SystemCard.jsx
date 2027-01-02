// One system, in its own colour. The same card stands on All Systems and on the Systems page of the FMS.
import { ArrowRight, BarChart3, ExternalLink } from "lucide-react";
import { Chip } from "./kit";
import { hueOf } from "./tokens";

export const isSheet = (url) => /\/spreadsheets\/d\//.test(url || "");
// Opens inside the dashboard when it is a Google Sheet (onOpen), otherwise in its own tab.
export const OpenSystem = ({ name, url, onOpen }) => {
  if (!url) return <small>No link in the sheet</small>;
  const inside = onOpen && isSheet(url), I = inside ? ArrowRight : ExternalLink;
  return <a className="ui-btn main" href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${name}${inside ? "" : " in a new tab"}`} onClick={(e) => { if (inside) { e.preventDefault(); onOpen(); } }}>Open system <I size={16} aria-hidden="true" /></a>;
};
export function SystemCard({ name, dept, icon: Icon, chips = [], owner, url, dashboard, onOpen, children }) {
  return (
    <article className="ui-card ui-system" style={{ "--c": hueOf(name) }}>
      <header><i aria-hidden="true"><Icon size={20} /></i><div><h3>{name}</h3><p>{dept || "No department"}</p></div></header>
      <div className="ui-chips">{chips.filter((c) => c?.[0]).map(([text, tone]) => <Chip key={text} tone={tone}>{text}</Chip>)}</div>
      <p>Owner: <b>{owner || "not in the sheet"}</b></p>
      <footer><OpenSystem {...{ name, url, onOpen }} />{dashboard && <a className="ui-icon-btn line" href={dashboard} target="_blank" rel="noopener noreferrer" title={`Dashboard of ${name}`} aria-label={`Dashboard of ${name}`}><BarChart3 size={18} aria-hidden="true" /></a>}{children}</footer>
    </article>
  );
}

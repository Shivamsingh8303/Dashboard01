import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BarChart3 as ChartColumn, Copy, Pencil, Plus } from "lucide-react";
import type { CampaignCounts, CampaignRow, CampaignStatus } from "../shared/api.ts";
import { api } from "../api.ts";
import { silk, Stripes, UNDYED } from "../cloth.tsx";
import { useMay } from "../session.ts";
import { Button, Choice, Empty, ErrorNote, IconButton, Loading, plural, SearchBox, useLoad, useRepeat, when } from "../ui.tsx";

const LOOKS: Record<CampaignStatus, string> = { Draft: "", Scheduled: "badge-Cold", Running: "badge-Warm", Paused: "badge-Stop", Done: "badge-on", Stopped: "" };
const NAMES: Partial<Record<CampaignStatus, string>> = { Running: "Sending", Done: "Sent" };
export const CampaignBadge = ({ status }: { status: CampaignStatus }) => <span className={`badge ${LOOKS[status]}`}>{NAMES[status] ?? status}</span>;

/** How far each message got. The five stripes together are all receivers. */
export function reach(c: CampaignCounts): { name: string; count: number; colour: string }[] {
  return [
    { name: "Read", count: c.read, colour: silk(4) }, { name: "Delivered, not read", count: c.delivered - c.read, colour: silk(1) }, { name: "Sent, not delivered yet", count: c.sent - c.delivered, colour: silk(0) },
    { name: "Failed or left out", count: c.failed + c.skipped, colour: silk(2) }, { name: "Still to send", count: c.waiting, colour: UNDYED },
  ];
}

export function ReachCloth({ counts }: { counts: CampaignCounts }) {
  const parts = reach(counts).filter((p) => p.count > 0);
  return <div className="cloth reach" role="img" aria-label={parts.map((p) => `${p.name}: ${p.count}`).join(", ") || "Nothing sent yet"}><Stripes parts={parts.length ? parts.map((p) => ({ colour: p.colour, width: p.count })) : [{ colour: UNDYED, width: 1 }]} /></div>;
}

export const percent = (part: number, all: number) => (all ? `${Math.round((part / all) * 100)}%` : "");

const GROUPS = {
  All: () => true, Drafts: (s: CampaignStatus) => s === "Draft", Scheduled: (s: CampaignStatus) => s === "Scheduled",
  Sending: (s: CampaignStatus) => s === "Running" || s === "Paused", Finished: (s: CampaignStatus) => s === "Done" || s === "Stopped",
};
type Group = keyof typeof GROUPS;

export function CampaignsPage() {
  const change = useMay()("campaigns", "change");
  const go = useNavigate();
  const { data, error, reload } = useLoad(useCallback(() => api<CampaignRow[]>("GET", "/campaigns"), []));
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<Group>("All");
  const shown = data?.filter((c) => GROUPS[group](c.status) && `${c.name} ${c.templateName}`.toLowerCase().includes(q.trim().toLowerCase())) ?? [];
  useRepeat(reload, 10, !!data?.some((c) => c.status === "Running" || c.status === "Scheduled"));
  return (
    <div className="page">
      <header className="page-head"><h1>Bulk campaigns</h1>{change && <Button look="main" onClick={() => go("/campaigns/new")}><Plus size={17} aria-hidden /> New campaign</Button>}</header>
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      {!data ? !error && <Loading /> : data.length === 0 ? (
        <Empty title="No campaigns yet"><p>A campaign sends one approved template to many parties, now or at a time you choose, and shows who read it and who answered.</p>{change && <Button look="main" onClick={() => go("/campaigns/new")}>Plan the first campaign</Button>}</Empty>
      ) : (
        <>
          <div className="row filters">
            <SearchBox label="Search campaigns" onChange={setQ} />
            <Choice label="State" value={group} options={(Object.keys(GROUPS) as Group[]).map((g) => [g, <>{g} <small>{data.filter((c) => GROUPS[g](c.status)).length}</small></>])} onChange={setGroup} />
          </div>
          {shown.length === 0 ? <p className="muted">No campaign fits.</p> : (
            <div className="scroll">
              <table className="campaigns">
                <thead><tr><th>Campaign</th><th>When</th><th>State</th><th className="num">Receivers</th><th>How far it got</th><th className="num">Delivered</th><th className="num">Read</th><th className="num">Replied</th><th><span className="sr">Actions</span></th></tr></thead>
                <tbody>{shown.map((c) => (
                  <tr key={c.id}>
                    <td><Link className="strong" to={`/campaigns/${c.id}`}>{c.name}</Link><p className="muted small">{c.templateName}</p>{c.problem && <p className="bad small">{c.problem}</p>}</td>
                    <td className="nowrap">{c.scheduledAt || c.startedAt ? when(c.startedAt ?? c.scheduledAt!) : ""}<p className="muted small">{c.scheduledAt ? "At a set time" : c.startedAt ? "At once" : "Not sent"}</p></td>
                    <td><CampaignBadge status={c.status} /></td>
                    <td className="num strong">{c.counts.total > 0 && c.counts.total.toLocaleString("en-IN")}</td>
                    <td>{c.counts.total > 0 && <ReachCloth counts={c.counts} />}</td>
                    {([c.counts.delivered, c.counts.read, c.counts.replied]).map((n, i) => <td key={i} className="num nowrap">{c.counts.total > 0 && <>{n.toLocaleString("en-IN")} <small className="muted">{percent(n, c.counts.total)}</small></>}</td>)}
                    <td className="actions"><div className="row tight">
                      {c.status === "Draft" ? change && <IconButton label={`Go on with ${c.name}`} onClick={() => go(`/campaigns/${c.id}`)}><Pencil size={16} /></IconButton> : <IconButton label={`Report of ${c.name}`} onClick={() => go(`/campaigns/${c.id}`)}><ChartColumn size={17} /></IconButton>}
                      {change && c.status !== "Draft" && <IconButton label={`Copy ${c.name}`} onClick={() => go(`/campaigns/new?from=${c.id}`)}><Copy size={16} /></IconButton>}
                    </div></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}
      {data && data.length === 200 && <p className="muted">These are the latest {plural(200, "campaign")}.</p>}
    </div>
  );
}

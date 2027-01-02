import { Link } from "react-router-dom";
import { HOOK_EVENTS, type WorkflowRow } from "../shared/api.ts";
import { scheduleText } from "../shared/schedule.ts";
import { silk } from "../cloth.tsx";
import { when } from "../ui.tsx";
import { AddSet } from "./AddSet.tsx";
import { FlowPage } from "./FlowPage.tsx";
import { RunBadge } from "./Runs.tsx";

export const WorkflowsPage = () => (
  <FlowPage<WorkflowRow> kind="workflow" title="Workflows" add="New workflow" about="A workflow does things by itself: another program sends data, it is a certain time, or something happens here, and it sends the right template, adds a row or tells the team."
    ifDeleted="What it does stops at once." colours={(w) => Array.from({ length: w.branches }, (_, i) => silk(i))} search={(w) => w.templates.join(" ")}
    sample={(w) => <><p className="muted small">{w.on === "webhook" ? "When another program sends data" : w.on === "time" ? w.when && `${scheduleText(w.when)}${w.nextAt ? `. Next: ${when(w.nextAt)}` : ""}` : `When this happens: ${HOOK_EVENTS[w.on]}`}</p>{w.templates.length > 0 && <p className="small">Sends {w.templates.join(", ")}</p>}</>}
    column={{ name: "Last run", cell: (w) => w.lastRun && <><Link to={`/automations/runs?workflow=${w.id}`}><RunBadge status={w.lastRun.status} /></Link> <span className="nowrap">{when(w.lastRun.at)}</span>{w.lastRun.error && <p className="bad small">{w.lastRun.error}</p>}</> }}
    more={(reload) => <AddSet onAdded={reload} />}
    starts={[
      ["empty", "An empty drawing", "You add every box yourself"],
      ["reminder", "Payment reminder", "Each morning, every party in a Google Sheet whose payment is due today gets a template. Two days later the team hears who still has not paid"],
      ["bands", "Score bands", "Another program or sheet sends a name, a number and a score, and each band of scores gets its own template"],
      ["closed", "Complaint closed", "The party gets a template when their complaint is closed"],
    ]} />
);

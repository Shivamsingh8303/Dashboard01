import { memo, useCallback, useMemo, useState, type CSSProperties } from "react";
import { Background, BackgroundVariant, Controls, Handle, MiniMap, Position, ReactFlow, ReactFlowProvider, type Edge, type Node, type NodeProps } from "@xyflow/react";
import {
  ArrowLeft, Bot, CalendarClock, Code, CreditCard, Database, ExternalLink, FileText, Filter, GitBranch, Globe, History, Hourglass, Mail, MessageCircle, MousePointerClick, PenLine, Repeat, Sheet, Sparkles, Split, BoxSelect as SquareDashed, Table2, Webhook, X, type LucideIcon,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import type { N8nBox, N8nFull, N8nNote } from "../shared/n8n.ts";
import { api } from "../api.ts";
import { AddFile, N8nRunBadge, N8nState } from "../pages/N8n.tsx";
import { useMay } from "../session.ts";
import { Button, ErrorNote, IconButton, Loading, useLoad, when } from "../ui.tsx";

/** The first that fits n8n's name of the box, with its colour. */
const LOOKS: [kind: RegExp, icon: LucideIcon, colour: string][] = [
  [/schedule|cron|interval/i, CalendarClock, "var(--thread-5)"], [/manualTrigger/i, MousePointerClick, "var(--thread-5)"], [/webhook/i, Webhook, "var(--thread-3)"], [/whatsApp/i, MessageCircle, "var(--thread-5)"],
  [/gmail|email|outlook|smtp/i, Mail, "var(--bad)"], [/httpRequest/i, Globe, "var(--thread-4)"], [/dataTable/i, Table2, "var(--thread-1)"], [/sheet|excel|airtable|spreadsheet/i, Sheet, "var(--good)"],
  [/^if$|switch/i, GitBranch, "var(--thread-2)"], [/filter/i, Filter, "var(--thread-2)"], [/^code$|function/i, Code, "var(--thread-1)"], [/^set$|edit/i, PenLine, "var(--thread-4)"], [/wait/i, Hourglass, "var(--thread-3)"],
  [/splitInBatches|loop/i, Repeat, "var(--thread-2)"], [/merge|splitOut|limit|aggregate|sort/i, Split, "var(--thread-2)"], [/agent|chain/i, Bot, "var(--thread-plain)"], [/^lm|openAi|anthropic|gemini|embedding/i, Sparkles, "var(--thread-plain)"],
  [/postgres|mySql|mongo|redis|memory|vector/i, Database, "var(--thread-plain)"], [/formTrigger|^form|file|pdf|extract/i, FileText, "var(--thread-2)"], [/stripe|razorpay|payment/i, CreditCard, "var(--thread-4)"],
];
const lookOf = (kind: string) => LOOKS.find(([fits]) => fits.test(kind)) ?? [null, SquareDashed, "var(--thread-plain)"] as const;
const startsIt = (kind: string) => /trigger$|^webhook$/i.test(kind);

const SIDE = 96, STEP = 34;

const BoxView = memo(function BoxView({ data: box }: NodeProps<Node<N8nBox & Record<string, unknown>>>) {
  const [, Icon, colour] = lookOf(box.kind);
  const many = box.outputs.length > 1;
  return (
    <div className={`n8n-box ${startsIt(box.kind) ? "n8n-start" : ""} ${box.off ? "n8n-off" : ""}`} style={{ "--colour": colour, height: Math.max(SIDE, box.outputs.length * STEP) } as CSSProperties}>
      <Icon size={36} strokeWidth={1.7} aria-hidden />
      <p><strong>{box.name}</strong>{box.off && <small>Switched off</small>}</p>
      {!startsIt(box.kind) && <Handle type="target" id="in" position={Position.Left} isConnectable={false} />}
      {box.outputs.map((name, i) => (
        <Handle key={i} type="source" id={String(i)} position={Position.Right} isConnectable={false} style={{ top: `${((i + 1) * 100) / (box.outputs.length + 1)}%` }}>{many && <span className={name === "Error" ? "bad" : ""}>{name || "Done"}</span>}</Handle>
      ))}
      <Handle type="source" id="part" className="n8n-part" position={Position.Top} isConnectable={false} />
      <Handle type="target" id="parts" className="n8n-part" position={Position.Bottom} isConnectable={false} />
    </div>
  );
});

/** n8n's note colours, on this app's paper. */
const TINTS = ["--haldi", "--thread-1", "--bad", "--good", "--action", "--thread-4", "--edge"].map((name) => `color-mix(in srgb, var(${name}) 16%, var(--white))`);

const NoteView = memo(function NoteView({ data: note }: NodeProps<Node<N8nNote & Record<string, unknown>>>) {
  return (
    <div className="n8n-note" style={{ width: note.width, height: note.height, background: TINTS[note.colour - 1] ?? TINTS[0] }}>
      {note.text.split("\n").map((line, i) => {
        const text = line.replace(/^#+\s*/, "").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|__|`/g, "");
        return line.startsWith("#") ? <h2 key={i}>{text}</h2> : <p key={i}>{text || " "}</p>;
      })}
    </div>
  );
});

const nodeTypes = { box: BoxView, note: NoteView };
const FIT = { padding: "28px", maxZoom: 1 } as const;

export default function N8nDrawingPage() {
  const { id } = useParams();
  const { data, error, reload } = useLoad(useCallback(() => api<N8nFull>("GET", `/n8n/workflows/${id}`), [id]));
  if (error) return <div className="page"><ErrorNote retry={reload}>{error}</ErrorNote><p><Link to="/n8n">Back to n8n</Link></p></div>;
  if (!data) return <Loading />;
  return <ReactFlowProvider key={id}><Drawing workflow={data} reload={reload} /></ReactFlowProvider>;
}

function Drawing({ workflow: w, reload }: { workflow: N8nFull; reload: () => unknown }) {
  const change = useMay()("workflows", "change");
  const [showRuns, setShowRuns] = useState(false);
  const nodes = useMemo<Node[]>(() => [
    ...w.drawing.notes.map((n): Node => ({ id: n.id, type: "note", position: { x: n.x, y: n.y }, data: n, zIndex: -1, focusable: false })),
    ...w.drawing.boxes.map((b): Node => ({ id: b.id, type: "box", position: { x: b.x, y: b.y }, data: b, ariaLabel: b.name })),
  ], [w]);
  const edges = useMemo<Edge[]>(() => w.drawing.lines.map((l, i) => ({
    id: String(i), source: l.from, target: l.to, sourceHandle: l.part ? "part" : String(l.output), targetHandle: l.part ? "parts" : "in", focusable: false, className: l.part ? "n8n-line n8n-line-part" : "n8n-line",
  })), [w]);
  return (
    <div className="builder">
      <header className="bar">
        <Link to="/n8n" className="icon-btn" aria-label="Back to n8n"><ArrowLeft size={19} /></Link>
        <h1 className="n8n-name">{w.name}</h1>
        <N8nState active={w.active} />
        {w.fileAt && <span className="muted small wide-only">File of {when(w.fileAt)}</span>}
        {w.fileAt && change && <AddFile label="Newer file" onAdded={reload} />}
        {!w.fileAt && <Button aria-pressed={showRuns} onClick={() => setShowRuns(!showRuns)}><History size={16} /> Runs</Button>}
        {w.url && <a className="btn btn-main" href={w.url} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden /> Open in n8n</a>}
      </header>
      <div className="stage">
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} deleteKeyCode={null} minZoom={0.1} maxZoom={1.6} fitView fitViewOptions={FIT}>
          <Background variant={BackgroundVariant.Dots} gap={16} />
          <Controls fitViewOptions={FIT} showInteractive={false} position="bottom-left" />
          {nodes.length > 12 && <MiniMap pannable zoomable position="bottom-right" nodeColor={(n) => (n.type === "note" ? "var(--track)" : "var(--edge)")} />}
        </ReactFlow>
        {showRuns && (
          <div className="problem-list n8n-runs" role="region" aria-label="Runs">
            <header><h2>Latest runs</h2><IconButton label="Close" onClick={() => setShowRuns(false)}><X size={17} /></IconButton></header>
            {w.runs.length === 0 ? <p className="muted">It has not run yet.</p> : <ul>{w.runs.map((r) => <li key={r.id}><N8nRunBadge run={r} /><a href={`${w.url}/executions/${r.id}`} target="_blank" rel="noreferrer">{when(r.at)}</a></li>)}</ul>}
          </div>
        )}
      </div>
    </div>
  );
}

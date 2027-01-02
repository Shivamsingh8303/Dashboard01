import { memo, useEffect, useRef, type CSSProperties } from "react";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, Handle, Position, useUpdateNodeInternals, type EdgeProps, type NodeProps } from "@xyflow/react";
import { CircleAlert, Copy, Trash2, X } from "lucide-react";
import { boxTitle, incomingWords, isStart, outputsOf, type Box } from "../shared/flow.ts";
import { newSchedule, scheduleText } from "../shared/schedule.ts";
import { BOX_INFO, summaryOf, threadOf } from "./boxInfo.ts";
import { useCanvas, type BoxNode, type Thread } from "./canvas.ts";

export const BoxCard = memo(function BoxCard({ id, data: { box }, selected }: NodeProps<BoxNode>) {
  const tools = useCanvas();
  const outputs = outputsOf(box);
  const single = outputs.length === 1 && outputs[0]!.id === "next" && box.type !== "question" && !isStart(box);
  const update = useUpdateNodeInternals();
  const shape = outputs.map((o) => o.id).join();
  const drawn = useRef(shape);
  // The dots moved, so the lines must find them again. The first drawing is measured by the canvas itself.
  useEffect(() => {
    if (drawn.current === shape) return;
    drawn.current = shape;
    update(id);
  }, [update, id, shape]);

  const problems = tools.problems.get(id) ?? [];
  const errors = problems.filter((p) => p.level === "error");
  const Icon = BOX_INFO[box.type].icon;
  return (
    <div className={`box box-${isStart(box) ? "start" : box.type} ${selected ? "box-selected" : ""} ${errors.length ? "box-wrong" : ""} ${tools.marked.has(id) ? "box-marked" : ""}`} style={{ "--colour": tools.dyes.get(id) } as CSSProperties}>
      <div className="box-head">
        <i><Icon size={16} aria-hidden /></i><span>{boxTitle(box)}</span>
        {problems.length > 0 && <CircleAlert size={15} className={errors.length ? "bad" : "warn"} aria-label={problems.map((p) => p.text).join(" ")}><title>{problems.map((p) => p.text).join("\n")}</title></CircleAlert>}
      </div>
      {!isStart(box) && (
        <div className="box-tools nodrag">
          <button type="button" title="Copy box" aria-label={`Copy ${boxTitle(box)}`} onClick={(e) => { e.stopPropagation(); tools.copy(id); }}><Copy size={13} /></button>
          <button type="button" title="Delete box" aria-label={`Delete ${boxTitle(box)}`} onClick={(e) => { e.stopPropagation(); tools.remove(id); }}><Trash2 size={13} /></button>
        </div>
      )}
      <Body box={box} />
      {!single && outputs.length > 0 && (
        <ul className="box-outs">
          {outputs.map((o, i) => (
            <li key={o.id} className={threadOf(o.id, i).fallback ? "out-off" : ""}>
              <span>{o.label || <em>empty</em>}</span><Dot box={box} output={o} index={i} />
            </li>
          ))}
        </ul>
      )}
      {single && <Dot box={box} output={outputs[0]!} index={0} />}
      {!isStart(box) && <Handle type="target" position={Position.Left} className="dot-in" />}
    </div>
  );
});

function Body({ box }: { box: Box }) {
  const { titleOf, people, templates, segments } = useCanvas();
  const nameIn = (all: { id: string; name: string }[]) => (id: string) => all.find((x) => x.id === id)?.name ?? null;
  if (box.type === "start") return <p className="box-note">{{ exact: "When a party taps or writes exactly:", contains: "When a message has the word:", firstOfDay: "When a party writes:" }[box.data.match]}</p>;
  if (box.type === "trigger") return box.data.on === "webhook" ? <><p className="box-note">Another program sends:</p><p className="box-text">{incomingWords(box.data).join(", ") || <em>No fields yet</em>}</p></> : box.data.on === "time" ? <p className="box-text">{scheduleText(box.data.when ?? newSchedule())}</p> : <p className="box-note">Starts by itself when this happens:</p>;
  if (box.type === "message" || box.type === "question") return <p className="box-text">{box.data.text || <em>No text yet</em>}</p>;
  if (box.type === "check") return <p className="box-note">When {box.data.value || "(nothing chosen)"}</p>;
  return <p className="box-text">{summaryOf(box, titleOf, nameIn(people), nameIn(templates), nameIn(segments))}</p>;
}

/** The end of a line. Drag it to a box, or click it to add the next box here. */
function Dot({ box, output, index }: { box: Box; output: { id: string; label: string }; index: number }) {
  const { connected, addAfter } = useCanvas();
  const free = !connected.has(`${box.id}:${output.id}`);
  // "Next" takes the colour that runs through the box.
  const colour = output.id === "next" && !isStart(box) ? undefined : threadOf(output.id, index).colour;
  return (
    <Handle type="source" id={output.id} position={Position.Right} className={`dot-out ${free ? "dot-free" : ""}`} style={colour ? { "--colour": colour } as CSSProperties : undefined}
      title={free ? "Click to add the next box, or drag to a box" : "Drag to another box to move this line"}
      onClick={(e) => { if (free) addAfter({ source: box.id, sourceHandle: output.id }, { x: e.clientX, y: e.clientY }); }} />
  );
}

export const ThreadLine = memo(function ThreadLine({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<Thread>) {
  const { cut } = useCanvas();
  const [path, x, y] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
  return (
    <>
      <BaseEdge id={id} path={path} interactionWidth={22} className={data?.fallback ? "thread thread-off" : "thread"} style={{ stroke: data?.colour }} />
      {selected && (
        <EdgeLabelRenderer>
          <button type="button" className="thread-cut nodrag nopan" title="Remove line" aria-label="Remove line" style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }} onClick={() => cut(id)}><X size={13} /></button>
        </EdgeLabelRenderer>
      )}
    </>
  );
});

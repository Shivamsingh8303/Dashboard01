import { createContext, useContext } from "react";
import type { Edge, Node } from "@xyflow/react";
import { isStart, newBoxData, outputsOf, type Box, type BoxType, type Flow, type Problem } from "../shared/flow.ts";
import type { SegmentName } from "../shared/contacts.ts";
import type { PersonName, TemplateRow } from "../shared/api.ts";

export type BoxNode = Node<{ box: Box }, "box">;
export type Thread = Edge<{ colour?: string; fallback?: boolean }, "thread">;
/** The end of a box that a new box will hang on. */
export type From = { source: string; sourceHandle: string };

export const toNodes = (flow: Flow): BoxNode[] => flow.boxes.map(nodeOf);
export const nodeOf = (box: Box): BoxNode => ({ id: box.id, type: "box", position: box.position, data: { box }, deletable: !isStart(box) });
export const toThreads = (flow: Flow): Thread[] => flow.lines.map((l) => ({ ...l, type: "thread" }));

export function toFlow(nodes: BoxNode[], threads: Thread[]): Flow {
  return {
    boxes: nodes.map((n) => ({ ...n.data.box, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) } })),
    lines: threads.map((t) => ({ id: t.id, source: t.source, sourceHandle: t.sourceHandle ?? "next", target: t.target })),
  };
}

export const newId = () => Math.random().toString(36).slice(2, 10);

export function newBox(type: BoxType, nodes: BoxNode[], position: { x: number; y: number }): Box {
  const data = newBoxData(type);
  if (type === "question") (data as { options: unknown }).options = [{ id: newId(), label: "" }];
  if (type === "check") (data as { rules: unknown }).rules = [{ id: newId(), op: "equals", a: "", b: "" }];
  return { id: newId(), no: nextNo(nodes), type, position, data } as Box;
}
export const nextNo = (nodes: BoxNode[]) => Math.max(0, ...nodes.map((n) => n.data.box.no)) + 1;

/** Each output has one line, so a new one replaces the old. */
export function connect(threads: Thread[], from: From, target: string | null): Thread[] {
  const others = threads.filter((t) => !(t.source === from.source && t.sourceHandle === from.sourceHandle));
  return target ? [...others, { id: `${from.source}:${from.sourceHandle}`, ...from, target, type: "thread" }] : others;
}

/** Drops lines whose output is gone, for example after an option was removed. */
export function prune(threads: Thread[], box: Box): Thread[] {
  const outputs = new Set(outputsOf(box).map((o) => o.id));
  return threads.filter((t) => t.source !== box.id || outputs.has(t.sourceHandle ?? "next"));
}

const BOX_WIDTH = 270;

/** A place beside `near` that does not cover another box. */
export function freeSpot(nodes: BoxNode[], near: { x: number; y: number }): { x: number; y: number } {
  const spot = { ...near };
  while (nodes.some((n) => Math.abs(n.position.x - spot.x) < BOX_WIDTH && spot.y < n.position.y + (n.measured?.height ?? 120) + 24 && spot.y + 130 > n.position.y)) spot.y += 40;
  return spot;
}

export interface CanvasTools {
  problems: Map<string, Problem[]>;
  /** Where the test phone waits for an answer, or the boxes that a test run came through. */
  marked: ReadonlySet<string>;
  people: PersonName[];
  templates: TemplateRow[];
  segments: SegmentName[];
  titleOf: (id: string) => string | null;
  connected: Set<string>;
  /** The colour of the thread that runs through each box. */
  dyes: Map<string, string>;
  addAfter: (from: From, at: { x: number; y: number }) => void;
  copy: (id: string) => void;
  remove: (id: string) => void;
  cut: (threadId: string) => void;
}
export const Canvas = createContext<CanvasTools | null>(null);
export function useCanvas(): CanvasTools {
  const tools = useContext(Canvas);
  if (!tools) throw new Error("Used outside the canvas");
  return tools;
}

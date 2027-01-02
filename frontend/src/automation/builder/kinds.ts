import type { Area } from "../shared/access.ts";
import type { FlowKind } from "../shared/flow.ts";

/** Bots and workflows are drawn on the same canvas. This is where they differ. */
export const KINDS: Record<FlowKind, { noun: string; path: string; api: string; area: Area }> = {
  bot: { noun: "bot", path: "/bots", api: "/bots", area: "bots" },
  workflow: { noun: "workflow", path: "/automations", api: "/workflows", area: "workflows" },
};

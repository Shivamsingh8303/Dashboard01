// What the chat can use. Connectors are the data sources on the server; plugins add buttons and "/" commands.
export const CONNECTORS = [
  { id: "scoring", name: "Scoring data", about: "Scores, pending and late work of people and departments", unit: "rows" },
  { id: "systems", name: "System Details (FMS)", about: "Live Google Sheets: every FMS, checklist and system, and the tasks in the department checklists", unit: "systems" },
  { id: "ai", name: "Gemini AI", about: "Answers questions the ready answers do not cover" },
];

export const PLUGINS = [
  { id: "analyst", name: "Performance Analyst", about: "Score, reasons and next steps for a doer or department", commands: [
    ["report", "Performance report"], ["compare", "QC vs MDO score"], ["top", "Top 5 employees"], ["lowest", "Lowest score department"]] },
  { id: "briefing", name: "Daily Briefing", about: "Today at a glance", commands: [["today", "Today's summary"], ["pending", "Total pending"]] },
  { id: "trends", name: "Trends and Charts", about: "How the score moves over time", commands: [["trend", "Monthly trend"], ["yearly", "Yearly trend"]] },
  { id: "fms", name: "FMS Tracker", about: "Status and pending work of systems", commands: [["fms", "System status"], ["fmspending", "Most pending FMS"]] },
  { id: "checklist", name: "Checklists", about: "Pending tasks and score inside a department checklist", commands: [["mispending", "MIS checklist pending"], ["misscore", "MIS checklist score"], ["hrpending", "HR checklist pending"], ["housekeeping", "House Keeping checklist pending"]] },
  { id: "guide", name: "Scoring Guide", about: "How scoring works", commands: [["formula", "Score formula"]] },
  { id: "excel", name: "Excel Download", about: "Adds a Download button to answers that have a table (CSV, opens in Excel)", commands: [] },
];

export const commandsOf = (off) => PLUGINS.filter((p) => !off.includes(p.id)).flatMap((p) => p.commands.map(([cmd, ask]) => ({ cmd, ask, plugin: p.name })));
// Buttons above the question box: the first command of every plugin, then the second ones, and so on.
export function suggestionsOf(off) {
  const lists = PLUGINS.filter((p) => !off.includes(p.id)).map((p) => p.commands.map(([, ask]) => ask));
  return Array.from({ length: 4 }, (_, i) => lists.map((l) => l[i])).flat().filter(Boolean);
}
// "/to" -> the commands that start with "to". Nothing once a space is typed.
export const matchCommands = (input, off) => (/^\/\S*$/.test(input) ? commandsOf(off).filter((c) => c.cmd.startsWith(input.slice(1).toLowerCase())) : []);

export const tableOf = (m) => m.report?.table || m.table || (m.chart ? { columns: ["Name", m.chart.metric], rows: m.chart.points.map((p) => [p.x, p.s]) } : null);

export function toCsv({ columns, rows }) {
  const cell = (v) => {
    let s = String(v ?? "");
    if (/^[=+@\t]|^-(?![\d.])/.test(s)) s = `'${s}`; // text that Excel would run as a formula
    if (/^-?\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(s)) s = s.replaceAll(",", ""); // 34,612 stays a number
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return [columns, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
export function downloadCsv(m) {
  const url = URL.createObjectURL(new Blob(["\uFEFF" + toCsv(tableOf(m))], { type: "text/csv;charset=utf-8" }));
  const name = (m.question || "answer").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50) || "answer";
  Object.assign(document.createElement("a"), { href: url, download: `BSM-${name}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Turns results that are already calculated into a small chart for the chat. Never adds or changes a number.
// -> { type: "bar"|"line", title, metric, points: [{ x, v, s }] } where s is the value exactly as written in the answer.
const MIN_POINTS = 3; // one or two values read better as text
const LABEL = { score: "Score", completion: "Completion %", pending: "Pending", late: "Late", planned: "Planned", actual: "Completed" };
const FIELD = { completion: "completionRate", actual: "completed" };

function make(type, title, metric, items) {
  const points = items
    .map(([x, shown]) => ({ x: String(x), v: String(shown ?? "").trim() ? Number(String(shown).replace(/[,%]/g, "")) : NaN, s: String(shown) }))
    .filter((p) => Number.isFinite(p.v));
  return points.length >= MIN_POINTS && points.some((p) => p.v !== 0) ? { type, title, metric, points } : null;
}

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function timeOf(label) { // "26/12/2026" or "Dec 2026"
  const d = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(label), m = /^([A-Z][a-z]{2}) (\d{4})/.exec(label);
  if (d) return Date.UTC(+d[3], d[2] - 1, +d[1]);
  return m && MONTH.includes(m[1]) ? Date.UTC(+m[2], MONTH.indexOf(m[1])) : NaN;
}

// Tables from the ready-made answers.
export function chartFromTable(table, intent = "") {
  if (!table) return null;
  const at = (name) => table.columns.indexOf(name);
  const metric = /^pending_/.test(intent) ? "Pending" : /^late_/.test(intent) ? "Late" : "Score";
  const time = ["Month", "Date"].find((c) => at(c) === 0);
  if (time && at(metric) > 0) {
    const rows = table.rows.map((r) => [r, timeOf(String(r[0]))]);
    if (rows.some(([, d]) => Number.isNaN(d))) return null;
    return make("line", `${metric} by ${time.toLowerCase()}`, metric, rows.sort((a, b) => a[1] - b[1]).map(([r]) => [r[0], r[at(metric)]]));
  }
  const who = table.columns[0] === "#" ? table.columns[1] : "";
  if (!["Employee", "Department"].includes(who) || at(metric) < 0) return null;
  return make("bar", `${metric} by ${who.toLowerCase()}`, metric, table.rows.map((r) => [r[1], r[at(metric)]]));
}

// Results of the data functions.
export function chartFromResult(name, r) {
  if (!r || r.noData) return null;
  if (name === "getTrend" && r.rows) return make("line", `Score by ${r.by}`, "Score", r.rows.map((x) => [x.period, x.score]));
  if (name === "getTopBottom" && r.rows) return make("bar", `${LABEL[r.metric]} by ${r.by}`, LABEL[r.metric], r.rows.map((x) => [x.name, x[FIELD[r.metric] || r.metric]]));
  if (name === "getPendingItems" && r.rows) return make("bar", `Pending by ${r.by}`, "Pending", r.rows.map((x) => [x.name, x.pending]));
  if (name === "getDepartmentScore" && r.departments) return make("bar", "Score by department", "Score", r.departments.map((x) => [x.department, x.score]));
  return null;
}

export const trendTable = (r) => ({
  columns: [r.by === "year" ? "Year" : "Month", "Score", "Completed", "Completion %"],
  rows: r.rows.map((x) => [x.period, String(x.score), x.completed, x.completionRate]),
});

// "show chart of department score" -> "department score", so the ready-made answers understand it.
const CHART = /\b(?:(?:show|give|make|draw|create)\s+(?:me\s+)?)?(?:(?:a|the|in|as)\s+)*(?:bar\s+|line\s+)?(?:charts?|graphs?)\b(?:\s+(?:of|for)\b)?/gi;
export const withoutChartWords = (q) => q.replace(CHART, " ").replace(/\s+/g, " ").trim();

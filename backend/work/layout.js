// Finds the parts of a Checklist or FMS tab. Both follow one pattern: some columns that say what the row is about,
// then one or more steps that start with "Planned" and have "Actual", "Status" and "Remarks".
// An FMS also has the rows What / Who / How / When above its header.
// Filled in by the sheet or by this page, never by hand.
export const AUTOMATIC = /^(task ?id|time ?stamp|time delay|duplicate)$/i;
export const letter = (i) => { let s = ""; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
const tidy = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const PLAN = /^plan(ned)?( date| time)?$/i, ACTUAL = /^actual( date| time)?$/i, STATUS = /status|^yes ?\/ ?no$/i, NAME = /^(name|doer|doer name)$/i;

// Which columns the dashboard shows in its short list. The others are in the edit window. -1 = the sheet has no such column.
export function mainColumns(labels, base) {
  const used = new Set(), take = (...res) => { for (const re of res) for (let c = 0; c < base; c++) if (!used.has(c) && re.test(labels[c]) && !/e-?mail|phone|mobile|link|password/i.test(labels[c])) { used.add(c); return c; } return -1; };
  const group = take(NAME, /vendor|supplier|party|customer/i, /accountable|doer/i, /dep(art)?(ment|t)\b(?!.*head)/i);
  const qty = take(/^(total )?(qty|quantity)\b/i, /no\.? of vacanc/i);
  const item = take(/^task$/i, /item|product|particular|system name|candidate name/i, /task|designation|description/i, /name/i);
  const under = take(/machine/i, /dep(art)?(ment|t)\b(?!.*head)/i, /position|location|designation/i);
  const date = take(/^time ?stamp$/i, /^date$/i, /date/i);
  const id = take(/^task ?id$/i, /\b(gp|po|order|bill|challan|lot|job|biodata)\b.*\b(no|code|id)\b/i, /\bno\.?$|\bid$|\bcode$/i);
  const more = [take(/deliver/i, /^freq/i, /frq|frequency/i, /priority|ranking/i)].filter((c) => c >= 0);
  if (item < 0 && id < 0 && date < 0) { const c = take(/./); return { group, qty, item: c, under, date, id, more }; }
  return { group, qty, item, under, date, id, more };
}

// `top` = the first rows of the tab as shown. Null when it is not a tab where work is done.
export function findLayout(top) {
  let head = -1, most = 0;
  top.forEach((row, i) => {
    const n = row.filter((v) => PLAN.test(tidy(v))).length;
    if (n > most && row.some((v) => ACTUAL.test(tidy(v)))) { head = i; most = n; }
  });
  if (head < 0) return null;
  const labels = top[head].map(tidy), starts = labels.flatMap((l, i) => (PLAN.test(l) ? [i] : []));
  if (!starts[0]) return null; // nothing that says what the row is about
  const rowOf = (re) => top.findIndex((r, i) => i < head && re.test(tidy(r[0])));
  const who = rowOf(/^who$/i), when = rowOf(/^when$/i), how = rowOf(/^how$/i), what = rowOf(/^what$/i) >= 0 ? rowOf(/^what$/i) : who - 1;
  const steps = starts.map((start, n) => {
    const end = (starts[n + 1] ?? labels.length) - 1, within = (re) => { for (let c = start; c <= end; c++) if (re.test(labels[c])) return c; return -1; };
    const cell = (r) => { if (r < 0) return null; for (let c = start; c <= end; c++) if (tidy(top[r][c])) return { row: r + 1, col: c, text: tidy(top[r][c]) }; return { row: r + 1, col: start, text: "" }; };
    return { n, start, end, planned: start, actual: within(ACTUAL), status: within(STATUS), what: cell(what)?.text || "", how: cell(how)?.text || "", who: cell(who), when: cell(when) };
  }).filter((s) => s.actual > 0);
  if (!steps.some((s) => s.status > 0)) return null; // a report or a list of dates, nothing to mark as done
  const checklist = labels.some((l) => /^task ?id$/i.test(l));
  if (checklist && !labels[0]) labels[0] = "Name"; // some checklists leave this header empty
  return {
    kind: checklist ? "checklist" : "fms", main: mainColumns(labels, starts[0]), headRow: head + 1, labels, steps, base: starts[0],
    name: labels.findIndex((l, i) => i < starts[0] && NAME.test(l)),
  };
}

// A step waits for work when it has a plan date and no Actual. "Rejected" or "Not Required" in Planned means no work.
export const isOpen = (row, s) => typeof row[s.planned] === "number" && row[s.planned] > 30000 && (row[s.actual] ?? "") === "";

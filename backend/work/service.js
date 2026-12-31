// Shows a Checklist or FMS sheet in the dashboard and writes a doer's work back into that same sheet.
// Rules: only systems of the System Details list; never a cell with a formula; never a row that has changed meanwhile.
import crypto from "node:crypto";
import { UserError, clean, dayText, nowSerial, parseDay } from "../correction/util.js";
import { AUTOMATIC, findLayout, isOpen, letter } from "./layout.js";

const TOP = 14, PAGE = 40, KEEP_MS = 60_000, MAX_TEXT = 2000;
const quote = (t) => `'${t.replace(/'/g, "''")}'`;
const PRIVATE = /pass ?word|^pass$/i; // never opened
const NOT_WORK = /^data feeder$/i; // only feeds the scoring
const CELL = "formattedValue,effectiveValue,userEnteredValue,hyperlink,effectiveFormat.numberFormat.type,dataValidation(condition,strict)";

export function createWork({ getApi, getSystems, log, account = "", now = Date.now }) {
  const kept = new Map(), queues = new Map(); // short memory, and one write at a time for each sheet
  const remember = async (k, load) => {
    const hit = kept.get(k);
    if (hit && now() - hit.at < KEEP_MS) return hit.data;
    const data = await load();
    kept.delete(k); kept.set(k, { at: now(), data });
    while (kept.size > 12) kept.delete(kept.keys().next().value);
    return data;
  };
  const forget = (id) => { for (const k of kept.keys()) if (k.startsWith(`${id}|`)) kept.delete(k); };

  async function ask(work, writing) {
    try { return (await work(getApi().spreadsheets)).data; } catch (e) {
      const code = Number(e.code || e.status || e.response?.status);
      if (writing && (code === 403 || /protected/i.test(e.message))) throw new UserError("The sheet did not allow this change: the cell is locked, or the dashboard only has view access. Ask the owner of the sheet.", null, e.message);
      if (code === 403 || code === 404) throw new UserError(`This system is not connected to the dashboard yet. Its owner has to share the sheet as Editor with ${account || "the dashboard's Google account"}.`, { notShared: true }, e.message);
      if (code === 429) throw new UserError("Google is busy right now. Wait a minute and try again.", null, e.message);
      throw e;
    }
  }

  async function book(id) {
    if (typeof id !== "string" || !(await getSystems()).some((s) => s.id === id)) throw new UserError("This system is not in the System Details list.");
    return remember(`${id}|book`, async () => {
      const meta = await ask((s) => s.get({ spreadsheetId: id, fields: "sheets.properties(title,sheetId,hidden,sheetType,gridProperties(rowCount,columnCount))" }));
      const tabs = meta.sheets.map((s) => s.properties).filter((p) => !p.hidden && p.gridProperties && !PRIVATE.test(p.title.trim()) && !NOT_WORK.test(p.title.trim()));
      if (!tabs.length) return [];
      const tops = await ask((s) => s.values.batchGet({ spreadsheetId: id, ranges: tabs.map((p) => `${quote(p.title)}!A1:${letter(Math.min(p.gridProperties.columnCount, 160) - 1)}${Math.min(TOP, p.gridProperties.rowCount)}`) }));
      return tabs.flatMap((p, i) => { const layout = findLayout(tops.valueRanges[i].values || []); return layout ? [{ title: p.title, sheetId: p.sheetId, rows: p.gridProperties.rowCount, ...layout }] : []; });
    });
  }
  async function tabOf(id, title) {
    const tab = (await book(id)).find((x) => x.title === title);
    if (!tab) throw new UserError("This tab was not found. Refresh and try again.");
    return tab;
  }

  async function choices(id, v, title) { // the options of a dropdown cell
    const c = v?.condition, list = (c?.values || []).map((x) => x.userEnteredValue);
    if (c?.type === "BOOLEAN") return ["TRUE", "FALSE"];
    if (c?.type === "ONE_OF_LIST") return list.map(clean).filter(Boolean);
    if (c?.type !== "ONE_OF_RANGE") return null;
    const a1 = list[0].replace(/^=/, ""), range = a1.includes("!") ? a1 : `${quote(title)}!${a1}`;
    if (PRIVATE.test(range.split("!")[0].replace(/'/g, ""))) return null;
    return remember(`${id}|list ${range}`, async () => [...new Set(((await ask((s) => s.values.get({ spreadsheetId: id, range }))).values || []).flat().map(clean).filter(Boolean))].slice(0, 500));
  }

  const isoDay = (v) => (typeof v === "number" && v > 30000 && v < 73051 ? new Date((Math.floor(v) - 25569) * 86400000).toISOString().slice(0, 10) : null);
  const isDate = (cell, label) => (cell?.effectiveValue?.numberValue != null ? /DATE/.test(cell.effectiveFormat?.numberFormat?.type || "") : /\bdate\b|^plan(ned)?$/i.test(label) && !cell?.effectiveValue?.stringValue);
  const shown = (cell) => clean(cell?.formattedValue);
  // Says which person, task or order the row is about. If this differs when saving, the row has moved.
  const keyOf = (tab, cells) => crypto.createHash("sha256").update(JSON.stringify(Array.from({ length: tab.base + 1 }, (_, c) => (cells[c]?.userEnteredValue?.formulaValue ? "" : shown(cells[c]))))).digest("hex").slice(0, 24);

  async function readRows(id, tab, numbers) {
    if (!numbers.length) return [];
    const last = letter(tab.labels.length - 1);
    const d = await ask((s) => s.get({ spreadsheetId: id, ranges: numbers.map((n) => `${quote(tab.title)}!A${n}:${last}${n}`), fields: `sheets.data(startRow,rowData.values(${CELL}))` }));
    const byRow = new Map(d.sheets[0].data.map((x) => [(x.startRow || 0) + 1, x.rowData?.[0]?.values || []]));
    return numbers.map((row) => ({ row, cells: byRow.get(row) || [] }));
  }
  async function present(id, tab, { row, cells }) {
    const out = [];
    for (let c = 0; c < tab.labels.length; c++) {
      const x = cells[c] || {}, options = await choices(id, x.dataValidation, tab.title), step = tab.steps.find((s) => c >= s.start && c <= s.end);
      const fixed = !!x.userEnteredValue?.formulaValue || c === step?.actual || !tab.labels[c] || AUTOMATIC.test(tab.labels[c]);
      const type = options ? "list" : isDate(x, tab.labels[c]) ? "date" : "text", n = x.effectiveValue?.numberValue;
      out.push({ v: shown(x), ...(fixed ? {} : { edit: type }), ...(!fixed && options && { options }), ...(!fixed && type === "date" && isoDay(n) && { day: isoDay(n) }), ...(/^https?:/i.test(x.hyperlink || "") && { link: x.hyperlink }) });
    }
    const plain = cells.map((x) => x?.effectiveValue?.numberValue ?? x?.formattedValue ?? "");
    return { row, key: keyOf(tab, cells), cells: out, open: tab.steps.filter((s) => isOpen(plain, s)).map((s) => s.n), late: tab.steps.filter((s) => isOpen(plain, s) && plain[s.planned] < Math.floor(nowSerial(now()))).map((s) => s.n),
      days: Object.fromEntries(tab.steps.map((s) => [s.n, [isoDay(plain[s.planned]), isoDay(plain[s.actual])]])) }; // planned and actual day of each step
  }

  function valueFor(input, cell, label, options, strict) { // what the sheet should hold
    const text = String(input ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim();
    if (text.length > MAX_TEXT) throw new UserError(`This text is too long. Use ${MAX_TEXT} characters or less.`);
    if (!text) return { userEnteredValue: {} };
    if (cell?.dataValidation?.condition?.type === "BOOLEAN") return { userEnteredValue: { boolValue: text.toUpperCase() === "TRUE" } };
    if (options && strict && !options.includes(clean(text))) throw new UserError(`"${text}" is not an option of "${label}".`);
    if (!options && isDate(cell, label)) {
      const day = parseDay(text);
      if (!day) throw new UserError(`The date in "${label}" is not correct.`);
      return { userEnteredValue: { numberValue: day }, date: !/DATE/.test(cell?.effectiveFormat?.numberFormat?.type || "") };
    }
    if (/^-?\d{1,15}(\.\d+)?$/.test(text) && !/^-?0\d/.test(text) && (cell?.effectiveValue?.numberValue != null)) return { userEnteredValue: { numberValue: Number(text) } };
    return { userEnteredValue: { stringValue: text } }; // a text that starts with = stays a text
  }
  const put = (tab, row, col, v, format) => ({ updateCells: { range: { sheetId: tab.sheetId, startRowIndex: row - 1, endRowIndex: row, startColumnIndex: col, endColumnIndex: col + 1 }, rows: [{ values: [{ userEnteredValue: v.userEnteredValue, ...(format && { userEnteredFormat: { numberFormat: format } }) }] }], fields: `userEnteredValue${format ? ",userEnteredFormat.numberFormat" : ""}` } });
  const oneByOne = (id, work) => { const run = (queues.get(id) || Promise.resolve()).then(work, work), tail = run.catch(() => {}); queues.set(id, tail); tail.then(() => { if (queues.get(id) === tail) queues.delete(id); }); return run; };

  return {
    // The Google account a sheet has to be shared with.
    shareAddress: async () => account,

    // The tabs of a system where work is done.
    async openSystem(user, id) {
      const tabs = await book(id);
      if (!tabs.length) throw new UserError("No tab with Planned, Actual and Status was found in this system, so it can only be used in Google Sheets.", { noWork: true });
      return tabs.map((x) => ({ title: x.title, kind: x.kind, labels: x.labels, base: x.base, main: x.main, steps: x.steps.map((s) => ({ n: s.n, start: s.start, end: s.end, planned: s.planned, actual: s.actual, status: s.status, what: s.what, how: s.how, who: s.who?.text ?? null, when: s.when?.text ?? null })) }));
    },

    // filter: { view: "due" | "open" | "all", step, name (a value of the group column: doer, vendor, department), q, from,
    //   start, end: only work planned on these days (yyyy-mm-dd) }. Today comes first, then older days, then what is still to come.
    async listRows(user, id, title, filter = {}) {
      const tab = await tabOf(id, title), first = tab.headRow + 1, f = filter || {};
      const all = await remember(`${id}|rows ${title}`, async () => (await ask((s) => s.values.get({ spreadsheetId: id, range: `${quote(title)}!A${first}:${letter(tab.labels.length - 1)}`, valueRenderOption: "UNFORMATTED_VALUE" }))).values || []);
      const tomorrow = Math.floor(nowSerial(now())) + 1, q = clean(f.q).toLowerCase(), name = clean(f.name), steps = tab.steps.filter((s) => f.step == null || s.n === f.step), group = tab.main.group, names = new Set(), hits = [];
      const counts = { due: 0, open: 0, all: 0 }, stats = { total: 0, done: 0, late: 0, pending: 0, onTime: 0, lateDone: 0, counted: 0, qty: 0 }, stepDue = {}, today = tomorrow - 1, isDay = (v) => typeof v === "number" && v > 30000;
      const serial = (x) => (/^\d{4}-\d\d-\d\d$/.test(x || "") && Number.isFinite(Date.parse(x)) ? Date.parse(x) / 86400000 + 25569 : null), start = serial(f.start), end = serial(f.end);
      const within = (v) => (start == null && end == null) || (isDay(v) && (start == null || v >= start) && (end == null || v < end + 1));
      let before = 0, latest = 0; // still pending from before these days; the last day before them that has work
      all.forEach((r, i) => {
        if (!r.slice(0, tab.base).some((v) => clean(v))) return;
        if (group >= 0 && clean(r[group]) && steps.some((s) => within(r[s.planned]))) names.add(clean(r[group]));
        if (name && clean(r[group]) !== name) return;
        if (q && !r.some((v) => (typeof v === "number" && v > 30000 && v < 73051 ? dayText(v) : String(v ?? "")).toLowerCase().includes(q))) return;
        if (start != null) for (const s of steps) if (isDay(r[s.planned]) && r[s.planned] < start) { if (isOpen(r, s)) before++; latest = Math.max(latest, r[s.planned]); }
        const open = steps.filter((s) => isOpen(r, s) && within(r[s.planned])), due = open.filter((s) => r[s.planned] < tomorrow);
        for (const s of tab.steps) if (isOpen(r, s) && r[s.planned] < tomorrow) stepDue[s.n] = (stepDue[s.n] || 0) + 1;
        const planned = f.step == null && start == null && end == null ? steps : steps.filter((s) => isDay(r[s.planned]) && within(r[s.planned]));
        for (const s of planned) if (isDay(r[s.planned])) {
          const actual = r[s.actual] ?? "", tooLate = isDay(actual) && Math.floor(actual) > Math.floor(r[s.planned]);
          stats.total++; if (actual !== "") stats.done++;
          if (actual === "" ? r[s.planned] < today : tooLate) stats.late++;
          if (actual === "" && r[s.planned] < tomorrow) stats.pending++;
          // For the score: work planned till today, without "Not Required".
          if (r[s.planned] < tomorrow && !/^not required$/i.test(clean(r[s.status]))) { stats.counted++; if (actual !== "") stats[tooLate ? "lateDone" : "onTime"]++; }
        }
        if (planned.length && typeof r[tab.main.qty] === "number") stats.qty += r[tab.main.qty];
        if (planned.length) counts.all++; if (open.length) counts.open++; if (due.length) counts.due++;
        const use = f.view === "all" ? planned : f.view === "open" ? open : due;
        if (use.length) hits.push({ n: first + i, at: Math.max(...use.map((s) => (typeof r[s.planned] === "number" ? r[s.planned] : 0))) });
      });
      hits.sort((a, b) => { const x = a.at >= tomorrow, y = b.at >= tomorrow; return x - y || (x ? a.at - b.at : Math.floor(b.at) - Math.floor(a.at)) || a.n - b.n; });
      const from = Math.max(0, Math.floor(Number(f.from)) || 0), rows = [];
      for (const r of await readRows(id, tab, hits.slice(from, from + PAGE).map((h) => h.n))) rows.push(await present(id, tab, r));
      return { rows, total: hits.length, from, counts, stats, stepDue, before, latest: isoDay(latest), names: [...names].sort((a, b) => a.localeCompare(b)) };
    },

    // changes: { "<column number>": { was: "text shown before", to: "new value" } }
    saveRow: (user, id, title, row, key, changes) => oneByOne(id, async () => {
      const tab = await tabOf(id, title), list = Object.entries(changes && typeof changes === "object" ? changes : {});
      if (!Number.isInteger(row) || row <= tab.headRow || !list.length || list.length > 60) throw new UserError("Nothing to save.");
      const [{ cells }] = await readRows(id, tab, [row]);
      if (keyOf(tab, cells) !== key) { forget(id); throw new UserError("Somebody changed or moved this row in the meantime. The list was refreshed; please check and try again.", { stale: true }); }
      const requests = [], notes = [];
      for (const [k, x] of list) {
        const c = Number(k), label = tab.labels[c], cell = cells[c];
        if (!Number.isInteger(c) || !label) throw new UserError("This column does not exist.");
        const step = tab.steps.find((s) => c >= s.start && c <= s.end);
        if (cell?.userEnteredValue?.formulaValue) throw new UserError(`"${label}" is filled in by a formula of the sheet and cannot be changed here.`);
        if (c === step?.actual || AUTOMATIC.test(label)) throw new UserError(`"${label}" is filled in automatically.`);
        if (shown(cell) !== clean(x?.was)) { forget(id); throw new UserError(`Somebody changed "${label}" in the meantime. The list was refreshed; please check and try again.`, { stale: true }); }
        const v = valueFor(x?.to, cell, label, await choices(id, cell?.dataValidation, title), cell?.dataValidation?.strict);
        requests.push(put(tab, row, c, v, v.date && { type: "DATE", pattern: "dd/mm/yyyy" }));
        notes.push({ cell: `${letter(c)}${row}`, label, from: shown(cell), to: String(x?.to ?? "").trim().slice(0, 300) });
        // An FMS writes Actual with its own formula. A checklist does not, so it is stamped here with the current time.
        const actual = cells[step?.actual];
        if (step && c === step.status && !actual?.userEnteredValue?.formulaValue) {
          const done = !!Object.keys(v.userEnteredValue).length && !/^pending$/i.test(clean(x.to)) && v.userEnteredValue.boolValue !== false;
          if (done && !shown(actual)) { const t = nowSerial(now()); requests.push(put(tab, row, step.actual, { userEnteredValue: { numberValue: t } }, !/DATE/.test(actual?.effectiveFormat?.numberFormat?.type || "") && { type: "DATE_TIME", pattern: "dd/mm/yyyy hh:mm:ss" })); notes.push({ cell: `${letter(step.actual)}${row}`, label: tab.labels[step.actual], from: "", to: dayText(t, true) }); }
          if (!done && shown(actual)) { requests.push(put(tab, row, step.actual, { userEnteredValue: {} })); notes.push({ cell: `${letter(step.actual)}${row}`, label: tab.labels[step.actual], from: shown(actual), to: "" }); }
        }
      }
      await ask((s) => s.batchUpdate({ spreadsheetId: id, requestBody: { requests } }), true);
      forget(id);
      await log({ at: new Date(now()), by: user.username, sheet: id, tab: title, row, changes: notes }).catch((e) => console.error("[work] log:", e.message));
      const [after] = await readRows(id, tab, [row]);
      return present(id, tab, after);
    }),

    // Who does a step, or how much time it has: the rows above the header of an FMS.
    saveStep: (user, id, title, n, field, was, to) => oneByOne(id, async () => {
      const at = ["who", "when"].includes(field) && (await tabOf(id, title)).steps.find((s) => s.n === n)?.[field];
      if (!at) throw new UserError("This step has no such field in the sheet.");
      const tab = await tabOf(id, title), [{ cells }] = await readRows(id, tab, [at.row]), cell = cells[at.col];
      if (cell?.userEnteredValue?.formulaValue) throw new UserError("This is filled in by a formula of the sheet and cannot be changed here.");
      if (shown(cell) !== clean(was)) { forget(id); throw new UserError("Somebody changed this in the meantime. Refresh and try again.", { stale: true }); }
      if (!clean(to)) throw new UserError("This cannot be empty.");
      const isNumber = cell?.effectiveValue?.numberValue != null; // the formulas of the step count with it
      if (field === "when" && isNumber && !/^\d{1,4}(\.\d+)?$/.test(clean(to))) throw new UserError("Give the time as a number, like it is in the sheet.");
      await ask((s) => s.batchUpdate({ spreadsheetId: id, requestBody: { requests: [put(tab, at.row, at.col, { userEnteredValue: isNumber && field === "when" ? { numberValue: Number(clean(to)) } : { stringValue: clean(to).slice(0, 200) } })] } }), true);
      forget(id);
      await log({ at: new Date(now()), by: user.username, sheet: id, tab: title, row: at.row, changes: [{ cell: `${letter(at.col)}${at.row}`, label: field, from: shown(cell), to: clean(to).slice(0, 200) }] }).catch((e) => console.error("[work] log:", e.message));
      return { text: clean(to).slice(0, 200) };
    }),
  };
}

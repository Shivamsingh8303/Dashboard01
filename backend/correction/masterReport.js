// Lowest parties of each master by metres, from the production file. Reads only.
import { config } from "./config.js";
import { isoDay, key, number, UserError } from "./util.js";
import { a1, ask, letterOf } from "./sheet.js";

const NAMES = { date: ["date"], master: ["master"], machine: ["machineno"], quality: ["quality"], party: ["party"], process: ["process"], issue: ["issuetype"], colour: ["colour"], batch: ["batchno"], taka: ["taka"], mtr: ["mtr"],
  std: ["stdmtr"], capacity: ["mchinecapacityinkgs", "machinecapacityinkgs", "machinecapacity"], weight: ["qualityweight"], eff: ["eff"] };
const WHAT = "The production file";

export function lowestGroups(rows, mode, top) {
  let groups;
  if (mode === "batch") groups = rows.map((r) => ({ party: r.party, mtr: r.mtr, rows: [r] }));
  else {
    const by = new Map();
    for (const r of rows) { const g = by.get(r.party) || { party: r.party, mtr: 0, rows: [] }; g.mtr += r.mtr; g.rows.push(r); by.set(r.party, g); }
    groups = [...by.values()];
  }
  groups = groups.sort((a, b) => a.mtr - b.mtr).slice(0, top);
  groups.forEach((g, i) => { g.rank = i + 1; g.batches = g.rows.length; g.rows.sort((a, b) => (a.date + a.batch > b.date + b.batch ? 1 : -1)); });
  return groups;
}

export function createMasterReport(getApi) {
  const id = config.transferSpreadsheetId, tab = config.transferTab;
  let masters = null, busy = Promise.resolve();
  const batch = async (ranges, majorDimension) => (await ask(() => getApi().spreadsheets.values.batchGet({ spreadsheetId: id, ranges: ranges.map((r) => a1(tab, r)), majorDimension }), WHAT)).valueRanges.map((x) => x.values || []);

  async function make(q) {
    if (q.listOnly && masters && Date.now() - masters.at < config.mastersMs) return { allMasters: masters.list };
    const [top] = await batch(["A1:AZ10"], "ROWS");
    const at = top.findIndex((r) => { const h = r.map(key); return h.includes("master") && h.includes("party"); }), head = (top[at] || []).map(key);
    const col = Object.fromEntries(Object.entries(NAMES).map(([k, names]) => [k, names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1]));
    if (at < 0 || col.taka < 0 || col.mtr < 0) throw new UserError("The headings MASTER, PARTY, TAKA and MTR were not found in the production file. Tell the person who manages this app.");
    const first = at + 2; // sheet row of the first data line

    // The tab is very long, so first only the columns we filter on
    const need = ["master", "party", "mtr", "batch", ...(q.listOnly ? [] : ["date"])].filter((k) => col[k] >= 0);
    const got = Object.fromEntries((await batch(need.map((k) => `${letterOf(col[k])}${first}:${letterOf(col[k])}`), "COLUMNS")).map((c, i) => [need[i], c[0] || []]));
    const text = (k, i) => String(got[k]?.[i] ?? "").trim();
    const all = new Set(), seen = new Set(), by = new Map();
    for (let i = 0; i < got.master.length; i++) {
      const master = text("master", i), party = text("party", i), mtr = number(text("mtr", i)), no = text("batch", i);
      if (!master || !party || mtr <= 0 || key(party) === "party" || key(master) === "master" || key(no) === "batch") continue; // empty, zero, or a repeated heading
      all.add(master);
      if (q.listOnly || (q.master && master !== q.master)) continue;
      const date = isoDay(text("date", i));
      if ((q.from && (!date || date < q.from)) || (q.to && (!date || date > q.to))) continue;
      const same = [master, date, no, party].join("|");
      if (no && seen.has(same)) continue; // the same batch is listed twice
      seen.add(same);
      if (!by.has(master)) by.set(master, []);
      by.get(master).push({ at: i, party, date, batch: no, mtr });
    }
    const allMasters = [...all].sort();
    masters = { at: Date.now(), list: allMasters };
    if (q.listOnly) return { allMasters };

    const limit = Math.min(Math.max(Math.trunc(Number(q.top)) || 5, 1), 50), mode = q.mode === "batch" ? "batch" : "party";
    const result = [...by.keys()].sort().map((master) => ({ master, groups: lowestGroups(by.get(master), mode, limit) }));

    // Then the other columns, only for the lines that are shown
    const picked = result.flatMap((m) => m.groups.flatMap((g) => g.rows)).sort((a, b) => a.at - b.at), parts = [];
    for (const r of picked) { const p = parts.at(-1); if (p && r.at - p.end < 300) { p.end = r.at; p.rows.push(r); } else parts.push({ start: r.at, end: r.at, rows: [r] }); }
    const lastCol = letterOf(Math.max(...Object.values(col)));
    for (let i = 0; i < parts.length; i += 100) {
      const some = parts.slice(i, i + 100), lines = await batch(some.map((p) => `A${first + p.start}:${lastCol}${first + p.end}`), "ROWS");
      some.forEach((p, n) => p.rows.forEach((r) => {
        const line = lines[n][r.at - p.start] || [], get = (k) => (col[k] < 0 ? "" : String(line[col[k]] ?? "").trim());
        r.taka = number(get("taka"));
        for (const k of ["machine", "quality", "process", "issue", "colour", "std", "capacity", "weight", "eff"]) r[k] = get(k);
        delete r.at;
      }));
    }
    for (const m of result) for (const g of m.groups) g.taka = g.rows.reduce((s, r) => s + r.taka, 0);
    return { masters: result, allMasters, mode, top: limit };
  }
  return (q) => { const run = busy.then(() => make(q)); busy = run.catch(() => {}); return run; }; // one at a time: it uses a lot of memory
}

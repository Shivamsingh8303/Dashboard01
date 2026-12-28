// A small Google Sheet in memory, for the Correction tests. Knows only the calls and formulas we use.
import { LETTERS } from "../correction/config.js";

const HEAD = ["Request ID", "Timestamp", "Asigned By", "Dept", "Request Type", "Priority", "System Name", "Description for your request", "Attachment", "Assign To", "Expected Completion Date", "Remark", "Doer", "Plan Date to Start", "Completion Date", "Status", "Notes"];
const LISTS = { E: ["New", "Change"], F: ["High", "Low"], J: ["Asha", "Ravi"], M: ["Doer", "Asha", "Ravi"], P: ["Status", "Pending", "Running", "Done"] };
export const PLAN = (r) => `=IF(B${r}="","",INT(B${r})+2)`;
const colNo = (s) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const err = (code, m) => Object.assign(new Error(m), { code });

export function fakeSheet({ rows = [], extra = [], production = [] } = {}) {
  // each row: { A: "R-1", M: { f: "=J3" }, B: 46000 }
  const grid = [[], [...HEAD, ...extra].map((v) => ({ v })), ...rows.map((r) => { const line = []; for (const l in r) line[colNo(l)] = r[l]?.f ? { f: r[l].f } : { v: r[l] }; return line; })];
  const state = { grid, writes: 0, fail: null, afterWrite: null, code: 0 };
  const cell = (r, c) => grid[r - 1]?.[c];
  function value(r, c) {
    const x = cell(r, c);
    if (!x?.f) return x?.v ?? "";
    let m;
    if ((m = /^=J(\d+)$/.exec(x.f))) return value(+m[1], 9);
    if ((m = /^=IF\(B(\d+)="","",INT\(B\d+\)\+2\)$/.exec(x.f))) { const b = value(+m[1], 1); return b === "" ? "" : Math.floor(b) + 2; }
    if ((m = /^=IF\(H(\d+)="","","Pending"\)$/.exec(x.f))) return value(+m[1], 7) === "" ? "" : "Pending";
    throw new Error(`formula? ${x.f}`);
  }
  const area = (a1) => { const m = /!([A-Z]+)(\d+):([A-Z]+)(\d*)$/.exec(a1); return { c1: colNo(m[1]), r1: +m[2], c2: colNo(m[3]), r2: m[4] ? +m[4] : grid.length }; };
  const trim = (rows) => { const x = rows.map((r) => { r = [...r]; while (r.length && r.at(-1) === "") r.pop(); return r; }); while (x.length && !x.at(-1).length) x.pop(); return x; };
  const block = (a1, f) => { const { c1, r1, c2, r2 } = area(a1), out = []; for (let r = r1; r <= Math.min(r2, grid.length); r++) out.push(Array.from({ length: c2 - c1 + 1 }, (_, i) => f(r, c1 + i))); return out; };
  const check = () => { if (state.code) throw err(state.code, "refused"); };
  const move = (f, from, to) => f.replace(/([A-Z])(\d+)/g, (_, l, n) => l + (+n - from + to));
  const change = (q) => {
    if (q.updateCells) {
      const { range: g, rows: [{ values: [c] }], fields } = q.updateCells, row = (grid[g.startRowIndex] ||= []), old = row[g.startColumnIndex] || {}, e = c.userEnteredValue || {};
      if (g.sheetId !== 7) throw err(400, "no such tab");
      row[g.startColumnIndex] = { ...(e.formulaValue ? { f: e.formulaValue } : { v: e.numberValue ?? e.stringValue ?? "" }), fmt: fields.includes("numberFormat") ? c.userEnteredFormat?.numberFormat : old.fmt };
    } else if (q.insertDimension) grid.splice(q.insertDimension.range.startIndex, 0, []);
    else if (q.deleteDimension) grid.splice(q.deleteDimension.range.startIndex, 1);
    else if (q.copyPaste) {
      const { source: s, destination: d, pasteType } = q.copyPaste;
      if (pasteType === "PASTE_FORMULA") for (let c = s.startColumnIndex; c < s.endColumnIndex; c++) grid[d.startRowIndex][c] = { ...grid[s.startRowIndex][c], f: move(grid[s.startRowIndex][c].f, s.startRowIndex, d.startRowIndex) };
    } else throw new Error("unknown request");
  };
  const api = { spreadsheets: {
    values: {
      async get({ range, valueRenderOption }) { check(); return { data: { values: trim(block(range, (r, c) => (valueRenderOption === "FORMULA" ? cell(r, c)?.f ?? cell(r, c)?.v ?? "" : value(r, c)))) } }; },
      async batchGet({ ranges, majorDimension }) {
        check();
        return { data: { valueRanges: ranges.map((a) => {
          const { c1, r1, c2, r2 } = (() => { const m = /!([A-Z]+)(\d+):([A-Z]+)(\d*)$/.exec(a); return { c1: colNo(m[1]), r1: +m[2], c2: colNo(m[3]), r2: +m[4] || production.length }; })();
          const part = production.slice(r1 - 1, r2).map((r) => r.slice(c1, c2 + 1));
          return { values: majorDimension === "COLUMNS" ? [part.map((r) => r[0] ?? "")] : part };
        }) } };
      },
    },
    async get({ ranges: [range], fields }) {
      check();
      if (fields.includes("dataValidation")) return { data: { sheets: [{ properties: { sheetId: 7 }, data: [{ rowData: [{ values: LETTERS.map((l) => (LISTS[l] ? { dataValidation: { condition: { type: "ONE_OF_LIST", values: LISTS[l].map((userEnteredValue) => ({ userEnteredValue })) } } } : {})) }] }] }] } };
      const [line = []] = block(range, (r, c) => {
        const v = value(r, c), x = cell(r, c);
        return v === "" && !x?.f ? {} : { formattedValue: String(v), effectiveValue: typeof v === "number" ? { numberValue: v } : { stringValue: v }, userEnteredValue: x.f ? { formulaValue: x.f } : typeof v === "number" ? { numberValue: v } : { stringValue: v }, userEnteredFormat: { numberFormat: x.fmt } };
      });
      return { data: { sheets: [{ data: [{ rowData: [{ values: line }] }] }] } };
    },
    async batchUpdate({ requestBody: { requests } }) {
      check(); state.writes++;
      if (state.fail) { const f = state.fail; state.fail = null; throw f; }
      const saved = structuredClone(grid);
      try { requests.forEach(change); } catch (e) { grid.splice(0, grid.length, ...saved); throw e; }
      state.afterWrite?.(grid, state.writes);
      return { data: {} };
    },
  } };
  return { api, state, value: (a) => { const m = /^([A-Z]+)(\d+)$/.exec(a); return value(+m[2], colNo(m[1])); }, formula: (a) => { const m = /^([A-Z]+)(\d+)$/.exec(a); return cell(+m[2], colNo(m[1]))?.f || ""; } };
}

export function fakeStore() {
  const s = { logs: [], tokens: new Map(), files: [], sessions: { ["a".repeat(64)]: { username: "asha" } } };
  return Object.assign(s, {
    log: async (e) => { s.logs.push(e); }, token: async (id) => s.tokens.get(id) || null, rememberToken: async (id, d) => { s.tokens.set(id, d); },
    saveFile: async (f) => { s.files.push(f); return { id: f.name, link: `https://x.test/${f.name}` }; }, removeFile: async (f) => { s.files = s.files.filter((x) => x.name !== f.id); },
    user: async (t) => s.sessions[t] || null, openFile: async () => null,
  });
}

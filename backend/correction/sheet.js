// Reads and writes the task sheet through the Google Sheets API.
// Every write is one batchUpdate, so Google applies all of it or nothing.
import { google } from "googleapis";
import { googleAuth } from "../sheetSync.js";
import { COL, config, DROPDOWNS, EXPECTED, EXTRA, FIRST_ROW, HEADER_ROW, LAST_COL, LETTERS } from "./config.js";
import { clean, isDay, key, norm, UserError } from "./util.js";

const ASK = "Tell the person who manages this app.";
const a1 = (tab, range) => `'${tab.replace(/'/g, "''")}'!${range}`;
export const letterOf = (i) => (i > 25 ? letterOf(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

export function googleApi() {
  let api = null;
  return () => (api ||= google.sheets({ version: "v4", auth: googleAuth(["https://www.googleapis.com/auth/spreadsheets"]) }));
}
export async function ask(work, what) {
  try { return (await work()).data; } catch (e) {
    const code = Number(e.code || e.status || e.response?.status);
    if (code === 403 || code === 404) throw new UserError(`${what} is not shared with the dashboard's Google account, or a protected column blocks it. ${ASK}`, null, e.message);
    if (code === 429) throw new UserError("Google is busy right now. Wait a minute and try again.", null, e.message);
    throw e;
  }
}

export function createSheet(getApi) {
  const id = config.spreadsheetId, tab = config.tab;
  let gid = null, snap = null;
  const values = (o) => ask(() => getApi().spreadsheets.values.get({ spreadsheetId: id, ...o }), "The task sheet");

  // Heading and all rows, columns A to AZ. Dates come as day numbers.
  async function readAll(fresh) {
    if (!fresh && snap && Date.now() - snap.at < config.snapshotMs) return snap.data;
    const mine = { at: Date.now() };
    mine.data = values({ range: a1(tab, `A${HEADER_ROW}:AZ`), valueRenderOption: "UNFORMATTED_VALUE", dateTimeRenderOption: "SERIAL_NUMBER" }).then((r) => {
      const [head = [], ...rows] = r.values || [];
      const labels = Object.fromEntries(LETTERS.map((l, i) => [l, clean(head[i]).replace(/^Asigned By$/i, "Assigned By") || `Column ${l}`]));
      const extra = { W: -1, X: -1 };
      head.forEach((h, i) => { if (i >= LAST_COL) for (const l in EXTRA) if (extra[l] < 0 && key(h) === key(EXTRA[l])) extra[l] = i; });
      return { labels, extra, rows };
    });
    snap = mine;
    mine.data.catch(() => { if (snap === mine) snap = null; });
    return mine.data;
  }
  function checkHeaders({ labels }) {
    const wrong = LETTERS.filter((l, i) => norm(labels[l]).replace("asigned", "assigned") !== EXPECTED[i]);
    if (wrong.length) throw new UserError(`The headings in the task sheet have changed, so saving is stopped to protect your data. ${ASK}`, null, `Row 2: ${wrong.join(", ")}`);
  }

  // One row with everything we need: value, text on the screen and formula of each cell.
  async function readRow(row, width) {
    const r = await ask(() => getApi().spreadsheets.get({ spreadsheetId: id, ranges: [a1(tab, `A${row}:${letterOf(width - 1)}${row}`)],
      fields: "sheets(data(rowData(values(formattedValue,effectiveValue,userEnteredValue,userEnteredFormat(numberFormat)))))" }), "The task sheet");
    const cells = r.sheets?.[0]?.data?.[0]?.rowData?.[0]?.values || [], out = { values: [], shown: [], formulas: [], entered: [], formats: [] };
    for (let i = 0; i < width; i++) {
      const c = cells[i] || {}, v = c.effectiveValue || {};
      out.values.push(v.numberValue ?? v.stringValue ?? v.boolValue ?? (v.errorValue ? c.formattedValue : ""));
      out.shown.push(c.formattedValue || ""); out.formulas.push(c.userEnteredValue?.formulaValue || "");
      out.entered.push(c.userEnteredValue || null); out.formats.push(c.userEnteredFormat?.numberFormat || null);
    }
    return out;
  }

  // The dropdown lists are the rules in row 3.
  async function readOptions() {
    const r = await ask(() => getApi().spreadsheets.get({ spreadsheetId: id, ranges: [a1(tab, `A${FIRST_ROW}:Q${FIRST_ROW}`)], fields: "sheets(properties(sheetId),data(rowData(values(dataValidation(condition)))))" }), "The task sheet");
    gid = r.sheets?.[0]?.properties?.sheetId ?? gid;
    const cells = r.sheets?.[0]?.data?.[0]?.rowData?.[0]?.values || [], raw = {}, ranges = [];
    const fail = (l, why) => new UserError(`The options for column ${l} cannot be read from the sheet, so saving is stopped. ${ASK}`, null, why);
    for (const l of DROPDOWNS) {
      const rule = cells[COL[l]]?.dataValidation?.condition, list = (rule?.values || []).map((x) => String(x.userEnteredValue ?? ""));
      if (rule?.type === "ONE_OF_LIST") raw[l] = list;
      else if (rule?.type === "ONE_OF_RANGE" && list[0]) {
        const range = list[0].replace(/^=/, "");
        if (/pass/i.test(range.split("!")[0])) throw fail(l, "The rule points to a private tab");
        ranges.push([l, range.includes("!") ? range : a1(tab, range)]);
      } else throw fail(l, `No list rule in ${l}${FIRST_ROW}`);
    }
    if (ranges.length) {
      const got = await ask(() => getApi().spreadsheets.values.batchGet({ spreadsheetId: id, ranges: ranges.map((x) => x[1]) }), "The task sheet");
      ranges.forEach(([l], i) => { raw[l] = (got.valueRanges[i].values || []).flat().map(String); });
    }
    const options = {};
    for (const l of DROPDOWNS) {
      const seen = new Set(config.hiddenOptions[l] || []);
      options[l] = raw[l].filter((v) => { const k = norm(v); if (!k || seen.has(k)) return false; seen.add(k); return true; });
      if (!options[l].length) throw fail(l, "The list is empty");
    }
    return options;
  }

  async function formulaRow() { // nearest row from the bottom that has the plan date formula
    const rows = (await values({ range: a1(tab, `N${FIRST_ROW}:N`), valueRenderOption: "FORMULA" })).values || [];
    const i = rows.findLastIndex((r) => String(r[0] ?? "").startsWith("="));
    return i < 0 ? 0 : FIRST_ROW + i;
  }

  const range = (row, col, cols = 1) => ({ sheetId: gid, startRowIndex: row - 1, endRowIndex: row, startColumnIndex: col, endColumnIndex: col + cols });
  const write = {
    cell(row, col, value, type) { // text is stored as text, so "=1+1" can never run
      const entered = value === "" ? {} : typeof value === "number" ? { numberValue: value } : { stringValue: value };
      const date = type && { userEnteredFormat: { numberFormat: { type: type === "datetime" ? "DATE_TIME" : "DATE", pattern: type === "datetime" ? "dd/MM/yyyy HH:mm:ss" : "dd/MM/yyyy" } } };
      return { updateCells: { range: range(row, col), rows: [{ values: [{ userEnteredValue: entered, ...date }] }], fields: `userEnteredValue${date ? ",userEnteredFormat.numberFormat" : ""}` } };
    },
    restore: (row, col, entered, format) => ({ updateCells: { range: range(row, col), rows: [{ values: [{ ...(entered ? { userEnteredValue: entered } : {}), ...(format ? { userEnteredFormat: { numberFormat: format } } : {}) }] }], fields: "userEnteredValue,userEnteredFormat.numberFormat" } }),
    copy: (from, to, pasteType, col = 0, cols = LAST_COL) => ({ copyPaste: { source: range(from, col, cols), destination: range(to, col, cols), pasteType } }),
    insertAfter: (row) => ({ insertDimension: { range: { sheetId: gid, dimension: "ROWS", startIndex: row, endIndex: row + 1 }, inheritFromBefore: true } }),
    removeRow: (row) => ({ deleteDimension: { range: { sheetId: gid, dimension: "ROWS", startIndex: row - 1, endIndex: row } } }),
  };
  async function apply(requests) {
    snap = null;
    try { await ask(() => getApi().spreadsheets.batchUpdate({ spreadsheetId: id, requestBody: { requests } }, { retry: false }), "The task sheet"); } finally { snap = null; }
  }
  async function ready() { // a write needs the number of the tab
    if (gid === null) await readOptions().catch((e) => { if (gid === null) throw e; });
  }
  return { readAll, readRow, readOptions, checkHeaders, formulaRow, write, apply, ready };
}
export const sameCell = (found, want) => (typeof want === "number" ? isDay(found) && Math.abs(found - want) < 0.00002 : String(found ?? "") === want);
export { a1 };

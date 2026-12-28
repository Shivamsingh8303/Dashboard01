// The functions the page calls. Same names, inputs and answers as in the old Apps Script app.
import { COL, config, DATES, DROPDOWNS, EXPECTED, EXTRA, FIRST_ROW, FORM, LAST_COL, LETTERS, REQUIRED } from "./config.js";
import { checkForm, checkValues, clean, dayText, freeRow, isDay, isDeleted, isFree, nextId, norm, nowSerial, suggestions, UserError } from "./util.js";
import { createSheet, sameCell } from "./sheet.js";
import { createMasterReport } from "./masterReport.js";
import { reportXlsx } from "./xlsx.js";

const MOVED = "The sheet has changed since the list was loaded. Refresh the list and try again.";
const REFUSED = "Try again. If it happens again, tell the person who manages this app.";

export function createService({ getApi, store, now = Date.now }) {
  const sheet = createSheet(getApi), masterReport = createMasterReport(getApi);
  const canDelete = (user) => !config.admins.length || config.admins.includes(norm(user.username));
  const log = (user, action, id, row, detail) => store.log({ time: new Date(now()), user: user.username, action, id, row, detail: String(detail || "").slice(0, 3000) })
    .catch((e) => console.error(`[correction] log failed (${action} ${id}):`, e.message)); // never stops the real work

  let queue = Promise.resolve(); // one change at a time
  const locked = (work) => { const run = queue.then(work); queue = run.catch(() => {}); return run; };

  const shownText = (value, shown, l) => (DATES.includes(l) && isDay(value) ? dayText(value, l === "B") : String(shown ?? "").trim());
  const width = (extra) => Math.max(LAST_COL, extra.W + 1, extra.X + 1);
  const colOf = (l, extra) => {
    const c = l in COL ? COL[l] : extra[l];
    if (!(c >= 0)) throw new UserError("This field is not in the sheet. Refresh the page and try again.");
    return c;
  };

  async function findRequest(rowNumber, expectedId, before, deletedToo) {
    const row = Number(rowNumber);
    if (!before || typeof before !== "object" || !Number.isInteger(row) || row < FIRST_ROW) throw new UserError(MOVED);
    const all = await sheet.readAll(true);
    sheet.checkHeaders(all);
    await sheet.ready();
    const cells = await sheet.readRow(row, width(all.extra));
    // IDs can repeat or be missing, so the description must match too
    if (isFree(cells.values) || clean(cells.values[0]) !== clean(expectedId) || clean(cells.values[COL.H]) !== clean(before.H) || (!deletedToo && isDeleted(cells.values, all.extra))) throw new UserError(MOVED);
    return { row, id: clean(cells.values[0]) || "No ID", extra: all.extra, cells };
  }

  // Puts back only the cells that still hold exactly what we wrote.
  async function undo(row, before, written) {
    try {
      const at = await sheet.readRow(row, before.values.length);
      const back = written.filter((w) => !(at.formulas[w.col] || !sameCell(at.values[w.col], w.value)) || w.formula).map((w) => sheet.write.restore(row, w.col, before.entered[w.col], before.formats[w.col]));
      if (back.length) await sheet.apply(back);
    } catch (e) { console.error(`[correction] UNDO FAILED, check row ${row} by hand:`, e.message); }
  }

  async function writeNew(v, link) {
    let target, before = null, added = 0, requests = [];
    for (let n = 0; !target; n++) {
      const all = await sheet.readAll(true);
      sheet.checkHeaders(all);
      const free = freeRow(all.rows);
      if (free) {
        const cells = await sheet.readRow(free.row, LAST_COL);
        if (isFree(cells.values) && clean(cells.values[0]) === free.id) { target = free; before = cells; } // else somebody is typing there
        else if (n >= 3) throw new UserError("The sheet is being edited by other people right now. Wait a moment and try again.");
      } else {
        const source = await sheet.formulaRow(), last = FIRST_ROW + all.rows.length - 1;
        if (!source) throw new UserError("The plan date formula was not found in the sheet, so a new row cannot be added. Tell the person who manages this app.");
        target = { row: last + 1, id: nextId(all.rows) }; added = target.row;
        const w = sheet.write;
        requests = [w.insertAfter(last), w.copy(source, added, "PASTE_FORMAT"), w.copy(source, added, "PASTE_DATA_VALIDATION"), w.copy(source, added, "PASTE_FORMULA", COL.N, 1), w.cell(added, COL.A, target.id)];
      }
    }
    const written = [], put = (l, value, type) => {
      if (value === "" || value == null) return [];
      written.push({ l, col: COL[l], value });
      return [sheet.write.cell(target.row, COL[l], value, type)];
    };
    const { row, id } = target;
    try {
      requests.push(...put("B", nowSerial(now()), "datetime"));
      for (const l of ["C", "D", "E", "F", "G", "H"]) requests.push(...put(l, v[l]));
      requests.push(...put("I", link), ...put("J", v.J), ...put("K", v.K, "date"), ...put("L", v.L), ...put("N", v.N, "date")); // empty N: the formula stays
      // Ready-made rows have formulas in M (= Assign To) and P. They stay when they already show the chosen value.
      for (const l of ["M", "P"]) if (!before?.formulas[COL[l]]) requests.push(...put(l, v[l]));
      await sheet.apply(requests);
      let back = await sheet.readRow(row, LAST_COL);
      const more = ["M", "P"].filter((l) => back.values[COL[l]] !== v[l] && !written.some((w) => w.l === l)).flatMap((l) => put(l, v[l]));
      if (more.length) { await sheet.apply(more); back = await sheet.readRow(row, LAST_COL); }
      const wrong = written.filter((w) => back.formulas[w.col] || !sameCell(back.values[w.col], w.value)).map((w) => w.l);
      if (clean(back.values[0]) !== id) wrong.push("A");
      for (const l of ["M", "P"]) if (back.values[COL[l]] !== v[l]) wrong.push(l);
      if (!v.N && before && back.formulas[COL.N] !== before.formulas[COL.N]) wrong.push("N");
      if (wrong.length) throw new Error(`Read-back does not match in row ${row}: ${wrong.join(", ")}`);
      return { id, row, plan: shownText(back.values[COL.N], back.shown[COL.N], "N") };
    } catch (e) {
      console.error(`[correction] save failed in row ${row}:`, e.detail || e.message);
      if (before) await undo(row, before, written);
      else try { // a row we added ourselves: take it out again, only if it is really ours
        const at = await sheet.readRow(added, LAST_COL);
        if (clean(at.values[0]) === id && sameCell(at.values[COL.B], written[0]?.value)) await sheet.apply([sheet.write.removeRow(added)]);
      } catch (x) { console.error(`[correction] UNDO FAILED, check row ${added} by hand:`, x.message); }
      throw e instanceof UserError ? e : new UserError(`The sheet did not accept this request, so nothing was saved. ${REFUSED}`);
    }
  }

  const service = {
    async getFormSetup(user) {
      const all = await sheet.readAll(), live = all.rows.filter((v) => !isDeleted(v, all.extra));
      const setup = { labels: { ...all.labels }, options: {}, problem: "", defaultStatus: config.defaultStatus, required: REQUIRED, maxLength: config.maxLength, maxFileMb: config.maxFileMb,
        fileTypes: Object.keys(config.fileTypes), canDelete: all.extra.X >= 0 && canDelete(user),
        suggestions: { C: suggestions(live, COL.C), D: suggestions(live, COL.D, true), G: suggestions(live, COL.G) } };
      if (all.extra.W >= 0) setup.labels.W = "Today's Work";
      try {
        sheet.checkHeaders(all);
        const options = await sheet.readOptions();
        for (const l of DROPDOWNS) setup.options[l] = options[l].map(clean);
      } catch (e) {
        if (!(e instanceof UserError)) throw e;
        console.error("[correction] form:", e.detail || e.message);
        setup.problem = e.message;
      }
      return setup;
    },

    async getRequestList() {
      const { rows, extra, labels } = await sheet.readAll(), today = Math.floor(nowSerial(now())), out = [];
      rows.forEach((v, i) => {
        if (isFree(v) || isDeleted(v, extra)) return;
        const t = (l) => clean(v[COL[l]]), plan = v[COL.N];
        const overdue = ["pending", "running"].includes(norm(v[COL.P])) && isDay(plan) && Math.floor(plan) < today;
        out.push([FIRST_ROW + i, t("A"), dayText(v[COL.B], true), t("C"), t("D"), t("E"), t("F"), t("G"), t("H"), t("J"), t("M"), dayText(plan), t("P"), overdue ? 1 : 0,
          dayText(v[COL.K]), dayText(v[COL.O]), t("L"), extra.W >= 0 ? clean(v[extra.W]) : ""]);
      });
      return { labels, rows: out, pageSize: config.pageSize };
    },

    async getRequestDetails(user, rowNumber, expectedId) {
      const row = Number(rowNumber);
      if (!Number.isInteger(row) || row < FIRST_ROW) throw new UserError("This request was not found. Refresh the list and try again.");
      const { extra, labels } = await sheet.readAll(), c = await sheet.readRow(row, width(extra));
      if (isFree(c.values) || isDeleted(c.values, extra) || clean(c.values[0]) !== clean(expectedId)) throw new UserError("The sheet has changed since the list was loaded. Refresh the list and open the request again.");
      const fields = LETTERS.map((l, i) => ({ key: l, label: labels[l], text: shownText(c.values[i], c.shown[i], l) }));
      if (extra.W >= 0) fields.push({ key: "W", label: "Today's Work", text: String(c.shown[extra.W]).trim() });
      return { row, id: clean(c.values[0]), fields };
    },

    async saveRequest(user, form) {
      sheet.checkHeaders(await sheet.readAll());
      const request = checkForm(form, await sheet.readOptions());
      const again = async () => { const old = await store.token(request.token); return old && { id: old.id, row: old.row, plan: old.plan, warning: "", repeat: true, changed: old.print !== request.print }; };
      const early = await again();
      if (early) return early;
      return locked(async () => {
        const repeat = await again(); // the same form sent twice
        if (repeat) return repeat;
        let file = null, done;
        if (request.file) try { file = await store.saveFile(request.file, user.username); } catch (e) {
          throw new UserError("The file could not be uploaded, so nothing was saved. Try again, or save without the file.", null, e.message);
        }
        try { done = await writeNew(request.values, file?.link || ""); } catch (e) { if (file) await store.removeFile(file).catch(() => {}); throw e; }
        await store.rememberToken(request.token, { ...done, print: request.print }).catch((e) => console.error("[correction] token:", e.message));
        await log(user, "CREATE", done.id, done.row, request.values.H);
        return { ...done, warning: "" };
      });
    },

    async updateRequest(user, rowNumber, expectedId, before, changes) {
      const letters = [...FORM, "W"].filter((l) => changes && typeof changes === "object" && Object.hasOwn(changes, l));
      if (!letters.length) throw new UserError("Nothing was changed.");
      const { values, problems } = checkValues(changes, await sheet.readOptions(), letters);
      if (Object.keys(problems).length) throw new UserError("Some fields need your attention. Correct them and save again.", problems);
      return locked(async () => {
        const f = await findRequest(rowNumber, expectedId, before), c = f.cells, written = [], requests = [];
        for (const l of letters) {
          const col = colOf(l, f.extra);
          if (clean(shownText(c.values[col], c.shown[col], l)) !== clean(before[l])) throw new UserError("Another person has changed this request. Refresh the list, open it again and repeat your change.");
          if (l === "N" && values[l] === "") { // an emptied plan date is calculated by the sheet again
            const source = await sheet.formulaRow();
            written.push({ l, col, value: "", formula: Boolean(source) });
            requests.push(source ? sheet.write.copy(source, f.row, "PASTE_FORMULA", col, 1) : sheet.write.cell(f.row, col, ""));
          } else {
            written.push({ l, col, value: values[l] });
            requests.push(sheet.write.cell(f.row, col, values[l], values[l] !== "" && (l === "K" || l === "N") ? "date" : undefined));
          }
        }
        try {
          await sheet.apply(requests);
          let back = await sheet.readRow(f.row, c.values.length);
          // Doer can be the formula "= Assign To". When only Assign To was changed, keep the doer the user saw.
          if (letters.includes("J") && !letters.includes("M") && c.formulas[COL.M] && back.values[COL.M] !== c.values[COL.M]) {
            written.push({ l: "M", col: COL.M, value: c.values[COL.M] });
            await sheet.apply([sheet.write.cell(f.row, COL.M, c.values[COL.M])]);
            back = await sheet.readRow(f.row, c.values.length);
          }
          const wrong = written.filter((w) => (w.formula ? !back.formulas[w.col] : back.formulas[w.col] || !sameCell(back.values[w.col], w.value)));
          if (wrong.length) throw new Error(`Read-back does not match: ${wrong.map((w) => w.l).join(", ")}`);
        } catch (e) {
          console.error(`[correction] change failed in row ${f.row}:`, e.detail || e.message);
          await undo(f.row, c, written);
          throw e instanceof UserError ? e : new UserError(`The sheet did not accept this change, so the old values were kept. ${REFUSED}`);
        }
        await log(user, letters.join() === "P" ? "STATUS" : "UPDATE", f.id, f.row, letters.map((l) => `${l === "W" ? EXTRA.W : EXPECTED[COL[l]]}: "${clean(before[l]).slice(0, 200)}" -> "${clean(changes[l]).slice(0, 200)}"`).join("; "));
        return { id: f.id, row: f.row };
      });
    },

    // Hides a request (Deleted = Yes) or brings it back. Nothing is erased.
    async setRequestDeleted(user, rowNumber, expectedId, before, remove) {
      if (!canDelete(user)) throw new UserError("Only administrators can delete requests.");
      return locked(async () => {
        const f = await findRequest(rowNumber, expectedId, before, !remove);
        if (f.extra.X < 0) throw new UserError('Delete is not ready yet. The sheet needs a column with the heading "Deleted" in row 2, after column Q.');
        await sheet.apply([sheet.write.cell(f.row, f.extra.X, remove ? "Yes" : "")]);
        const back = await sheet.readRow(f.row, f.cells.values.length);
        if (isDeleted(back.values, f.extra) !== Boolean(remove)) throw new Error(`Deleted mark was not stored in row ${f.row}`);
        await log(user, remove ? "DELETE" : "RESTORE", f.id, f.row, before.H);
        return { id: f.id, row: f.row };
      });
    },

    getMasterPartyReport: (user, q) => masterReport(q && typeof q === "object" ? q : {}),
    async exportReport(user, report) { return reportXlsx(report); }, // the page makes the PDF itself
  };
  return service;
}

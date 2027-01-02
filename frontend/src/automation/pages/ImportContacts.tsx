import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FileSpreadsheet } from "lucide-react";
import type { ImportResult } from "../shared/api.ts";
import { keyFrom, OWN_FIELDS, type FieldDef } from "../shared/contacts.ts";
import { api } from "../api.ts";
import { readTable, saveExcel } from "../sheetFile.ts";
import { Button, ErrorNote, Field, Loading, plural, useAction, useLoad } from "../ui.tsx";
import { loadSetup } from "./Contacts.tsx";

const PART = 500;
type Table = { name: string; headings: string[]; rows: string[][] };

/** Reads the file here in the browser and sends its rows in parts. */
export function ImportPage() {
  const { data: setup, error: noSetup, reload } = useLoad(loadSetup);
  const { error, busy, run } = useAction();
  const [table, setTable] = useState<Table | null>(null);
  /** For each column of the file: a field's key, "phone", "new" for a field to add, or "" to leave it out. */
  const [uses, setUses] = useState<string[]>([]);
  const [tag, setTag] = useState("");
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<ImportResult | null>(null);

  if (!setup) return noSetup ? <div className="page"><ErrorNote retry={reload}>{noSetup}</ErrorNote></div> : <Loading />;
  const fields = [...OWN_FIELDS, ...setup.fields];

  const open = (file: File) => run(async () => {
    const [headings, ...rows] = await readTable(file);
    if (!headings || !rows.length) throw new Error("This file has no rows below its headings.");
    setTable({ name: file.name, headings, rows });
    setUses(guess(headings, rows, fields));
    setResult(null);
  });

  const start = () => run(async () => {
    const { headings, rows } = table!;
    const keys = [...uses];
    // Asked for by the person: a column that becomes a field of its own.
    for (const [i, use] of uses.entries()) if (use === "new") keys[i] = (await api<FieldDef>("POST", "/contacts/fields", { label: headings[i], kind: "text" })).key;
    setUses(keys);
    const phoneAt = keys.indexOf("phone");
    const total: ImportResult = { added: 0, updated: 0, same: 0, skipped: [] };
    for (let from = 0; from < rows.length; from += PART) {
      const part = rows.slice(from, from + PART).map((cells, i) => ({
        row: from + i + 2, phone: cells[phoneAt] ?? "",
        values: Object.fromEntries(keys.flatMap((key, c) => (key && key !== "phone" && cells[c] ? [[key, cells[c]!.slice(0, 500)]] : []))),
      }));
      const r = await api<ImportResult>("POST", "/contacts/import", { rows: part, tag, first: from === 0 });
      total.added += r.added; total.updated += r.updated; total.same += r.same;
      total.skipped.push(...r.skipped);
      setDone(from + part.length);
    }
    setResult(total);
  }).then(() => { setDone(0); void reload(); });

  return (
    <div className="page narrow">
      <header className="page-head"><h1>Import contacts</h1><Link to="/contacts">Back to contacts</Link></header>
      {error && <ErrorNote>{error}</ErrorNote>}
      {result ? <Result result={result} name={table!.name} onAgain={() => { setTable(null); setResult(null); }} /> : !table ? <Drop busy={busy} onFile={open} /> : (
        <section className="card">
          <p><strong>{table.name}</strong> has {plural(table.rows.length, "row")}. Say what each column is.</p>
          <div className="scroll">
            <table className="map-table">
              <thead><tr><th>In the file</th><th>Example</th><th>Goes into</th></tr></thead>
              <tbody>
                {table.headings.map((h, i) => (
                  <tr key={i}>
                    <td><strong>{h || `Column ${i + 1}`}</strong></td>
                    <td className="muted">{table.rows.slice(0, 40).map((r) => r[i]).filter(Boolean).slice(0, 2).join(", ")}</td>
                    <td>
                      <select aria-label={`Column ${h || i + 1}`} value={uses[i]} onChange={(e) => setUses(uses.map((u, x) => (x === i ? e.target.value : u !== "new" && u === e.target.value ? "" : u)))}>
                        <option value="">Leave out</option>
                        <option value="phone">WhatsApp number</option>
                        {fields.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                        {h && !fields.some((f) => f.key === keyFrom(h)) && <option value="new">New field "{h}"</option>}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Field label="Tag them all (optional)" hint="A tag such as Diwali 2026 lets you find this list again.">{(id) => <input id={id} value={tag} maxLength={40} onChange={(e) => setTag(e.target.value)} />}</Field>
          <p className="hint">Known numbers are updated and never doubled. An empty cell changes nothing, and nobody who asked for no offers gets them again.</p>
          {!uses.includes("phone") && <p className="warn">Choose the column that has the WhatsApp numbers.</p>}
          <div className="row">
            <Button look="main" busy={busy} disabled={!uses.includes("phone")} onClick={start}>{busy ? `${done.toLocaleString("en-IN")} of ${table.rows.length.toLocaleString("en-IN")}` : `Import ${plural(table.rows.length, "row")}`}</Button>
            <Button disabled={busy} onClick={() => setTable(null)}>Choose another file</Button>
          </div>
        </section>
      )}
    </div>
  );
}

function Drop({ busy, onFile }: { busy: boolean; onFile: (file: File) => void }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={`drop ${over ? "drop-over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const file = e.dataTransfer.files[0]; if (file) onFile(file); }}>
      <FileSpreadsheet size={40} aria-hidden />
      <h2>Drop an Excel or CSV file here</h2>
      <p className="muted">The first row must have the headings. One column must have the WhatsApp numbers.</p>
      <Button look="main" busy={busy} onClick={() => input.current?.click()}>Choose a file</Button>
      <input ref={input} type="file" className="sr" aria-label="Excel or CSV file" accept=".xlsx,.csv,.txt,.xls" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) onFile(file); }} />
    </div>
  );
}

function Result({ result, name, onAgain }: { result: ImportResult; name: string; onAgain: () => void }) {
  const { added, updated, same, skipped } = result;
  return (
    <section className="card">
      <h2>{added + updated + same === 0 ? "No row could be used" : `${plural(added, "contact")} added`}</h2>
      <dl className="totals">
        <div><dt>Added</dt><dd>{added.toLocaleString("en-IN")}</dd></div><div><dt>Updated</dt><dd>{updated.toLocaleString("en-IN")}</dd></div>
        <div><dt>Already the same</dt><dd>{same.toLocaleString("en-IN")}</dd></div><div><dt>Left out</dt><dd>{skipped.length.toLocaleString("en-IN")}</dd></div>
      </dl>
      {skipped.length > 0 && (
        <>
          <div className="scroll limit"><table><thead><tr><th>Row</th><th>Why it was left out</th></tr></thead><tbody>{skipped.slice(0, 100).map((s) => <tr key={s.row}><td>{s.row}</td><td>{s.reason}</td></tr>)}</tbody></table></div>
          {skipped.length > 100 && <p className="muted">These are the first 100. The Excel file has all of them.</p>}
        </>
      )}
      <div className="row">
        <Link className="btn btn-main" to="/contacts">See contacts</Link>
        {skipped.length > 0 && <Button onClick={() => void saveExcel(`Left out of ${name}`, ["Row", "Why it was left out"], skipped.map((s) => [s.row, s.reason]))}>Save the left-out rows</Button>}
        <Button onClick={onAgain}>Import another file</Button>
      </div>
    </section>
  );
}

const LIKE: [RegExp, string][] = [
  [/phone|mobile|whats ?app|number|contact no|mob\b/i, "phone"], [/^(party|customer|contact|full)? ?name$|party/i, "name"], [/city|town|station/i, "city"], [/agent|sales ?(man|person)/i, "salesAgent"], [/engagement/i, "engagement"],
];

/** The headings say what most columns are. Each field is used once. */
function guess(headings: string[], rows: string[][], fields: FieldDef[]): string[] {
  const used = new Set<string>();
  const take = (key: string | undefined) => { if (!key || used.has(key)) return ""; used.add(key); return key; };
  const uses = headings.map((h) => take(fields.find((f) => f.key === keyFrom(h) || f.label.toLowerCase() === h.trim().toLowerCase())?.key) || take(LIKE.find(([like]) => like.test(h))?.[1]));
  // No heading says "number": take the column that looks like one.
  if (!used.has("phone")) {
    const at = headings.findIndex((_, i) => !uses[i] && rows.slice(0, 20).filter((r) => /^\+?[\d\s-]{10,16}$/.test(r[i] ?? "")).length > 5);
    if (at >= 0) uses[at] = "phone";
  }
  return uses;
}

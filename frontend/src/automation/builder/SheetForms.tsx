import { useCallback, useState } from "react";
import { Plus, X } from "lucide-react";
import type { Settings } from "../shared/api.ts";
import { needsValue, type BoxData, type Condition } from "../shared/flow.ts";
import { columnWords } from "../shared/words.ts";
import { api } from "../api.ts";
import { Button, ErrorNote, Field, IconButton, messageOf, useLoad } from "../ui.tsx";
import type { Props } from "./BoxForm.tsx";
import { newId } from "./canvas.ts";
import { OpSelect, PairList } from "./lists.tsx";
import { TextWithWords } from "./TextWithWords.tsx";

const loadSettings = () => api<Settings>("GET", "/settings");

/** Which tab of which sheet, and a button that fetches its headings. `needs`: what the app must be allowed to do there. */
function SheetSource({ link, tab, set, needs, ifOff, onRead }: { link: string; tab: string; set: (change: { link?: string; tab?: string }) => void; needs: string; ifOff: string; onRead: (headers: string[]) => void }) {
  const { data: settings } = useLoad(useCallback(loadSettings, []));
  const [check, setCheck] = useState<{ busy?: boolean; error?: string; done?: string }>({});
  async function read() {
    setCheck({ busy: true });
    try {
      const { headers } = await api<{ headers: string[] }>("POST", "/settings/sheets/check", { link, tab });
      onRead(headers);
      setCheck({ done: headers.length ? "The headings are below." : "The tab's first row is empty. Write the headings there first." });
    } catch (e) { setCheck({ error: messageOf(e) }); }
  }
  return (
    <>
      <Field label="Google Sheet link" hint={settings && (settings.google.email ? <>Share the sheet with <strong>{settings.google.email}</strong> as {needs}.</> : `Google Sheets is not connected yet. ${ifOff}`)}>
        {(id) => <input id={id} value={link} onChange={(e) => set({ link: e.target.value })} />}
      </Field>
      <Field label="Tab">{(id) => <input id={id} value={tab} placeholder="Sheet1" onChange={(e) => set({ tab: e.target.value })} />}</Field>
      <Button busy={check.busy} disabled={!link || !tab} onClick={read}>Read the headings</Button>
      {check.error && <ErrorNote>{check.error}</ErrorNote>}
      {check.done && <p className="hint" role="status">{check.done}</p>}
    </>
  );
}

/** Adds a row. */
export function SheetForm({ data, set, words }: Props<"sheet">) {
  function fill(headers: string[]) {
    const known = new Set(data.columns.map((c) => c.header.trim().toLowerCase()));
    set({ columns: [...data.columns, ...headers.filter((h) => !known.has(h.trim().toLowerCase())).map((header) => ({ id: newId(), header, value: "" }))] });
  }
  return (
    <>
      <SheetSource link={data.link} tab={data.tab} set={set} needs="Editor" ifOff="Rows wait on the server until it is." onRead={fill} />
      <PairList legend="Columns" name="Heading" placeholder="Heading in the sheet" one="column" words={words} items={data.columns.map(({ header, ...c }) => ({ ...c, name: header }))} onChange={(items) => set({ columns: items.map(({ name, ...c }) => ({ ...c, header: name })) })} />
    </>
  );
}

/** Reads rows. */
export function ReadForm({ data, set, words }: Props<"read">) {
  const mine = columnWords(data.columns).filter(Boolean).map((w) => `{{${w}}}`);
  const change = (id: string, part: Partial<Condition>) => set({ where: data.where.map((w) => (w.id === id ? { ...w, ...part } : w)) });
  function fill(headers: string[]) {
    const phone = columnWords(headers)[headers.findIndex((h) => /phone|mobile|whatsapp/i.test(h))];
    set({ columns: headers, party: data.party || (phone ? `{{${phone}}}` : "") });
  }
  return (
    <>
      <SheetSource link={data.link} tab={data.tab} set={set} needs="Viewer or Editor" ifOff="This box cannot work until it is." onRead={fill} />
      {mine.length > 0 && <p className="hint">The boxes after this one can use {mine.join(", ")}.</p>}
      <Field label="Take" hint={data.take === "each" ? "The boxes after this one run once for each row." : "The run goes on with that row. Use it to look something up."}>
        {(id) => (
          <select id={id} value={data.take} onChange={(e) => set({ take: e.target.value as BoxData["read"]["take"] })}>
            <option value="each">every row that fits</option>
            <option value="first">the first row that fits</option>
          </select>
        )}
      </Field>
      <fieldset>
        <legend>{data.take === "each" ? "Only rows where (optional)" : "The row where"}</legend>
        {data.where.map((w, i) => (
          <div key={w.id} className="item item-column item-where">
            <select aria-label={`Column ${i + 1}`} value={w.column} onChange={(e) => change(w.id, { column: e.target.value })}>
              <option value="" disabled>Column</option>
              {[...new Set([...(w.column ? [w.column] : []), ...data.columns])].map((c) => <option key={c}>{c}</option>)}
            </select>
            <OpSelect label={`Condition ${i + 1}`} value={w.op} onChange={(op) => change(w.id, { op })} />
            <IconButton label={`Remove condition ${i + 1}`} onClick={() => set({ where: data.where.filter((x) => x.id !== w.id) })}><X size={16} /></IconButton>
            {needsValue(w.op) && <TextWithWords label={`Compared with ${i + 1}`} hideLabel placeholder="Compared with" value={w.a} onChange={(a) => change(w.id, { a })} words={words} />}
            {w.op === "between" && <TextWithWords label={`And ${i + 1}`} hideLabel placeholder="and" value={w.b} onChange={(b) => change(w.id, { b })} words={words} />}
          </div>
        ))}
        <Button disabled={!data.columns.length} onClick={() => set({ where: [...data.where, { id: newId(), column: "", op: "equals", a: "", b: "" }] })}><Plus size={16} /> Add condition</Button>
        <p className="hint">{data.columns.length ? "A row must fit all of them. Dates count too, written as day/month/year: {{date}} is today." : "Read the headings first."}</p>
      </fieldset>
      {data.take === "each" && (
        <Field label="The party's number is in" hint="A number that is new here becomes a contact, with the name if there is a column called Name.">
          {(id) => (
            <select id={id} value={data.party} onChange={(e) => set({ party: e.target.value })}>
              <option value="">no column: the rows are not about a party</option>
              {[...new Set([...(data.party ? [data.party] : []), ...mine])].map((w) => <option key={w}>{w}</option>)}
            </select>
          )}
        </Field>
      )}
    </>
  );
}

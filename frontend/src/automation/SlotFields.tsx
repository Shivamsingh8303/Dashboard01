import { OWN_FIELDS, type FieldDef } from "./shared/contacts.ts";
import type { Slot, SlotValue } from "./shared/template.ts";

export const WHERE = { header: "heading", body: "message", button: "link button" };

/** Says for each blank of a template what goes into it: a contact's field, or the same text for all. */
export function SlotFields({ slots, fields, values, onChange }: { slots: Slot[]; fields: FieldDef[]; values: Record<string, SlotValue>; onChange: (values: Record<string, SlotValue>) => void }) {
  return (
    <div className="slots">
      {slots.map((s) => {
        const value = values[s.key] ?? { field: null, text: "" };
        const set = (change: Partial<SlotValue>) => onChange({ ...values, [s.key]: { ...value, ...change } });
        const what = `{{${s.name}}} in the ${WHERE[s.where]}`;
        return (
          <fieldset key={s.key}>
            <legend><mark>{`{{${s.name}}}`}</mark> in the {WHERE[s.where]}</legend>
            <select aria-label={`What goes into ${what}`} value={value.field ?? ""} onChange={(e) => set({ field: e.target.value || null })}>
              <option value="">The same text for everyone</option>
              <optgroup label="From the contact">{[...OWN_FIELDS, { key: "phone", label: "Number" }, ...fields].map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</optgroup>
            </select>
            <input aria-label={value.field ? `Text for ${what} when the field is empty` : `Text for ${what}`} placeholder={value.field ? "When the field is empty, write" : "Text"} value={value.text} onChange={(e) => set({ text: e.target.value })} />
          </fieldset>
        );
      })}
    </div>
  );
}

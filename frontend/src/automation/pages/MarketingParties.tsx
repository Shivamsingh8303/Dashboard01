import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { MessagesSquare, Pencil } from "lucide-react";
import { GROUPS, groupName, type GroupKey, type MarketingHome, type MarketingParties as Page, type MarketingParty, type PartyChange, type View } from "../shared/marketing.ts";
import { api } from "../api.ts";
import { Button, Confirm, Dialog, Empty, ErrorNote, Field, IconButton, Loading, Pager, phoneText, plural, SearchBox, useAction, useLoad, when } from "../ui.tsx";

type Who = { ids: string[] } | { view: View; group: GroupKey | ""; q: string };
type Status = NonNullable<PartyChange["engagement"]>;
const STATUSES: [Status, string][] = [["", "No status"], ["Hot", "Hot"], ["Warm", "Warm"], ["Cold", "Cold"]];
const EMPTY: Partial<Record<View, string>> = {
  answered: "Nobody has answered yet. Whoever answers a message shows up here.", Hot: "Nobody is Hot. A party becomes Hot when it answers.", reached: "Nobody has got a message yet.",
  allowed: "No party has given permission yet. Open All parties, pick those that agreed, and set their permission to Yes.", problem: "No problems.", Stop: "Nobody has said STOP.",
};

/** The parties of one view. Permission, group and status are set right here, for one or for many. */
export function MarketingParties({ view, version, data, change, onChanged }: { view: View; version: number; data: MarketingHome; change: boolean; onChanged: () => Promise<void> }) {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<GroupKey | "">("");
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  /** Not only the picked ones on this page, but all that fit. */
  const [every, setEvery] = useState(false);
  const [editing, setEditing] = useState<MarketingParty | null>(null);
  const { data: list, error, reload } = useLoad(useCallback(() => api<Page>("GET", `/marketing/parties?${new URLSearchParams({ view, group, q, page: String(page) })}`), [view, group, q, page, version]));
  const { error: failed, busy, run } = useAction();

  const clear = () => { setPicked(new Set()); setEvery(false); };
  const show = (what: () => void) => { what(); setPage(0); clear(); };
  const set = (who: Who, what: PartyChange) => run(async () => { await api("POST", "/marketing/parties/change", { who, change: what }); clear(); await onChanged(); });
  const ids = list?.items.map((p) => p.id) ?? [], total = list?.total ?? 0;
  const all = ids.length > 0 && ids.every((id) => picked.has(id));
  const pick = (these: string[], on: boolean) => { setEvery(false); setPicked((p) => new Set(on ? [...p, ...these] : [...p].filter((id) => !these.includes(id)))); };
  return (
    <section>
      <div className="row filters">
        <SearchBox label="Search name, number or city" onChange={(t) => show(() => setQ(t))} />
        <select aria-label="Group" value={group} onChange={(e) => show(() => setGroup(e.target.value as GroupKey | ""))}><option value="">All groups</option>{GROUPS.map((g) => <option key={g} value={g}>{groupName(g)} ({data.groups[g].parties.toLocaleString("en-IN")})</option>)}</select>
        {list && <p className="muted">{plural(total, "party", "parties")}</p>}
      </div>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {picked.size > 0 && <Bulk count={every ? total : picked.size} busy={busy} onSet={(what) => void set(every ? { view, group, q } : { ids: [...picked] }, what)}>{all && !every && total > ids.length && <Button look="quiet" onClick={() => setEvery(true)}>Pick all {total.toLocaleString("en-IN")}</Button>}</Bulk>}
      {!list ? !error && <Loading /> : !list.items.length ? <Empty title={q || group ? "No party matches" : EMPTY[view] ?? "No parties yet"} /> : (
        <div className="scroll">
          <table className="party-table">
            <thead><tr>
              {change && <th className="tick"><input type="checkbox" aria-label="All on this page" checked={all} onChange={(e) => pick(ids, e.target.checked)} /></th>}
              <th>Party</th><th>Permission</th><th>Group</th><th>Status</th><th>Messages</th><th>Last answer</th><th><span className="sr">Actions</span></th>
            </tr></thead>
            <tbody>
              {list.items.map((p) => {
                const name = p.name || phoneText(p.phone);
                return (
                  <tr key={p.id} className={picked.has(p.id) ? "picked" : ""}>
                    {change && <td className="tick"><input type="checkbox" aria-label={`Pick ${name}`} checked={picked.has(p.id)} onChange={(e) => pick([p.id], e.target.checked)} /></td>}
                    <td><strong>{name}</strong><p className="muted small nowrap">{phoneText(p.phone)}</p></td>
                    <td><span className={`badge ${p.ok ? "badge-on" : ""}`}>{p.ok ? "Yes" : "No"}</span></td>
                    <td className="nowrap">{p.group === "none" ? <span className="muted">None</span> : p.group}</td>
                    <td>{p.optedOut ? <span className="badge badge-Stop">Stop</span> : p.engagement && <span className={`badge badge-${p.engagement}`}>{p.engagement}</span>}</td>
                    <td><span className="nowrap">{p.sent} of {data.groups[p.group].order.length}</span>{p.lastAt && <p className="muted small nowrap">{when(p.lastAt)}</p>}{p.problem && <p className="bad small">{p.problem}</p>}</td>
                    <td className="party-answer">{p.answeredAt && <><p>{p.answer}</p><p className="muted small">{when(p.answeredAt)}</p></>}</td>
                    <td className="actions"><div className="row tight">
                      <Link className="icon-btn" to={`/chats/${p.id}`} title={`Chat with ${name}`} aria-label={`Chat with ${name}`}><MessagesSquare size={17} /></Link>
                      {change && <IconButton label={`Change ${name}`} onClick={() => setEditing(p)}><Pencil size={16} /></IconButton>}
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {list && <Pager page={page} more={list.more} onPage={(n) => { setPage(n); clear(); }} />}
      {(view === "Hot" || view === "answered") && total > 0 && <p className="hint">A Hot party gets no more messages of the series, because your team is talking to it. Set its status to Warm to let the series go on, also when the answer was only an automatic greeting.</p>}
      {editing && <EditParty party={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void onChanged(); }} />}
    </section>
  );
}

const AGREED = "Set Yes only for parties that have agreed to get WhatsApp messages from you. When many people report a number, WhatsApp blocks it.";

function Bulk({ count, busy, onSet, children }: { count: number; busy: boolean; onSet: (change: PartyChange) => void; children: React.ReactNode }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="bulk" role="group" aria-label="Picked parties">
      <strong>{count.toLocaleString("en-IN")} picked</strong>
      {children}
      <Button busy={busy} onClick={() => setAsking(true)}>Permission: Yes</Button>
      <Button busy={busy} onClick={() => onSet({ ok: false })}>Permission: No</Button>
      <select aria-label="Put into a group" value="" disabled={busy} onChange={(e) => onSet({ group: e.target.value as GroupKey })}><option value="" disabled>Group</option>{GROUPS.map((g) => <option key={g} value={g}>{groupName(g)}</option>)}</select>
      <select aria-label="Set the status" value="?" disabled={busy} onChange={(e) => onSet({ engagement: e.target.value as Status })}><option value="?" disabled>Status</option>{STATUSES.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select>
      {asking && <Confirm title={`Permission for ${plural(count, "party", "parties")}?`} action="They have agreed" onClose={() => setAsking(false)} onYes={() => onSet({ ok: true })}>{AGREED}</Confirm>}
    </div>
  );
}

function EditParty({ party, onClose, onSaved }: { party: MarketingParty; onClose: () => void; onSaved: () => void }) {
  const { error, busy, run } = useAction();
  const [p, setP] = useState({ ok: party.ok, group: party.group, greeting: party.greeting, engagement: (party.engagement ?? "") as Status });
  const save = () => run(async () => {
    const { engagement, ok, ...rest } = p;
    // A yes that was there before is not given again: it would wipe out the failures.
    await api("POST", "/marketing/parties/change", { who: { ids: [party.id] }, change: { ...rest, ...(ok === party.ok && !party.problem ? {} : { ok }), ...(party.optedOut ? {} : { engagement }) } });
    onSaved();
  });
  return (
    <Dialog title={party.name || phoneText(party.phone)} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {error && <ErrorNote>{error}</ErrorNote>}
        {party.problem && <ErrorNote>{party.problem}. Saving here gives the party a new start.</ErrorNote>}
        <label className="check"><input type="checkbox" checked={p.ok} onChange={(e) => setP({ ...p, ok: e.target.checked })} /> This party has agreed to get WhatsApp messages from us</label>
        <Field label="Greeting name" hint="The messages begin with it. Without one they say Sir/Madam.">{(id) => <input id={id} maxLength={60} value={p.greeting} onChange={(e) => setP({ ...p, greeting: e.target.value })} data-focus />}</Field>
        <Field label="Group">{(id) => <select id={id} value={p.group} onChange={(e) => setP({ ...p, group: e.target.value as GroupKey })}>{GROUPS.map((g) => <option key={g} value={g}>{groupName(g)}</option>)}</select>}</Field>
        {party.optedOut ? <p className="note"><span>This party said STOP and gets no messages. Only if it asks for them again: open <Link to={`/chats/${party.id}`}>its chat</Link> and allow offers under Contacts.</span></p> : (
          <Field label="Status" hint="Hot and Cold pause the series for this party.">{(id) => <select id={id} value={p.engagement} onChange={(e) => setP({ ...p, engagement: e.target.value as Status })}>{STATUSES.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select>}</Field>
        )}
        <Button look="main" type="submit" busy={busy}>Save party</Button>
      </form>
    </Dialog>
  );
}

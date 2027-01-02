import { useCallback, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { MESSAGE_KINDS, type ActivityRow, type Costs, type MessageKind } from "../shared/api.ts";
import { api } from "../api.ts";
import { useMay } from "../session.ts";
import { Button, Dialog, Empty, ErrorNote, Field, Loading, Pager, PeriodChoice, rupees, useAction, useLoad, when, type Period } from "../ui.tsx";

export function CostsPage() {
  const change = useMay()("costs", "change");
  const [days, setDays] = useState<Period>("30");
  const { data, error, reload } = useLoad(useCallback(() => api<Costs>("GET", `/costs?days=${days}`), [days]));
  const { error: failed, busy, run } = useAction();
  const [editing, setEditing] = useState(false);
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => { await api("PUT", "/costs/rates", Object.fromEntries(Object.keys(MESSAGE_KINDS).map((k) => [k, Number(form.get(k))]))); setEditing(false); await reload(); });
  }
  const nameOf = (kind: string) => MESSAGE_KINDS[kind as MessageKind] ?? kind;
  return (
    <div className="page">
      <header className="page-head"><h1>Billing</h1>{change && data && <Button onClick={() => setEditing(true)}>Change the rates</Button>}</header>
      <div className="row filters"><PeriodChoice value={days} onChange={setDays} /></div>
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      {!data ? !error && <Loading /> : (
        <>
          <p className="sum"><strong>{rupees(data.total)}</strong> <span className="muted">for WhatsApp messages in the last {days} days, before GST</span></p>
          <div className="halves">
            <section>
              <h2>By kind of message</h2>
              {data.kinds.length === 0 ? <p className="muted">No message has been charged or delivered in this time.</p> : (
                <div className="scroll"><table>
                  <thead><tr><th>Kind</th><th className="num">Charged</th><th className="num">Free</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
                  <tbody>{data.kinds.map((k) => <tr key={k.kind}><td>{nameOf(k.kind)}</td><td className="num">{k.charged.toLocaleString("en-IN")}</td><td className="num muted">{k.free.toLocaleString("en-IN")}</td><td className="num">₹{data.rates[k.kind as MessageKind] ?? 0}</td><td className="num strong">{rupees(k.amount)}</td></tr>)}</tbody>
                </table></div>
              )}
            </section>
            <section>
              <h2>By campaign</h2>
              {data.campaigns.length === 0 ? <p className="muted">No campaign in this time.</p> : (
                <div className="scroll"><table>
                  <thead><tr><th>Campaign</th><th className="num">Messages</th><th className="num">Amount</th></tr></thead>
                  <tbody>{data.campaigns.map((c) => <tr key={c.id}><td><Link className="strong" to={`/campaigns/${c.id}`}>{c.name}</Link></td><td className="num">{c.count.toLocaleString("en-IN")}</td><td className="num strong">{rupees(c.amount)}</td></tr>)}</tbody>
                </table></div>
              )}
            </section>
          </div>
          <p className="hint">Counted from what Meta reports for each message, times your rates. Meta's bill is what counts in the end.</p>
        </>
      )}
      {editing && data && (
        <Dialog title="Rates for one message" onClose={() => setEditing(false)}>
          <form onSubmit={save}>
            {failed && <ErrorNote>{failed}</ErrorNote>}
            <p className="muted">In rupees, before GST. Copy them from Meta's rate card for India when they change.</p>
            <div className="pairs">{(Object.entries(MESSAGE_KINDS) as [MessageKind, string][]).map(([kind, name]) => <Field key={kind} label={name}>{(id) => <input id={id} name={kind} type="number" step="0.0001" min={0} max={100} required defaultValue={data.rates[kind]} />}</Field>)}</div>
            <Button look="main" type="submit" busy={busy}>Save rates</Button>
          </form>
        </Dialog>
      )}
    </div>
  );
}

export function ActivityPage() {
  const [page, setPage] = useState(0);
  const { data, error, reload } = useLoad(useCallback(() => api<{ items: ActivityRow[]; more: boolean }>("GET", `/activity?page=${page}`), [page]));
  return (
    <div className="page">
      <h1>Activity log</h1>
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      {!data ? !error && <Loading /> : data.items.length === 0 ? <Empty title="Nothing yet"><p>Whoever sends a campaign, changes a bot or deletes something is written down here.</p></Empty> : (
        <div className="scroll"><table>
          <thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead>
          <tbody>{data.items.map((a) => <tr key={a.id}><td className="nowrap muted">{when(a.at)}</td><td className="nowrap">{a.who}</td><td>{a.path ? <Link className="strong" to={a.path}>{a.text}</Link> : a.text}</td></tr>)}</tbody>
        </table></div>
      )}
      {data && <Pager page={page} more={data.more} onPage={setPage} back="Newer" next="Older" />}
    </div>
  );
}

import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Camera, Download, Plus } from "lucide-react";
import { COMPLAINT_STATUSES, type ComplaintPage, type ComplaintRow, type ComplaintStatus, type ContactList, type ContactRow } from "../shared/api.ts";
import { api, fileUrl } from "../api.ts";
import { useMay } from "../session.ts";
import { saveExcel } from "../sheetFile.ts";
import { Button, Choice, Dialog, Empty, ErrorNote, Field, Loading, Pager, PersonSelect, phoneText, SearchBox, useAction, useLoad, useRepeat, useTeam, when } from "../ui.tsx";
import { ComplaintDialog } from "./ComplaintDialog.tsx";

const LOOKS: Record<ComplaintStatus, string> = { Open: "badge-Stop", "In progress": "badge-Warm", Closed: "badge-on" };
type Show = ComplaintStatus | "all";

export function ComplaintsPage() {
  const { id } = useParams();
  const go = useNavigate();
  const may = useMay();
  const change = may("complaints", "change");
  const team = useTeam();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Show>("Open");
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const [contact, setContact] = useState<ContactRow | null>(null);
  const { data, error, reload } = useLoad(useCallback(() => api<ComplaintPage>("GET", `/complaints?${new URLSearchParams({ q, status, page: String(page) })}`), [q, status, page]));
  const { error: failed, busy, run } = useAction();
  useRepeat(reload, 30);
  const nameOf = (person: string | null) => (person ? team.find((p) => p.id === person)?.name ?? "Someone who left" : "");
  const counts = data?.counts;
  const count = (s: Show) => (counts ? (s === "all" ? Object.values(counts).reduce((a, b) => a + b, 0) : counts[s]).toLocaleString("en-IN") : "");

  const download = () => run(async () => {
    const all = await api<ComplaintRow[]>("GET", "/complaints/all");
    await saveExcel("Complaints", ["Number", "Date", "Status", "Name", "Phone", "Area", "Machine number", "Kind of problem", "What is wrong", "Given to", "Closed on", "Notes"], all.map((c) => [
      c.no, day(c.createdAt), c.status, c.contact?.name ?? "", c.contact?.phone ?? "", c.area, c.machineNo, c.category, c.issue, nameOf(c.assignedTo), c.closedAt ? day(c.closedAt) : "", c.notes.map((n) => `${n.by}: ${n.text}`).join("\n"),
    ]));
  });
  const close = () => go("/complaints");
  return (
    <div className="page">
      <header className="page-head">
        <h1>Complaints</h1>
        <div className="row">
          <Button busy={busy} onClick={download}><Download size={16} aria-hidden /> Excel</Button>
          {change && may("contacts") && <Button look="main" onClick={() => setAdding(true)}><Plus size={17} aria-hidden /> New complaint</Button>}
        </div>
      </header>
      <div className="row filters">
        <Choice<Show> label="Status" value={status} options={[...COMPLAINT_STATUSES, "all" as const].map((s) => [s, <>{s === "all" ? "All" : s} <small>{count(s)}</small></>])} onChange={(s) => { setStatus(s); setPage(0); }} />
        <SearchBox label="Search number, party or machine" onChange={(t) => { setQ(t); setPage(0); }} />
      </div>
      {(error || failed) && <ErrorNote retry={error ? reload : undefined}>{error ?? failed}</ErrorNote>}
      {!data ? !error && <Loading /> : data.items.length === 0 ? (
        <Empty title={q ? "No complaint matches" : status === "all" ? "No complaints yet" : `No complaint is ${status.toLowerCase()}`}>{status === "all" && !q && <p>A bot can register them: make a new bot and choose "Complaint desk".</p>}</Empty>
      ) : (
        <div className="scroll">
          <table>
            <thead><tr><th>Number</th><th>Party</th><th>What is wrong</th><th>Machine</th><th>Status</th><th>Given to</th><th>Since</th></tr></thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id}>
                  <td className="nowrap"><Link className="strong" to={`/complaints/${c.id}`}>{c.no}</Link>{c.photo && <Camera size={15} className="muted beside" aria-label="Has a photo" />}</td>
                  <td>{c.contact?.name || phoneText(c.contact?.phone ?? null)}</td>
                  <td>{c.category && <strong>{c.category}</strong>}<p className="two-lines">{c.issue}</p></td>
                  <td>{c.machineNo}{c.area && <p className="muted small">{c.area}</p>}</td>
                  <td><span className={`badge ${LOOKS[c.status]}`}>{c.status}</span></td>
                  <td>{nameOf(c.assignedTo)}</td>
                  <td className="nowrap">{when(c.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pager page={page} more={data.more} onPage={setPage} />}
      {id && <Details key={id} id={id} change={change} nameOf={nameOf} onClose={close} onSaved={reload} />}
      {adding && !contact && <PickContact onClose={() => setAdding(false)} onPick={setContact} />}
      {adding && contact && <ComplaintDialog contact={contact} onClose={() => { setAdding(false); setContact(null); }} onSaved={(made) => { setAdding(false); setContact(null); void reload(); go(`/complaints/${made}`); }} />}
    </div>
  );
}

const day = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

function Details({ id, change, nameOf, onClose, onSaved }: { id: string; change: boolean; nameOf: (id: string | null) => string; onClose: () => void; onSaved: () => void }) {
  const team = useTeam();
  const { data: c, error, setData } = useLoad(useCallback(() => api<ComplaintRow>("GET", `/complaints/${id}`), [id]));
  const { error: failed, busy, run } = useAction();
  const patch = (body: object) => run(async () => { const now = await api<ComplaintRow>("PATCH", `/complaints/${id}`, body); setData(() => now); onSaved(); });
  function addNote(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    void patch({ note: new FormData(form).get("note") }).then((ok) => { if (ok) form.reset(); });
  }
  return (
    <Dialog title={c ? `Complaint ${c.no}` : "Complaint"} wide onClose={onClose}>
      {(error || failed) && <ErrorNote>{error ?? failed}</ErrorNote>}
      {!c ? !error && <Loading /> : (
        <div className="complaint">
          <div className="form">
            <p>{c.contact ? <Link className="strong" to={`/chats/${c.contact.id}`}>{c.contact.name || phoneText(c.contact.phone)}</Link> : "The contact was deleted"}<br /><span className="muted">{c.contact?.name && `${phoneText(c.contact.phone)}, `}{day(c.createdAt)}</span></p>
            <p className="wrap">{c.issue || <span className="muted">No text</span>}</p>
            <dl className="facts">{([["Kind of problem", c.category], ["Area", c.area], ["Machine number", c.machineNo]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {change ? (
              <div className="pairs">
                <Field label="Status">{(fid) => <select id={fid} value={c.status} disabled={busy} onChange={(e) => void patch({ status: e.target.value })}>{COMPLAINT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>}</Field>
                <Field label="Given to">{(fid) => <PersonSelect id={fid} value={c.assignedTo} team={team} none="Nobody yet" onChange={(assignedTo) => void patch({ assignedTo })} />}</Field>
              </div>
            ) : <p><span className={`badge ${LOOKS[c.status]}`}>{c.status}</span> {c.assignedTo && `Given to ${nameOf(c.assignedTo)}`}</p>}
            <section className="notes">
              <h3>Notes</h3>
              {c.notes.length === 0 && <p className="muted">None yet. Only your team sees notes.</p>}
              <ul>{c.notes.map((n, i) => <li key={i}><p className="wrap">{n.text}</p><p className="muted small">{n.by}, {when(n.at)}</p></li>)}</ul>
              {change && <form className="copy" onSubmit={addNote}><input name="note" aria-label="New note" placeholder="Write a note" required maxLength={1000} /><Button type="submit" busy={busy}>Add note</Button></form>}
            </section>
          </div>
          {c.photo && <a href={fileUrl(c.photo)} target="_blank" rel="noreferrer"><img src={fileUrl(c.photo)} alt={`Photo for complaint ${c.no}`} /></a>}
        </div>
      )}
    </Dialog>
  );
}

function PickContact({ onPick, onClose }: { onPick: (contact: ContactRow) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const { data } = useLoad(useCallback(() => api<ContactList>("GET", `/contacts?${new URLSearchParams({ q, page: "0" })}`), [q]));
  return (
    <Dialog title="Whose complaint is it?" onClose={onClose}>
      <SearchBox label="Search name or number" onChange={setQ} />
      <ul className="picks picks-list">{data?.items.slice(0, 8).map((c) => <li key={c.id}><button type="button" onClick={() => onPick(c)}><strong>{c.name || "No name"}</strong><span className="muted">{[phoneText(c.phone), c.city].filter(Boolean).join(", ")}</span></button></li>)}</ul>
      {data?.items.length === 0 && <p className="muted">Nobody matches. Add the party under Contacts first.</p>}
    </Dialog>
  );
}

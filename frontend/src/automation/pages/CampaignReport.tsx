import { useCallback, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Copy, Download, Pause, Play, Sheet, Square } from "lucide-react";
import type { CampaignFull, ReceiverRow } from "../shared/api.ts";
import { api } from "../api.ts";
import { silk } from "../cloth.tsx";
import { useMay } from "../session.ts";
import { saveExcel } from "../sheetFile.ts";
import { Button, Choice, Confirm, Dialog, ErrorNote, Field, Loading, Pager, phoneText, plural, rupees, useAction, useLoad, useRepeat, when } from "../ui.tsx";
import { CampaignEditor } from "./CampaignEditor.tsx";
import { CampaignBadge, percent, reach, ReachCloth } from "./Campaigns.tsx";

export function CampaignPage() {
  const { id } = useParams();
  const { data, error, reload } = useLoad(useCallback(() => api<CampaignFull>("GET", `/campaigns/${id}`), [id]));
  useRepeat(reload, 5, data?.status === "Running" || data?.status === "Scheduled");
  const change = useMay()("campaigns", "change");
  if (!data) return error ? <div className="page"><ErrorNote retry={reload}>{error}</ErrorNote></div> : <Loading />;
  return data.status === "Draft" && change ? <CampaignEditor known={data} onChange={reload} /> : <Report c={data} change={change} reload={reload} />;
}

function Report({ c, change, reload }: { c: CampaignFull; change: boolean; reload: () => Promise<void> }) {
  const go = useNavigate();
  const { error, busy, run } = useAction();
  const [stopping, setStopping] = useState(false);
  const [toSheet, setToSheet] = useState(false);
  const act = (what: string) => run(async () => { await api("POST", `/campaigns/${c.id}/${what}`); await reload(); });
  const { counts } = c;
  const download = () => run(async () => {
    const all = await api<ReceiverRow[]>("GET", `/campaigns/${c.id}/receivers/all`);
    await saveExcel(`Campaign ${c.name}`, ["Name", "Number", "City", "Status", "Reason", "Button tapped", "First reply", "Sent at"], all.map((r) => [r.name, r.phone ?? "", r.city, STATES[r.status], r.error ?? "", r.tapped, r.reply, r.at ? new Date(r.at).toLocaleString("en-IN") : ""]));
  });
  return (
    <div className="page">
      <header className="page-head">
        <div><h1>{c.name}</h1><p className="row tight"><CampaignBadge status={c.status} /> <span className="muted">{c.templateName} to {c.audienceName}{c.status === "Scheduled" && c.scheduledAt ? `, goes out ${when(c.scheduledAt)}` : c.startedAt ? `, ${when(c.startedAt)}` : ""}{c.by && `, by ${c.by}`}</span></p></div>
        {change && (
          <div className="row">
            {c.status === "Running" && <Button busy={busy} onClick={() => act("pause")}><Pause size={16} aria-hidden /> Pause</Button>}
            {c.status === "Paused" && <Button look="main" busy={busy} onClick={() => act("resume")}><Play size={16} aria-hidden /> Go on</Button>}
            {["Scheduled", "Running", "Paused"].includes(c.status) && <Button look="danger" busy={busy} onClick={() => setStopping(true)}><Square size={15} aria-hidden /> Stop</Button>}
            {counts.sent > 0 && <Button onClick={() => go(`/campaigns/new?after=${c.id}`)}>Follow up</Button>}
            <Button onClick={() => go(`/campaigns/new?from=${c.id}`)}><Copy size={16} aria-hidden /> Copy</Button>
          </div>
        )}
      </header>
      {error && <ErrorNote>{error}</ErrorNote>}
      {c.status === "Paused" && c.problem && <ErrorNote>It paused by itself: {c.problem}. Put that right, then press "Go on". Nobody gets it twice.</ErrorNote>}
      {counts.total === 0 ? <p className="muted">{c.status === "Scheduled" ? "The receivers are chosen when it starts, so contacts added until then get it as well." : "The list of receivers is being made."}</p> : (
        <>
          <section>
            <ReachCloth counts={counts} />
            <ul className="legend">{reach(counts).filter((r) => r.count > 0).map((r) => <li key={r.name}><span className="dyed" style={{ "--colour": r.colour } as CSSProperties} />{r.name}<strong>{r.count.toLocaleString("en-IN")}</strong></li>)}</ul>
          </section>
          <dl className="totals">
            {([["Receivers", counts.total], ["Sent", counts.sent], ["Delivered", counts.delivered], ["Read", counts.read], ["Replied", counts.replied]] as const).map(([name, n]) => <div key={name}><dt>{name}</dt><dd>{n.toLocaleString("en-IN")} {name !== "Receivers" && <small>{percent(n, counts.total)}</small>}</dd></div>)}
            <div><dt>Cost before GST</dt><dd>{rupees(c.cost)}</dd></div>
          </dl>
          <div className="halves">
            <section>
              <h2>Buttons tapped</h2>
              {c.taps.length === 0 ? <p className="muted">Nobody has tapped a button yet.</p> : (
                <table className="week-table"><tbody>{c.taps.map((t, i) => <tr key={t.text}><td><span className="dyed" style={{ "--colour": silk(t.row ?? i) } as CSSProperties} />{t.text}</td><td className="num strong">{t.count.toLocaleString("en-IN")}</td><td className="num muted">{percent(t.count, counts.delivered)}</td></tr>)}</tbody></table>
              )}
            </section>
            <section>
              <h2>Why some did not get it</h2>
              {c.reasons.length === 0 ? <p className="muted">No failures so far.</p> : <table className="week-table"><tbody>{c.reasons.map((r) => <tr key={r.text}><td>{r.text}{r.text.includes("131049") && <p className="muted small">WhatsApp limits how many offers a person gets, from all companies together. Sending again soon does not help.</p>}</td><td className="num strong">{r.count.toLocaleString("en-IN")}</td></tr>)}</tbody></table>}
            </section>
          </div>
          <Receivers id={c.id} live={c.status === "Running"} tools={<><Button busy={busy} onClick={download}><Download size={16} aria-hidden /> Excel</Button>{change && <Button onClick={() => setToSheet(true)}><Sheet size={16} aria-hidden /> Totals to Google Sheet</Button>}</>} />
        </>
      )}
      {stopping && <Confirm title="Stop this campaign for good?" action="Stop campaign" keep="Leave it" danger onClose={() => setStopping(false)} onYes={() => void act("stop")}>{counts.waiting ? `${plural(counts.waiting, "party", "parties")} will not get it.` : "It will not go out."} A stopped campaign cannot go on, but you can copy it.</Confirm>}
      {toSheet && <ToSheet id={c.id} onClose={() => setToSheet(false)} />}
    </div>
  );
}

const STATES: Record<ReceiverRow["status"], string> = { waiting: "Waiting", sending: "Sending", sent: "Sent", delivered: "Delivered", read: "Read", failed: "Failed", skipped: "Left out" };
type Show = "all" | "replied" | "read" | "failed" | "skipped" | "waiting";

function Receivers({ id, live, tools }: { id: string; live: boolean; tools: ReactNode }) {
  const [show, setShow] = useState<Show>("all");
  const [page, setPage] = useState(0);
  const { data, error, reload } = useLoad(useCallback(() => api<{ items: ReceiverRow[]; more: boolean }>("GET", `/campaigns/${id}/receivers?show=${show}&page=${page}`), [id, show, page]));
  useRepeat(reload, 10, live);
  return (
    <section>
      <div className="page-head"><h2>Receivers</h2><div className="row">{tools}</div></div>
      <Choice label="Which receivers" value={show} options={[["all", "All"], ["replied", "Replied"], ["read", "Read"], ["failed", "Failed"], ["skipped", "Left out"], ["waiting", "Waiting"]]} onChange={(s) => { setShow(s); setPage(0); }} />
      {error && <ErrorNote retry={reload}>{error}</ErrorNote>}
      {data && (data.items.length === 0 ? <p className="muted pad">Nobody here.</p> : (
        <div className="scroll"><table>
          <thead><tr><th>Name</th><th>Number</th><th>City</th><th>Status</th><th>Answer</th></tr></thead>
          <tbody>{data.items.map((r, i) => (
            <tr key={r.contactId || i}><td>{r.contactId ? <Link className="strong" to={`/chats/${r.contactId}`}>{r.name || "No name"}</Link> : r.name}</td><td className="nowrap">{phoneText(r.phone)}</td><td>{r.city}</td>
              <td>{STATES[r.status]}{r.error && <p className="muted small">{r.error}</p>}</td><td>{r.tapped && <span className="badge">{r.tapped}</span>} {r.reply !== r.tapped && r.reply}</td></tr>
          ))}</tbody>
        </table></div>
      ))}
      {data && <Pager page={page} more={data.more} onPage={setPage} />}
    </section>
  );
}

function ToSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { error, busy, run } = useAction();
  const [done, setDone] = useState(false);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => { await api("POST", `/campaigns/${id}/sheet`, { link: form.get("link"), tab: form.get("tab") }); setDone(true); });
  }
  return (
    <Dialog title="Totals to a Google Sheet" onClose={onClose}>
      {done ? <p>The row is on its way to the sheet.</p> : (
        <form onSubmit={submit}>
          {error && <ErrorNote>{error}</ErrorNote>}
          <p>Adds one row. The tab's first row needs these headings: Date, Campaign, Receivers, Sent, Delivered, Read, Replied, Failed.</p>
          <Field label="Google Sheet link">{(fid) => <input id={fid} name="link" required data-focus />}</Field>
          <Field label="Tab">{(fid) => <input id={fid} name="tab" required defaultValue="Campaigns" />}</Field>
          <Button look="main" type="submit" busy={busy}>Add the row</Button>
        </form>
      )}
    </Dialog>
  );
}

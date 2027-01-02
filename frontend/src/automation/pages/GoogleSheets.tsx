import { useCallback } from "react";
import { Link } from "react-router-dom";
import type { Settings } from "../shared/api.ts";
import { api } from "../api.ts";
import { silk } from "../cloth.tsx";
import { Service } from "../Service.tsx";
import { useMay } from "../session.ts";
import { Button, CopyText, ErrorNote, Loading, plural, useAction, useLoad } from "../ui.tsx";

export function GoogleSheetsPage() {
  const { data, error, reload } = useLoad(useCallback(() => api<Settings>("GET", "/settings"), []));
  const change = useMay()("connections", "change");
  const { error: failed, run } = useAction();
  if (error && !data) return <div className="page"><ErrorNote retry={reload}>{error}</ErrorNote></div>;
  if (!data) return <Loading />;
  const { google, rows } = data;

  const retry = () => run(() => api("POST", "/settings/sheets/retry")).then(() => setTimeout(reload, 4000));
  return (
    <div className="page">
      <h1>Google Sheets</h1>
      <Service name="Connection to Google" about="Chatbots and workflows add rows to your sheets." on={!!google.email} colour={silk(4)}>
        {google.email ? <><p>Share each sheet with this email as Editor:</p><CopyText text={google.email} label="Google email" /></> : <p>Add your Google account under <Link to="/connections">Connections</Link>. Until then, rows wait here and nothing is lost.</p>}
        <p className="muted">{rows.waiting + rows.failed === 0 ? "No rows are waiting." : `${plural(rows.waiting, "row")} waiting${rows.failed ? `, ${rows.failed} given up` : ""}.`}</p>
        {rows.error && <div className="note note-error"><span>{rows.error}.</span>{change && <Button onClick={retry}>Try the rows again</Button>}</div>}
        {failed && <ErrorNote>{failed}</ErrorNote>}
      </Service>
    </div>
  );
}

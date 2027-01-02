import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { createMemoryRouter, Link, matchRoutes, Navigate, Outlet, RouterProvider, useLocation, useRouteError } from "react-router-dom";
import { KeyRound, LogOut } from "lucide-react";
import "@xyflow/react/dist/base.css";
import "./automation.css";
import type { Me } from "./shared/api.ts";
import { api, ApiFailure, openSession, whenLoggedOut } from "./api.ts";
import { PARTS, placeOf } from "./parts.js";
import { BotAnalyticsPage } from "./pages/BotAnalytics.tsx";
import { BotsPage } from "./pages/Bots.tsx";
import { CampaignEditor } from "./pages/CampaignEditor.tsx";
import { CampaignPage } from "./pages/CampaignReport.tsx";
import { CampaignsPage } from "./pages/Campaigns.tsx";
import { ChatsPage } from "./pages/Chats.tsx";
import { ComplaintsPage } from "./pages/Complaints.tsx";
import { ConnectionsPage } from "./pages/Connections.tsx";
import { ContactsPage } from "./pages/Contacts.tsx";
import { GoogleSheetsPage } from "./pages/GoogleSheets.tsx";
import { HomePage } from "./pages/Home.tsx";
import { ImportPage } from "./pages/ImportContacts.tsx";
import { MarketingPage } from "./pages/Marketing.tsx";
import { N8nPage } from "./pages/N8n.tsx";
import { PasswordDialog } from "./pages/PasswordDialog.tsx";
import { ActivityPage, CostsPage } from "./pages/Reports.tsx";
import { RunsPage } from "./pages/Runs.tsx";
import { FieldsPage, SegmentsPage } from "./pages/Segments.tsx";
import { RolesPage, TeamPage } from "./pages/Team.tsx";
import { TemplateEditorPage } from "./pages/TemplateEditor.tsx";
import { RepliesPage, TemplatesPage } from "./pages/Templates.tsx";
import { TriggersPage } from "./pages/Triggers.tsx";
import { WhatsAppPage } from "./pages/WhatsApp.tsx";
import { WorkflowAnalyticsPage } from "./pages/WorkflowAnalytics.tsx";
import { WorkflowsPage } from "./pages/Workflows.tsx";
import { Session, useMay, useSession } from "./session.ts";
import { Button, ErrorNote, Field, IconButton, Loading, messageOf } from "./ui.tsx";

const Builder = lazy(() => import("./builder/Builder.tsx"));
const N8nDrawing = lazy(() => import("./builder/N8nDrawing.tsx"));

const routes = [{
  element: <Frame />,
  errorElement: <Crash />,
  // A page that breaks leaves the tabs standing.
  children: [{ errorElement: <Crash />, children: [
    { path: "/", element: <HomePage /> },
    { path: "/marketing", element: <MarketingPage /> },
    { path: "/chats/:id?", element: <ChatsPage /> },
    { path: "/contacts", element: <ContactsPage /> },
    { path: "/contacts/import", element: <ImportPage /> },
    { path: "/contacts/segments", element: <SegmentsPage /> },
    { path: "/contacts/fields", element: <FieldsPage /> },
    { path: "/complaints/:id?", element: <ComplaintsPage /> },
    { path: "/replies", element: <RepliesPage /> },
    { path: "/triggers", element: <TriggersPage /> },
    { path: "/campaigns", element: <CampaignsPage /> },
    { path: "/campaigns/new", element: <CampaignEditor known={null} /> },
    { path: "/campaigns/:id", element: <CampaignPage /> },
    { path: "/templates", element: <TemplatesPage /> },
    { path: "/templates/new", element: <TemplateEditorPage /> },
    { path: "/templates/:id", element: <TemplateEditorPage /> },
    { path: "/bots", element: <BotsPage /> },
    { path: "/bots/analytics", element: <BotAnalyticsPage /> },
    { path: "/bots/:id", element: <Suspense fallback={<Loading />}><Builder kind="bot" /></Suspense> },
    { path: "/automations", element: <WorkflowsPage /> },
    { path: "/automations/analytics", element: <WorkflowAnalyticsPage /> },
    { path: "/automations/runs", element: <RunsPage /> },
    { path: "/automations/:id", element: <Suspense fallback={<Loading />}><Builder kind="workflow" /></Suspense> },
    { path: "/connections", element: <ConnectionsPage /> },
    { path: "/n8n", element: <N8nPage /> },
    { path: "/n8n/:id", element: <Suspense fallback={<Loading />}><N8nDrawing /></Suspense> },
    { path: "/costs", element: <CostsPage /> },
    { path: "/activity", element: <ActivityPage /> },
    { path: "/whatsapp", element: <WhatsAppPage /> },
    { path: "/google", element: <GoogleSheetsPage /> },
    { path: "/team", element: <TeamPage /> },
    { path: "/team/roles", element: <RolesPage /> },
    { path: "*", element: <Navigate to="/" replace /> },
  ] }],
}];

type Theme = Record<"bg" | "card" | "border" | "primary" | "onPrimary" | "text" | "sub" | "hover", string>;
type Props = {
  /** The dashboard login. */
  token: string;
  t: Theme; dark: boolean;
  /** The place in the dashboard: the part, and the path in it ("" is the first page of the part). */
  tab: string; path: string;
  go: (to: { tab: string; type: string }) => void;
  /** The same, without a new step for the Back button. */
  swap: (to: { tab: string; type: string }) => void;
};
type May = ReturnType<typeof useMay>;

const pagesOf = (part: (typeof PARTS)[number], me: Me, may: May) =>
  (part.pages as [string, string, ("admin" | [string, string?])?][]).filter(([, , needs]) => !needs || (needs === "admin" ? me.role === "Admin" : (may as (a: string, l?: string) => boolean)(...needs)));

/** The colours of the dashboard under the names that the pages use. */
function coloursOf(dark: boolean): CSSProperties {
  // A colour of ui/tokens.js, made readable as text, or washed out as a background, on the card of this theme.
  const text = (hue: string) => `color-mix(in srgb, var(--ui-hue-${hue}) ${dark ? 38 : 88}%, var(--ui-text))`, wash = (c: string) => `color-mix(in srgb, ${c} ${dark ? 20 : 12}%, var(--ui-card))`;
  return {
    "--ink": "var(--ui-text)", "--muted": "var(--ui-muted)", "--white": "var(--ui-card)", "--ground": "var(--ui-page)", "--line": "var(--ui-line)", "--action": "var(--ui-accent)", "--fill": "var(--ui-button)", "--on": "var(--ui-on-button)", "--on-colour": "var(--ui-card)",
    "--action-deep": "var(--ui-hero)", "--edge": "var(--ui-muted)", "--wash": "var(--ui-selected)", "--track": "var(--ui-track)", "--haldi": "var(--ui-late)",
    "--bad": "var(--ui-bad)", "--bad-wash": wash("var(--ui-bad)"), "--warn": "var(--ui-warn)", "--warn-wash": wash("var(--ui-late)"),
    "--good": "var(--ui-good)", "--good-wash": wash("var(--ui-good)"), "--hot": text("correction"), "--hot-wash": wash("var(--ui-hue-correction)"),
    "--mine": wash("var(--ui-good)"), "--read": text("score"), "--undyed": "var(--ui-muted)", "--thread-plain": "var(--ui-muted)", "--thread-off": "var(--ui-muted)",
    "--thread-1": text("correction"), "--thread-2": text("erp"), "--thread-3": text("connectors"), "--thread-4": text("fms"), "--thread-5": text("survey"),
  } as CSSProperties;
}

/** Marketing Automation Bot: the pages of BSM Automation inside this dashboard. Its server stays its own, the dashboard login opens it. */
export default function Automation({ token, t, dark, tab, path, go, swap }: Props) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [shared, setShared] = useState(false);
  const [problem, setProblem] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const load = useCallback(() => {
    setProblem("");
    setMe(undefined);
    openSession(token).then((s) => { setShared(s.shared); return api<Me>("GET", "/me"); }).then(setMe, (e) => { if (e instanceof ApiFailure && e.status === 401 && !e.dashboard) setMe(null); else setProblem(messageOf(e)); });
  }, [token]);
  useEffect(() => { whenLoggedOut(() => setMe(null)); load(); return () => whenLoggedOut(() => {}); }, [load]);
  const logOut = useCallback(() => { void api("POST", "/logout").catch(() => {}).finally(() => setMe(null)); }, []);
  const session = useMemo(() => (me ? { me, shared, logOut } : null), [me, shared, logOut]);

  // Pages that fill the screen (chats, canvas) need to know how much of it is taken above them.
  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => {
      const full = el.querySelector(".chats, .builder");
      if (full) el.style.setProperty("--top", `${Math.round(full.getBoundingClientRect().top + scrollY + 16)}px`);
    };
    const watch = new ResizeObserver(measure), pages = new MutationObserver(measure);
    watch.observe(el); pages.observe(el, { childList: true, subtree: true });
    addEventListener("resize", measure);
    measure();
    return () => { watch.disconnect(); pages.disconnect(); removeEventListener("resize", measure); };
  }, []);

  return (
    <div className="lk-bot" ref={box} style={coloursOf(dark)}>
      {problem ? <ErrorNote retry={load}>The bot could not be opened. {problem}</ErrorNote>
        : me === undefined ? <Waking />
        : !session ? <Login onLogin={setMe} />
        : <Session.Provider value={session}><Pages tab={tab} path={path} go={go} swap={swap} /></Session.Provider>}
    </div>
  );
}

/** Keeps the pages and the dashboard's place (menu, Back button, history) on the same page. */
function Pages({ tab, path, go, swap }: Pick<Props, "tab" | "path" | "go" | "swap">) {
  const { me } = useSession();
  const may = useMay();
  const part = PARTS.find((p) => p.id === tab) ?? PARTS[0]!;
  // An address that does not exist (an old link) opens the first page of the part.
  const real = path && matchRoutes(routes, path)?.at(-1)?.route.path !== "*";
  const target = (real && path) || pagesOf(part, me, may)[0]?.[0] || "";
  const [router] = useState(() => createMemoryRouter(routes, { initialEntries: [target || "/"] }));
  const wanted = useRef(target), move = useRef({ go, swap });
  wanted.current = target; move.current = { go, swap };

  useEffect(() => {
    let asked = false;
    return router.subscribe((state) => {
      const at = state.location.pathname + state.location.search;
      const blocked = [...state.blockers.values()].some((b) => b.state === "blocked");
      // "Stay" on a canvas after the browser's Back button: the dashboard comes back to the canvas.
      const stayed = asked && !blocked && state.navigation.state === "idle";
      asked = blocked;
      if (blocked || state.navigation.state !== "idle" || at === wanted.current) return;
      const to = { tab: placeOf(state.location.pathname).part.id, type: at };
      if (stayed || state.historyAction === "PUSH") move.current.go(to); else move.current.swap(to);
    });
  }, [router]);
  useEffect(() => {
    const at = router.state.location;
    if (target && at.pathname + at.search !== target) void router.navigate(target, { replace: true });
  }, [router, target]);

  if (!target) return <p className="muted">Your role does not show any page of {part.label}. Ask your Admin.</p>;
  return <RouterProvider router={router} />;
}

function Frame() {
  const { me, shared, logOut } = useSession();
  const { pathname } = useLocation();
  const [changing, setChanging] = useState(false);
  const { part, page } = placeOf(pathname);
  const pages = pagesOf(part, me, useMay());
  const tabs = useRef<HTMLElement>(null);
  useEffect(() => { tabs.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [page]);
  return (
    <>
      <nav className="bot-tabs" aria-label={part.label} ref={tabs}>
        {pages.length > 1 && pages.map(([path, name]) => <Link key={path} to={path} aria-current={path === page ? "page" : undefined}>{name}</Link>)}
        {!shared && <div className="bot-account">
          <span title="Logged in to the bot">{me.name}</span>
          <IconButton label="Change the password of the bot" onClick={() => setChanging(true)}><KeyRound size={17} /></IconButton>
          <IconButton label="Log out of the bot" onClick={logOut}><LogOut size={17} /></IconButton>
        </div>}
      </nav>
      <Outlet />
      {changing && <PasswordDialog onClose={() => setChanging(false)} />}
    </>
  );
}

/** The server sleeps when nobody uses it, and takes up to a minute to start. */
function Waking() {
  const [long, setLong] = useState(false);
  useEffect(() => { const id = setTimeout(() => setLong(true), 4000); return () => clearTimeout(id); }, []);
  return <p className="loading" role="status">{long ? "The bot's server is starting. This can take a minute…" : "Loading…"}</p>;
}

function Login({ onLogin }: { onLogin: (me: Me) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    try {
      onLogin(await api<Me>("POST", "/login", { email: form.get("email"), password: form.get("password") }));
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }
  return (
    <form className="bot-login" onSubmit={submit}>
      <h1>Log in to the bot</h1>
      <p className="muted">Use the email and password of BSM Automation. You stay logged in for a week.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
      <Field label="Email">{(id) => <input id={id} name="email" type="email" autoComplete="username" required />}</Field>
      <Field label="Password">{(id) => <input id={id} name="password" type="password" autoComplete="current-password" required />}</Field>
      <Button look="main" type="submit" busy={busy}>Log in</Button>
      <p className="hint">No login yet, or forgot the password? Ask the Admin of BSM Automation.</p>
    </form>
  );
}

function Crash() {
  console.error(useRouteError());
  return (
    <div className="empty">
      <h2>This page stopped working</h2>
      <p>Reload it to continue. Changes you had not saved are lost.</p>
      <Button look="main" onClick={() => location.reload()}>Reload</Button>
    </div>
  );
}

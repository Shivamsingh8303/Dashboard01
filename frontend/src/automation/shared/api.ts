/** What the server answers, for both sides. Dates are ISO texts. */
import type { Access } from "./access.ts";
import type { FieldDef, Filter } from "./contacts.ts";
import type { BoxType, Flow, Problem, StartMatch, TriggerOn } from "./flow.ts";
import type { Schedule } from "./schedule.ts";
import type { Category, SlotValue, TemplateContent, TemplateStatus } from "./template.ts";

export type Role = "Admin" | "MIS" | "Sales" | "CRM";
export type Person = { id: string; name: string; email: string; phone: string | null; role: Role; active: boolean };
/** The person who is logged in. */
export type Me = Person & { access: Access };
export type PersonName = { id: string; name: string; role: Role };

/** `starts`: the words of each row of the start box. `uses`: the kinds of box in the bot. */
export type BotRow = { id: string; name: string; active: boolean; match: StartMatch; starts: string[][]; uses: BoxType[]; errors: number; updatedAt: string };
export type BotFull = { id: string; name: string; active: boolean; flow: Flow; version: number };

export type ContactRow = {
  id: string; name: string; phone: string | null; city: string; salesAgent: string; engagement: string | null; optedOut: boolean;
  custom: Record<string, string>; tags: string[]; assignedTo: string | null; handedOver: boolean; unread: number; lastMessage: string; lastMessageAt: string | null;
};
export type ContactPage = { items: ContactRow[]; more: boolean };
export type ContactList = ContactPage & { total: number };
export type Segment = { id: string; name: string; filter: Filter; count: number; createdAt: string };
/** What the contact pages need around the list itself. */
export type ContactSetup = { fields: FieldDef[]; tags: string[]; segments: Segment[] };
export type ImportResult = { added: number; updated: number; same: number; skipped: { row: number; reason: string }[] };

export type ChatMessage = {
  id: string; direction: "in" | "out"; kind: "text" | "button" | "media" | "template"; text: string; options: string[];
  file: { url: string; mime: string; name: string } | null;
  /** The person or bot who sent it. */
  by: string | null; status: string; error: string | null; at: string;
};
/** `openUntil`: until then free text is allowed. */
export type Chat = { contact: ContactRow; openUntil: string | null; messages: ChatMessage[]; complaints: { id: string; no: string; status: string }[] };
export type SavedReply = { id: string; name: string; text: string };

export type TemplateRow = {
  id: string; name: string; language: string; category: Category; status: TemplateStatus; content: TemplateContent;
  /** The sample picture or file of the heading. */
  fileId: string | null; reason: string | null;
  /** Why this app cannot send it, if so. */
  unsupported: string | null; updatedAt: string;
};
export type TemplateList = { items: TemplateRow[]; /** False until the WhatsApp Business account is connected. */ connected: boolean };

export type RetargetResult = "unread" | "noReply" | "replied" | "failed";
export type Audience = { kind: "all" } | { kind: "segment"; segmentId: string } | { kind: "campaign"; campaignId: string; result: RetargetResult };
export type CampaignStatus = "Draft" | "Scheduled" | "Running" | "Paused" | "Done" | "Stopped";
/** Each number includes the ones after it: everything read was also delivered and sent. */
export type CampaignCounts = { total: number; waiting: number; sent: number; delivered: number; read: number; replied: number; failed: number; skipped: number };
export type CampaignRow = { id: string; name: string; status: CampaignStatus; templateName: string; scheduledAt: string | null; startedAt: string | null; problem: string | null; counts: CampaignCounts };
export type CampaignFull = CampaignRow & {
  templateId: string; audience: Audience; audienceName: string; values: Record<string, SlotValue>; fileId: string | null;
  taps: { text: string; count: number; row: number | null }[]; reasons: { text: string; count: number }[]; cost: number; by: string;
};
export type AudienceCount = { count: number; /** Left out because they asked for no offers. */ optedOut: number; /** Rupees for one message, before GST. */ rate: number };
export type ReceiverStatus = "waiting" | "sending" | "sent" | "delivered" | "read" | "failed" | "skipped";
export type ReceiverRow = { contactId: string; name: string; phone: string | null; city: string; status: ReceiverStatus; error: string | null; reply: string; tapped: string; at: string | null };

export const COMPLAINT_STATUSES = ["Open", "In progress", "Closed"] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];
export type ComplaintRow = {
  id: string; no: string; status: ComplaintStatus; area: string; machineNo: string; category: string; issue: string; /** Its address in the app. */ photo: string | null;
  contact: { id: string; name: string; phone: string | null } | null; assignedTo: string | null; notes: { by: string; text: string; at: string }[]; createdAt: string; closedAt: string | null;
};
export type ComplaintPage = { items: ComplaintRow[]; more: boolean; counts: Record<ComplaintStatus, number> };

export const MESSAGE_KINDS = { marketing: "Marketing", marketing_lite: "Marketing Lite", utility: "Utility", authentication: "Login codes", service: "Replies in a chat" } as const;
export type MessageKind = keyof typeof MESSAGE_KINDS;
export type Rates = Record<MessageKind, number>;
export type Costs = {
  rates: Rates; kinds: { kind: string; charged: number; free: number; amount: number }[]; total: number;
  campaigns: { id: string; name: string; count: number; amount: number }[];
};

export type ActivityRow = { id: string; who: string; text: string; path: string | null; at: string };

export const HOOK_EVENTS = {
  "contact.added": "A new contact", "contact.changed": "A contact changes", "message.received": "A party writes or taps", "complaint.added": "A new complaint", "complaint.changed": "A complaint changes", "complaint.closed": "A complaint is closed",
} as const;
export type HookEvent = keyof typeof HOOK_EVENTS;
export type Hook = { id: string; name: string; url: string; events: HookEvent[]; active: boolean; secret: string; lastError: string | null; waiting: number };

/** `contactId` is null when this person may not open the chat. */
export type AlertRow = { id: string; text: string; contactId: string | null; contactName: string; at: string };
export type Home = {
  today: { received: number; sent: number; failed: number };
  /** Last 7 days. `row`: the row of the start box that this button is in, if a bot has it. */
  taps: { text: string; count: number; people: number; row: number | null }[];
  alerts: AlertRow[];
  /** Work that waits for someone. Null: not for this person. */
  waiting: { chats: number; complaints: number | null };
  campaigns: { id: string; name: string; done: number; total: number }[];
  /** Only for those who may see Connections. `silent`: why no messages come in. `tokenEnds`: when it is within a week. */
  system: { liveBots: number; sendingReady: boolean; stuckRows: number; stuckReason: string | null; broken: { name: string; error: string }[]; silent: string | null; tokenEnds: string | null } | null;
};

/** One number for each day in India, the oldest first. */
export type Days = { day: string; count: number }[];
export type Overview = {
  /** New contacts by day, and how many there are in all. Null: not for this person. */
  contacts: { days: Days; total: number } | null;
  campaigns: { count: number; sent: number; delivered: number; read: number } | null;
};
export type BotStats = {
  replies: number; people: number; failed: number; days: Days;
  /** `active` is null for a bot that was deleted. */
  bots: { id: string; name: string; active: boolean | null; replies: number; people: number; failed: number }[];
  taps: { text: string; count: number; people: number }[];
};

/** `branches`: how many ways its widest check goes. `templates`: the names of what it sends. */
export type WorkflowRow = {
  id: string; name: string; active: boolean; on: TriggerOn; uses: BoxType[]; branches: number; templates: string[]; errors: number; updatedAt: string;
  lastRun: { at: string; status: RunStatus; error: string | null } | null;
  /** Only for one that starts by the clock. `nextAt` is empty while it is off. */
  when: Schedule | null; nextAt: string | null;
};
/** `address`: where another program sends its data. Only for people who may change workflows. */
export type WorkflowFull = BotFull & { address: string | null };
/** What the last call to a workflow's address brought. */
export type Sample = { data: Record<string, string>; at: string } | null;
export type RunStatus = "waiting" | "running" | "done" | "failed";
/** One box that a run came through, and what it did there. `message`: the text that went out. */
export type RunStep = { boxId: string; title: string; text: string; message?: string };
export type RunRow = {
  id: string; workflow: { id: string; name: string }; contact: { id: string; name: string; phone: string | null } | null; status: RunStatus; error: string | null;
  data: Record<string, string>; steps: RunStep[]; at: string;
  /** When a run that waits goes on. It is a new try when there is an error, and else the end of a "Wait" box. */
  nextTryAt: string | null;
};
export type RunPage = { items: RunRow[]; more: boolean };
export type WorkflowStats = {
  runs: number; failed: number; messages: { sent: number; delivered: number; read: number }; days: Days;
  /** `active` is null for a workflow that was deleted. */
  workflows: { id: string; name: string; active: boolean | null; runs: number; failed: number; sent: number }[];
};

export type Settings = {
  /** `connected`: with an account under Connections. `silent`: why its messages do not come in. */
  meta: { webhookUrl: string; verifyToken: string | null; sends: boolean; receives: boolean; connected: boolean; silent: string | null; number: NumberHealth | null; numberError: string | null };
  combot: { webhookUrl: string | null };
  google: { email: string | null };
  rows: { waiting: number; failed: number; error: string | null };
};
export type NumberHealth = { phone: string; name: string; quality: string; status: string; limit: string | null };
export type WebhookCall = { id: string; source: "meta" | "combot"; status: "new" | "done" | "notUnderstood" | "failed"; error: string | null; at: string; raw: unknown };

export type ApiError = { error: string; problems?: Problem[] };
/** A file that the team uploaded. */
export type File = { id: string; name: string; mime: string };

/** What came out of a file with a ready set. `kept`: how many things were there already and stay as they are. */
export type AddedSet = { name: string; added: Record<"fields" | "segments" | "templates" | "bots" | "workflows", string[]>; kept: number };

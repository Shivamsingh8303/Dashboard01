// The parts of Marketing Automation Bot, as in BSM Automation. The side menu shows the parts, and the pages of a part
// stand as tabs on top. "needs" is what the role must allow: [area, level]; the bot's server checks it again.
export const PARTS = [
  { id: "bot-home", label: "Dashboard", pages: [["/", "Dashboard"]] },
  { id: "bot-marketing", label: "Marketing", pages: [["/marketing", "Marketing", ["campaigns"]]] },
  { id: "bot-channels", label: "Channels", pages: [["/whatsapp", "WhatsApp number", ["connections"]], ["/templates", "Templates", ["templates"]], ["/costs", "Billing", ["costs"]]] },
  { id: "bot-crm", label: "CRM", pages: [
    ["/chats", "Live chat"], ["/contacts", "Contacts", ["contacts"]], ["/contacts/fields", "Custom fields", ["contacts"]], ["/contacts/segments", "Segments", ["contacts"]],
    ["/campaigns", "Bulk campaigns", ["campaigns"]], ["/replies", "Saved replies", ["templates"]], ["/complaints", "Complaints", ["complaints"]], ["/triggers", "Triggers", ["connections", "change"]],
  ] },
  { id: "bot-chatbots", label: "Chatbots", pages: [["/bots", "Chatbots", ["bots"]], ["/bots/analytics", "Analytics", ["bots"]]] },
  { id: "bot-flows", label: "Automations", pages: [["/automations", "Workflows", ["workflows"]], ["/connections", "Connections", ["connections"]], ["/n8n", "n8n", ["workflows"]], ["/automations/analytics", "Analytics", ["workflows"]], ["/automations/runs", "Run history", ["workflows"]]] },
  { id: "bot-workspace", label: "Workspace", pages: [["/team", "Team members", "admin"], ["/team/roles", "Roles", "admin"], ["/google", "Google Sheets", ["connections"]], ["/activity", "Activity log", ["activity"]]] },
];

/** The part and the tab that a path belongs to. "/contacts/import" is under "/contacts", but "/contacts/fields" is its own: the longest wins. */
export function placeOf(pathname) {
  let found = { part: PARTS[0], page: "/" };
  for (const part of PARTS) for (const [page] of part.pages) {
    if ((pathname === page || (page !== "/" && pathname.startsWith(`${page}/`))) && page.length >= found.page.length) found = { part, page };
  }
  return found;
}

/** A canvas with changes that are not saved. The dashboard asks before it opens another page. */
export const unsaved = { now: false };
export const mayLeave = (tab) => !unsaved.now || tab.startsWith("bot-") || window.confirm("The canvas has changes that are not saved. Leave without saving?");

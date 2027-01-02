/** Accounts in other programs. One is added once, and then chosen wherever it is needed. */
import type { FlowKind } from "./flow.ts";

export const CONNECTIONS = {
  whatsapp: { name: "WhatsApp", about: "Your number at Meta, for chats, templates, campaigns and bots" },
  google: { name: "Google Sheets", about: "For the boxes that read a sheet or add a row" },
  key: { name: "Any program with a key", about: "For the box \"Call another program\"" },
} as const;
export type ConnectionKind = keyof typeof CONNECTIONS;
/** The app answers one number and shares sheets with one Google email. */
export const ONE_ONLY: readonly ConnectionKind[] = ["whatsapp", "google"];

/** Where a program wants its key. */
export const KEY_PLACES = {
  bearer: "Authorization: Bearer (most programs)",
  header: "A header with its own name",
  basic: "User name and password",
  query: "In the address, after the ?",
} as const;
export type KeyPlace = keyof typeof KEY_PLACES;

export type ConnectionState = "working" | "failed" | "untested";
export type ConnectionRow = {
  id: string; kind: ConnectionKind; name: string;
  /**
   * What may be shown. The keys themselves never leave the server. For WhatsApp: `appSecret` says that one is saved, `receives` that
   * messages from parties come in, `silent` why they do not, and `ends` when the token stops.
   */
  details: Record<string, string>;
  state: ConnectionState; error: string | null; testedAt: string | null;
  usedBy: { id: string; name: string; kind: FlowKind; active: boolean }[];
};
/** A WhatsApp number that a token may use. */
export type FoundNumber = { phoneNumberId: string; businessId: string; phone: string; name: string };
/** `ready`: whether the server can lock keys away. `fromServer`: kinds that the server's own settings fill. */
export type ConnectionList = { items: ConnectionRow[]; ready: boolean; fromServer: ConnectionKind[] };
/** What a box needs to know to choose one. */
export type ConnectionName = { id: string; name: string; site: string };

/** "https://api.example.com", without what comes after it, or null when it is not a web address. */
export function siteOf(address: string): string | null {
  const start = /^https:\/\/[^\s/?#{}]+/i.exec(address.trim())?.[0];
  return start && URL.canParse(start) ? new URL(start).origin : null;
}

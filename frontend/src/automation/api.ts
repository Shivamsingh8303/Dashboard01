import type { ApiError, File } from "./shared/api.ts";
import type { Problem } from "./shared/flow.ts";

/** vercel.json (and vite.config.js on this PC) hands this path to the bot's server, so its login cookie belongs to this site. */
const BASE = "/automation-api";

export class ApiFailure extends Error {
  status: number;
  problems: Problem[];
  constructor(status: number, body: Partial<ApiError>) {
    super(body.error ?? "The server did not answer. Check your internet connection and try again.");
    this.status = status;
    this.problems = body.problems ?? [];
  }
}

/** Called when the login has ended, so that the app can show the login page. */
let onLoggedOut = () => {};
export const whenLoggedOut = (f: () => void) => { onLoggedOut = f; };

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export const api = <T,>(method: Method, path: string, body?: unknown) =>
  call<T>(method, path, body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** Keeps a picture or file on the server, to be sent later. */
export const uploadFile = (file: globalThis.File) =>
  call<File>("POST", `/uploads?${new URLSearchParams({ name: file.name })}`, { headers: { "content-type": file.type || "application/octet-stream" }, body: file });
export const uploadUrl = (id: string) => `${BASE}/uploads/${id}`;
/** The server names its files "/api/files/…", with or without its own address. */
export const fileUrl = (url: string) => url.replace(/^(https?:\/\/[^/]+)?\/api\//, `${BASE}/`);

async function call<T>(method: Method, path: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { method, ...init });
  } catch {
    throw new ApiFailure(0, {});
  }
  // A page instead of data: nothing leads to the bot's server.
  if (res.ok && res.status !== 204 && !res.headers.get("content-type")?.includes("json")) throw new ApiFailure(0, {});
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== "/login") onLoggedOut();
    throw new ApiFailure(res.status, data);
  }
  return data as T;
}

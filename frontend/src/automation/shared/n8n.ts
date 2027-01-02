/** n8n beside this app: it decides who gets what, and sends through here. */
/** The header with the key, both when n8n calls us and when we pass an answer on. */
export const APP_KEY = "X-App-Key";
/** Where n8n's own API wants its key. */
export const N8N_API_KEY = "X-N8N-API-KEY";

/** `answers` is empty until n8n wants to hear them. `heardAt`: when n8n last called, and `refused` why that call came to nothing. */
export type N8nLink = { key: string; send: string; template: string; answers: string; problem: string | null; waiting: number; heardAt: string | null; refused: string | null };
export type N8nMessage = { id: string; contactId: string; contactName: string; text: string; status: string; error: string | null; at: string };
/** `link`: null for people who may not change connections. `messages`: null for people who may not see every chat. */
export type N8nHome = { connected: boolean; link: N8nLink | null; messages: N8nMessage[] | null };

/** `active`: null when a file does not say so. `url`: the workflow in n8n. `fileAt`: when its file was added. */
export type N8nRow = { id: string; name: string; active: boolean | null; boxes: number; lastRun: N8nRun | null; url: string | null; fileAt: string | null };
/** `ok`: null while it runs or waits. */
export type N8nRun = { id: string; at: string; ok: boolean | null };
/** `site`: n8n's address, once its API key is here. `problem`: why it did not answer. */
export type N8nList = { site: string | null; connectionId: string | null; problem: string | null; items: N8nRow[] };

/** `kind`: n8n's type without the package, such as "httpRequest". `outputs`: the names of its ways out, or one without a name. */
export type N8nBox = { id: string; name: string; kind: string; x: number; y: number; off: boolean; outputs: string[] };
export type N8nNote = { id: string; text: string; x: number; y: number; width: number; height: number; colour: number };
/** `part`: a box that belongs to another one, such as the model of an AI agent. */
export type N8nLine = { from: string; output: number; to: string; part: boolean };
export type N8nDrawing = { name: string; active: boolean | null; boxes: N8nBox[]; notes: N8nNote[]; lines: N8nLine[] };
export type N8nFull = N8nRow & { drawing: N8nDrawing; runs: N8nRun[] };

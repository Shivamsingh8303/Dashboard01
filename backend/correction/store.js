// What the Correction page keeps in MongoDB: logins, attachments, the activity log and saved-form tokens.
import crypto from "node:crypto";
import { GridFSBucket } from "mongodb";
import { isActive } from "../access/rules.js";

const hash = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
const HOURS = 3600;
export function createCorrectionStore(getDb, usersCol, baseUrl) {
  let ready = null;
  const db = () => { const d = getDb(); if (!d) throw new Error("The database is not connected yet"); return d; };
  const indexes = () => (ready ||= Promise.all([
    db().collection("correctionSessions").createIndex({ at: 1 }, { expireAfterSeconds: 12 * HOURS }),
    db().collection("correctionTokens").createIndex({ at: 1 }, { expireAfterSeconds: 6 * HOURS }),
    db().collection("correctionFiles.files").createIndex({ "metadata.key": 1 }),
  ]).catch((e) => { ready = null; throw e; }));
  const bucket = () => new GridFSBucket(db(), { bucketName: "correctionFiles" });
  return {
    async login(username) { // called after the password was checked
      await indexes();
      const token = crypto.randomBytes(32).toString("hex");
      await db().collection("correctionSessions").insertOne({ _id: hash(token), username, at: new Date() });
      return token;
    },
    async user(token, { any = false } = {}) { // any: also somebody who still has to choose an own password
      const s = await db().collection("correctionSessions").findOne({ _id: hash(token), at: { $gt: new Date(Date.now() - 12 * HOURS * 1000) } });
      const u = s && await db().collection(usersCol).findOne({ username: s.username }, { projection: { username: 1, status: 1, role: 1, canWork: 1, dept: 1, deleted: 1, employee: 1, scope: 1, mustChange: 1 } });
      return isActive(u) && (any || u.mustChange !== true) ? { username: u.username, role: u.role, dept: u.dept || "", employee: u.employee || "", scope: u.scope || "", canWork: u.canWork === true } : null;
    },
    logout: (username, exceptToken = "") => db().collection("correctionSessions").deleteMany({ username, _id: { $ne: hash(exceptToken) } }),
    end: (token) => db().collection("correctionSessions").deleteOne({ _id: hash(token) }),
    log: (entry) => db().collection("correctionLog").insertOne(entry),
    token: (id) => db().collection("correctionTokens").findOne({ _id: id }),
    async rememberToken(id, done) { await indexes(); await db().collection("correctionTokens").insertOne({ _id: id, ...done, at: new Date() }); },
    saveFile: (file, username) => new Promise((resolve, reject) => {
      const key = crypto.randomBytes(24).toString("hex");
      const up = bucket().openUploadStream(file.name, { metadata: { key, type: file.type, by: username } });
      up.once("error", reject).once("finish", () => resolve({ id: up.id, link: `${baseUrl()}/correction/file/${key}/${encodeURIComponent(file.name)}` }));
      up.end(file.bytes);
    }),
    removeFile: (file) => bucket().delete(file.id),
    async openFile(key) {
      const f = await db().collection("correctionFiles.files").findOne({ "metadata.key": key });
      return f && { name: f.filename, type: f.metadata.type, size: f.length, stream: bucket().openDownloadStream(f._id) };
    },
  };
}

// Passwords are kept as "scrypt$<salt>$<hash>", so nobody who sees the database can read them.
import crypto from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(crypto.scrypt), SIZE = 32;
export const isHashed = (v) => /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{64}$/.test(v || "");
export async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `scrypt$${salt}$${(await scrypt(String(password), salt, SIZE)).toString("hex")}`;
}
const nobody = await hashPassword(crypto.randomBytes(16).toString("hex")); // an unknown name takes as long as a wrong password
export async function samePassword(password, saved) {
  if (typeof password !== "string" || !password) return false;
  const known = isHashed(saved), [, salt, hash] = (known ? saved : nobody).split("$");
  const same = crypto.timingSafeEqual(await scrypt(password, salt, SIZE), Buffer.from(hash, "hex"));
  return known && same;
}

// Once after the update: the passwords that are still readable. Everybody keeps the password they have.
export async function hashOldPasswords(users) {
  let changed = 0;
  for (const u of await users.find({}).toArray()) {
    if (u.password == null || u.password === "" || isHashed(u.password)) continue;
    const r = await users.updateOne({ _id: u._id, password: u.password }, { $set: { password: await hashPassword(u.password) } });
    changed += r.matchedCount;
  }
  return changed;
}

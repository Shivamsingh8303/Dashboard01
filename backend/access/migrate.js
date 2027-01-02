// Prepares the database for the Admin Panel. Can run again at any time: what is already done is left alone.
//   node access/migrate.js                 shows what would change, and changes nothing
//   node access/migrate.js --owner <id>    backs up the users, then makes this Admin the Owner
import { pathToFileURL } from "node:url";
import { createAccess } from "./store.js";
import { isActive, isAdmin, isOwner, roleId } from "./rules.js";

export async function migrate(db, { owner, systems = [], now = new Date() }) {
  const users = db.collection("users"), all = await users.find({}).toArray(), access = createAccess(() => db), done = { users: all.length, backup: null, owner: null, systems: 0, keep: 0 };
  const already = all.filter((u) => isOwner(u) && isActive(u));
  // Before roles decided whose scores a person sees, everybody saw all of them. Who is here already keeps that until an Admin changes it.
  const keep = all.filter((u) => !isAdmin(u) && u.deleted !== true && u.scope === undefined);
  const backup = async () => {
    if (done.backup) return;
    done.backup = `users_backup_${now.toISOString().replace(/\D/g, "").slice(0, 14)}`;
    await db.collection(done.backup).insertMany(all);
    if (await db.collection(done.backup).countDocuments() !== all.length) throw new Error("The backup is not complete, so the users were not changed.");
  };
  if (!already.length) {
    const next = all.find((u) => u.username === owner);
    if (!next) throw new Error("This user does not exist, so nothing was changed.");
    if (!isActive(next) || roleId(next.role) !== "admin") throw new Error("Only an active Admin can become the Owner. Nothing was changed.");
    await backup();
  }
  await access.prepare();
  done.systems = await access.addSystems(systems);
  if (!already.length) {
    await users.updateOne({ username: owner }, { $set: { role: "Owner" } });
    await access.record("migration", "user changed", owner, [{ field: "role", from: "Admin", to: "Owner" }]);
    done.owner = owner;
  }
  if (keep.length) {
    await backup();
    for (const u of keep) { await users.updateOne({ username: u.username }, { $set: { scope: "all" } }); await access.record("migration", "user changed", u.username, [{ field: "scope", from: "", to: "all" }]); }
    done.keep = keep.length;
  }
  return done;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  await import("dotenv/config");
  const { MongoClient } = await import("mongodb"), { rolledOut } = await import("../departmentSystems.js");
  const client = new MongoClient(process.env.MONGO_URI), at = process.argv.indexOf("--owner"), owner = at > 0 ? process.argv[at + 1] : "";
  try {
    const db = (await client.connect()).db("autoscore"), systems = await rolledOut();
    if (owner) console.log("Done:", await migrate(db, { owner, systems }));
    else {
      const all = await db.collection("users").find({}, { projection: { username: 1, role: 1, status: 1 } }).toArray(), count = {};
      for (const u of all) count[`${u.role} / ${u.status}`] = (count[`${u.role} / ${u.status}`] || 0) + 1;
      console.log("Nothing was changed.", { users: all.length, count, admins: all.filter((u) => roleId(u.role) === "admin").map((u) => u.username), owners: all.filter(isOwner).map((u) => u.username), systems: systems.length });
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; } finally { await client.close(); }
}

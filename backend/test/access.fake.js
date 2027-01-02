// Just enough of MongoDB for the users, the logins and the access rules.
export function fakeDb(seed = {}) {
  const cols = {};
  const at = (d, path) => { let v = [d]; for (const k of path.split(".")) v = v.flatMap((x) => (Array.isArray(x) ? x : [x])).map((x) => x?.[k]); return v.flat(); };
  const ok = (doc, q) => Object.entries(q).every(([k, v]) => (k === "$or" ? v.some((x) => ok(doc, x)) : v instanceof RegExp ? at(doc, k).some((x) => typeof x === "string" && v.test(x)) : v?.$lt !== undefined ? doc[k] < v.$lt : v?.$ne !== undefined ? doc[k] !== v.$ne : v?.$gt !== undefined ? doc[k] > v.$gt : doc[k] === v));
  const collection = (name) => {
    const list = (cols[name] ||= []);
    const many = (rows) => ({ toArray: async () => rows.map((d) => ({ ...d })), sort: (by) => { const [[k, way]] = Object.entries(by); return many([...rows].sort((a, b) => (a[k] - b[k]) * way)); }, limit: (n) => many(rows.slice(0, n)) });
    return {
      list, createIndex: async () => {}, find: (q = {}) => many(list.filter((d) => ok(d, q))), countDocuments: async () => list.length,
      findOne: async (q) => { const d = list.find((x) => ok(x, q)); return d ? { ...d } : null; },
      insertOne: async (d) => { list.push(d); }, insertMany: async (docs) => { list.push(...structuredClone(docs)); },
      updateOne: async (q, { $set = {}, $setOnInsert = {} }, { upsert } = {}) => {
        const d = list.find((x) => ok(x, q));
        if (d) { Object.assign(d, $set); return { matchedCount: 1 }; }
        if (!upsert) return { matchedCount: 0 };
        list.push({ ...q, ...$setOnInsert, ...$set }); return { matchedCount: 0, upsertedCount: 1 };
      },
      updateMany: async (q, { $set }) => { const hit = list.filter((d) => ok(d, q)); for (const d of hit) Object.assign(d, $set); return { matchedCount: hit.length }; },
      deleteOne: async (q) => { const i = list.findIndex((d) => ok(d, q)); if (i >= 0) list.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
      deleteMany: async (q) => { for (let i = list.length; i--;) if (ok(list[i], q)) list.splice(i, 1); },
    };
  };
  for (const [name, docs] of Object.entries(seed)) collection(name).list.push(...docs);
  return { collection };
}

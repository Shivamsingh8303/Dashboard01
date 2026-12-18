import "dotenv/config";
import { MongoClient } from "mongodb";

const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
console.log("URI found:", !!uri, "| DISABLE_AUTH:", process.env.DISABLE_AUTH);
const t = Date.now();
try {
  const c = await new MongoClient(uri, { serverSelectionTimeoutMS: 10000 }).connect();
  console.log("CONNECTED in", Date.now() - t, "ms");
  console.log("water rows:", await c.db("autoscore").collection("water_consumption_fms").countDocuments());
  await c.close();
} catch (e) {
  console.log("MONGO ERROR after", Date.now() - t, "ms:", e.message);
}
process.exit(0);
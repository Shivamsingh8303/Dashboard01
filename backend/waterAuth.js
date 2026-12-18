// waterAuth.js — signed login tokens (no extra packages)
import "dotenv/config";
import crypto from "crypto";

const secret = () => process.env.WATER_TOKEN_SECRET || process.env.JWT_SECRET;
const hmac = (body) => crypto.createHmac("sha256", secret()).update(body).digest("base64url");

function signToken(user, hours = 12) {
  if (!secret()) throw new Error("WATER_TOKEN_SECRET missing in .env");
  const body = Buffer.from(
    JSON.stringify({ u: user.username, r: user.role, exp: Date.now() + hours * 3600 * 1000 })
  ).toString("base64url");
  return `${body}.${hmac(body)}`;
}

function verifyToken(token) {
  if (!secret() || typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(hmac(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString());
    if (!p.exp || p.exp < Date.now()) return null;
    return { username: p.u, role: p.r };
  } catch (e) {
    return null;
  }
}

export { signToken, verifyToken };
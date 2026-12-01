// Shared auth helpers. Users, sessions and rate-limit counters live in Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { scrypt, randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const sc = promisify(scrypt);
const S = (name) => getStore({ name, consistency: "strong" });
export const users = () => S("users"), sess = () => S("sessions"), lim = () => S("limits");
export const sha = (s) => createHash("sha256").update(s).digest("hex");
export const json = (o, status = 200, h = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...h } });
export const TTL = 30 * 864e5;
const P = { N: 16384, r: 8, p: 1 };

export async function hashPw(pw) {
  const salt = randomBytes(16), k = await sc(pw, salt, 64, P);
  return `s1$${salt.toString("base64")}$${k.toString("base64")}`;
}
let dummy;
export async function checkPw(pw, stored) {
  stored = stored || (dummy ||= await hashPw("dummy-password-for-timing"));   // same cost for unknown emails
  const [, s, h] = stored.split("$"), k = await sc(pw, Buffer.from(s, "base64"), 64, P), e = Buffer.from(h, "base64");
  return e.length === k.length && timingSafeEqual(e, k);
}
export async function newSession(uid) {
  const id = randomBytes(32).toString("base64url");
  await sess().setJSON(sha(id), { uid, exp: Date.now() + TTL });
  return id;
}
export const cookie = (id, age = TTL / 1000) => `__Host-ta=${id}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
export async function getSession(req) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)__Host-ta=([\w-]{43})/);
  if (!m) return null;
  const key = sha(m[1]), s = await sess().get(key, { type: "json" });
  if (!s || s.exp < Date.now()) return null;
  return { ...s, key };
}
export const noAuth = () => json({ error: "Please sign in" }, 440);   // 440 so the app can tell it apart from TomTom's 401
export function sameOrigin(req) {
  const o = req.headers.get("origin");
  try { return !!o && new URL(o).host === new URL(req.url).host; } catch { return false; }
}
export async function tooMany(kind, id, max, win) {
  const r = await lim().get(sha(kind + id), { type: "json" });
  return !!r && r.t > Date.now() - win && r.n >= max;
}
export async function hit(kind, id, win) {
  const k = sha(kind + id), r = await lim().get(k, { type: "json" });
  await lim().setJSON(k, r && r.t > Date.now() - win ? { n: r.n + 1, t: r.t } : { n: 1, t: Date.now() });
}
export const unhit = (kind, id) => lim().delete(sha(kind + id));

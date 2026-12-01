import { createPublicKey, createVerify } from "node:crypto";
import { users, sess, json, hashPw, checkPw, newSession, cookie, getSession, sameOrigin, tooMany, hit, unhit, sha } from "./_lib.mjs";
const COMMON = ["password","12345678","123456789","1234567890","qwertyuiop","iloveyou1","password1","welcome123","admin12345","letmein123","india12345","hyderabad1"];
let jwks = { t: 0, k: [] };
async function gkeys() {
  if (Date.now() - jwks.t > 36e5) { const r = await fetch("https://www.googleapis.com/oauth2/v3/certs", { signal: AbortSignal.timeout(5000) }); if (!r.ok) throw 0; jwks = { t: Date.now(), k: (await r.json()).keys }; }
  return jwks.k;
}
// Verifies Google's signed ID token: signature, issuer, audience (your client ID), expiry and verified email.
async function verifyGoogle(tok, aud) {
  const p = String(tok).split("."); if (p.length !== 3) return null;
  const h = JSON.parse(Buffer.from(p[0], "base64url")), c = JSON.parse(Buffer.from(p[1], "base64url"));
  if (h.alg !== "RS256") return null;
  const jwk = (await gkeys()).find((k) => k.kid === h.kid); if (!jwk) return null;
  const ok = createVerify("RSA-SHA256").update(p[0] + "." + p[1]).verify(createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(p[2], "base64url"));
  if (!ok || !["accounts.google.com", "https://accounts.google.com"].includes(c.iss) || c.aud !== aud || !(c.exp * 1000 > Date.now()) || !(c.email_verified === true || c.email_verified === "true") || !c.email) return null;
  return c;
}
const H = 3600e3, MIN15 = 900e3;

export default async (req, ctx) => {
  const a = new URL(req.url).pathname.split("/").pop(), ip = ctx.ip || "x";
  if (a === "config" && req.method === "GET") return json({ google: Netlify.env.get("GOOGLE_CLIENT_ID") || "" });
  if (a === "me" && req.method === "GET") {
    const s = await getSession(req); if (!s) return json({ error: "auth" }, 401);
    const u = await users().get(s.uid, { type: "json" }); if (!u) return json({ error: "auth" }, 401);
    return json({ email: u.email, name: u.name });
  }
  if (req.method !== "POST" || !sameOrigin(req)) return json({ error: "Bad request" }, 400);
  const raw = await req.text(); if (raw.length > 6000) return json({ error: "Bad request" }, 413);
  let b; try { b = JSON.parse(raw); } catch { return json({ error: "Bad request" }, 400); }

  if (a === "logout") {
    const s = await getSession(req); if (s) await sess().delete(s.key);
    return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
  }
  if (a === "google") {
    const cid = Netlify.env.get("GOOGLE_CLIENT_ID");
    if (!cid) return json({ error: "Google sign-in is not set up." }, 503);
    if (await tooMany("google", ip, 30, H)) return json({ error: "Too many attempts. Try again later." }, 429);
    await hit("google", ip, H);
    let c; try { c = await verifyGoogle(b.credential, cid); } catch { c = null; }
    if (!c) return json({ error: "Google sign-in failed. Try again." }, 401);
    const email = String(c.email).toLowerCase(), uid = sha(email);
    let u = await users().get(uid, { type: "json" });
    if (!u) { u = { email, name: String(c.name || email.split("@")[0]).slice(0, 60), pw: null, google: true, created: Date.now() }; await users().setJSON(uid, u); }
    return json({ email: u.email, name: u.name }, 200, { "set-cookie": cookie(await newSession(uid)) });
  }
  const email = String(b.email || "").trim().toLowerCase(), pw = String(b.password || "");
  if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(email) || pw.length > 128) return json({ error: "Enter a valid email and password." }, 400);
  const uid = sha(email);

  if (a === "signup") {
    const name = String(b.name || "").trim().slice(0, 60) || email.split("@")[0];
    if (await tooMany("signup", ip, 8, H)) return json({ error: "Too many sign-ups. Try again later." }, 429);
    if (pw.length < 10 || COMMON.includes(pw.toLowerCase()) || pw.toLowerCase() === email) return json({ error: "Use a password of at least 10 characters that is not common." }, 400);
    await hit("signup", ip, H);
    if (await users().get(uid, { type: "json" })) return json({ error: "That email already has an account. Try signing in." }, 409);
    await users().setJSON(uid, { email, name, pw: await hashPw(pw), created: Date.now() });
    return json({ email, name }, 200, { "set-cookie": cookie(await newSession(uid)) });
  }
  if (a === "login") {
    const k = ip + "|" + email;
    if (await tooMany("login", k, 5, MIN15)) return json({ error: "Too many attempts. Wait 15 minutes and try again." }, 429);
    const u = await users().get(uid, { type: "json" });
    const ok = await checkPw(pw, u && u.pw);
    if (!u || !ok) { await hit("login", k, MIN15); return json({ error: "Wrong email or password." }, 401); }
    await unhit("login", k);
    return json({ email: u.email, name: u.name }, 200, { "set-cookie": cookie(await newSession(uid)) });
  }
  return json({ error: "Not found" }, 404);
};
export const config = { path: "/api/auth/*" };

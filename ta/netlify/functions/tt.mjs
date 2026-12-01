// Server-side proxy: your TomTom key never reaches the browser, and only signed-in users can use it.
import { getSession, noAuth } from "./_lib.mjs";
const seen = new Map();
const ALLOW = [/^search\/2\//, /^routing\/1\//, /^traffic\/services\/5\//];

export default async (req) => {
  const ses = await getSession(req);
  if (!ses) return noAuth();
  const w = Math.floor(Date.now() / 6e4), c = seen.get(ses.uid);   // best-effort 150 requests/min per user
  if (c && c.w === w && ++c.n > 150) return new Response("Slow down", { status: 429 });
  if (!c || c.w !== w) seen.set(ses.uid, { w, n: 1 });
  const u = new URL(req.url);
  const key = Netlify.env.get("TOMTOM_KEY");
  if (!key) return new Response("TOMTOM_KEY is not set in Netlify", { status: 500 });
  const p = u.searchParams.get("p") || "";
  const t = new URL("https://api.tomtom.com/" + p);
  if (t.host !== "api.tomtom.com" || !ALLOW.some((r) => r.test(t.pathname.slice(1)))) {
    return new Response("Blocked", { status: 403 });
  }
  u.searchParams.delete("p");
  u.searchParams.forEach((v, k) => t.searchParams.set(k, v));
  t.searchParams.set("key", key);
  const r = await fetch(t);
  return new Response(r.body, {
    status: r.status,
    headers: { "content-type": r.headers.get("content-type") || "application/json", "cache-control": "no-store" },
  });
};
export const config = { path: "/api/tt" };

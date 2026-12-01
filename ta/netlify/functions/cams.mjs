// Camera API (signed-in users only).
// GET  /api/cams?bbox=west,south,east,north -> [[lat, lon, limit, type, source]]  type: 0 speed, 1 red light, 2 other enforcement
//      Live OpenStreetMap data (cached 24h) merged with community reports.
// POST /api/cams {lat, lon, type, limit}    -> add or confirm a community report
import { getStore } from "@netlify/blobs";
import { getSession, noAuth, json, sameOrigin, tooMany, hit, sha } from "./_lib.mjs";
const kind = (t = {}) => (t.highway === "speed_camera" || /maxspeed|average_speed/.test(t.enforcement || "") ? 0 : t.enforcement === "traffic_signals" ? 1 : 2);
const r5 = (n) => Math.round(n * 1e5) / 1e5;

export default async (req) => {
  const ses = await getSession(req); if (!ses) return noAuth();
  const rep = getStore({ name: "camreports", consistency: "strong" });
  if (req.method === "POST") {
    if (!sameOrigin(req)) return json({ error: "Bad request" }, 400);
    let b; try { b = JSON.parse((await req.text()).slice(0, 500)); } catch { return json({ error: "Bad request" }, 400); }
    const lat = +b.lat, lon = +b.lon, type = [0, 1, 2].includes(+b.type) ? +b.type : 0, lim = Math.min(Math.max(parseInt(b.limit) || 0, 0), 200);
    if (!(lat > 6 && lat < 38 && lon > 68 && lon < 98)) return json({ error: "Location must be in India" }, 400);
    if (await tooMany("rep", ses.uid, 10, 36e5)) return json({ error: "Report limit reached. Try later." }, 429);
    await hit("rep", ses.uid, 36e5);
    const all = (await rep.get("all", { type: "json" })) || [], near = all.find((c) => Math.abs(c.lat - lat) < 4e-4 && Math.abs(c.lon - lon) < 4e-4);
    if (near) { near.by = [...new Set([...(near.by || []), sha(ses.uid).slice(0, 8)])]; }
    else all.push({ lat: r5(lat), lon: r5(lon), type, limit: lim, by: [sha(ses.uid).slice(0, 8)], t: Date.now() });
    await rep.setJSON("all", all.slice(-5000));
    return json({ ok: true });
  }
  const bb = (new URL(req.url).searchParams.get("bbox") || "").split(",").map(Number);
  if (bb.length !== 4 || bb.some((n) => !isFinite(n)) || bb[2] - bb[0] > 0.6 || bb[3] - bb[1] > 0.6) return json({ error: "Bad bbox" }, 400);
  const [w, s, e, n] = bb, out = [];
  const ck = "c" + bb.map((v) => v.toFixed(2)).join("_"), cache = getStore({ name: "camcache", consistency: "strong" });
  let live = await cache.get(ck, { type: "json" });
  if (!live || live.t < Date.now() - 864e5) {
    try {
      const q = `[out:json][timeout:8];(node["highway"="speed_camera"](${s},${w},${n},${e});node["enforcement"](${s},${w},${n},${e}););out;`;
      const r = await fetch("https://overpass-api.de/api/interpreter", { method: "POST", body: new URLSearchParams({ data: q }), signal: AbortSignal.timeout(9000) });
      if (!r.ok) throw 0;
      live = { t: Date.now(), v: ((await r.json()).elements || []).map((x) => [r5(x.lat), r5(x.lon), parseInt(x.tags?.maxspeed) || 0, kind(x.tags), "osm"]) };
      await cache.setJSON(ck, live);
    } catch { live = live || { v: [] }; }
  }
  out.push(...live.v);
  for (const c of (await rep.get("all", { type: "json" })) || [])
    if (c.lat >= s && c.lat <= n && c.lon >= w && c.lon <= e) out.push([c.lat, c.lon, c.limit, c.type, "user"]);
  return json(out, 200, { "cache-control": "private, max-age=300" });
};
export const config = { path: "/api/cams" };

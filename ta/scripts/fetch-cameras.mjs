// Downloads speed-camera points from OpenStreetMap (Overpass) into public/cameras.json.
// Runs on every Netlify build. If the download fails, the existing file is kept.
// Region: set CAM_AREA to an ISO code, e.g. IN-TG (Telangana, default), IN-AP, IN-KA, or IN (all India).
import { writeFileSync, readFileSync, existsSync } from "node:fs";

const area = process.env.CAM_AREA || "IN-TG";
const sel = area.includes("-") ? `["ISO3166-2"="${area}"]` : `["ISO3166-1"="${area}"]`;
const q = `[out:json][timeout:180];area${sel}[boundary=administrative]->.a;` +
  `(node["highway"="speed_camera"](area.a);node["enforcement"](area.a););out;`;
const hosts = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const out = new URL("../public/cameras.json", import.meta.url);

for (const h of hosts) {
  try {
    const r = await fetch(h, { method: "POST", body: new URLSearchParams({ data: q }) });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    const list = (j.elements || []).map((e) => {
      const m = parseInt(e.tags?.maxspeed, 10);
      const t = e.tags || {}, k = t.highway === "speed_camera" || /maxspeed|average_speed/.test(t.enforcement || "") ? 0 : t.enforcement === "traffic_signals" ? 1 : 2;
      return [Math.round(e.lat * 1e5) / 1e5, Math.round(e.lon * 1e5) / 1e5, Number.isFinite(m) ? m : 0, k];
    });
    writeFileSync(out, JSON.stringify(list));
    console.log(`Speed cameras saved: ${list.length} (${area})`);
    process.exit(0);
  } catch (e) {
    console.warn("Overpass failed on", h, e.message);
  }
}
console.warn("Keeping existing cameras.json" + (existsSync(out) ? ` (${JSON.parse(readFileSync(out, "utf8")).length} entries)` : ""));

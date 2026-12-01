import { getSession, noAuth } from "./_lib.mjs";
// Map tiles are loaded by the browser, so they use a separate key restricted to your domain.
export default async (req) => {
  if (!(await getSession(req))) return noAuth();
  const tileKey = Netlify.env.get("TOMTOM_TILE_KEY") || "";
  return new Response(JSON.stringify({ tileKey }), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
};
export const config = { path: "/api/cfg" };

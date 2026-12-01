# Traffic Ahead (Telangana and India)

Live routes, traffic, incidents and spoken turn-by-turn directions using TomTom.
Your main API key stays on the server. It is never sent to the browser.

## Files
- `public/index.html` the app (installable on a phone as a PWA)
- `public/manifest.json`, `public/sw.js`, `public/icon-*.png` make it installable
- `netlify/functions/tt.mjs` server proxy for Search, Routing and Incidents (adds your key)
- `netlify/functions/cfg.mjs` gives the browser the map-tile key
- `netlify.toml` Netlify settings

## Keys (create two in the TomTom dashboard)
1. `TOMTOM_KEY` for Search, Routing and Traffic Incidents. Server only.
2. `TOMTOM_TILE_KEY` for Map Display and Traffic Flow tiles only.
   Visible in the browser, so restrict it to your Netlify domain.

## Accounts and security
- Sign up and sign in at the first screen. Passwords are hashed with scrypt (unique salt) on the server and never stored on the device.
- Sessions are random IDs in an HttpOnly, Secure, SameSite=Strict cookie. Logout deletes the session on the server.
- 5 wrong passwords lock that email and IP for 15 minutes. Sign-ups are rate limited. Same error for unknown email and wrong password.
- `/api/tt`, `/api/cfg` and `/api/cams` need a signed-in session, so strangers cannot use your TomTom quota.
- Users and sessions are stored in Netlify Blobs (no database to set up). `package.json` installs `@netlify/blobs`.
- Security headers and a strict Content Security Policy are set in `netlify.toml`.

## Google sign-in
1. Google Cloud Console > APIs & Services > Credentials > Create credentials > OAuth client ID > Web application.
2. Under Authorized JavaScript origins add your Netlify address (and `http://localhost:8888` for local tests). No redirect URI is needed.
3. `netlify env:set GOOGLE_CLIENT_ID "xxxx.apps.googleusercontent.com"` then redeploy.
The server checks Google's signature, your client ID, expiry and verified email before signing anyone in. The same email always opens the same account.

## Camera API
`GET /api/cams?bbox=west,south,east,north` returns `[lat, lon, limit, type, source]` (type 0 speed, 1 red light, 2 other). It merges live OpenStreetMap data with camera reports from drivers (`POST /api/cams`). The app loads cameras along your route when online and keeps them for offline alerts.

## Deploy (functions need CLI or Git, not drag and drop)
Option A, Netlify CLI:
    npm i -g netlify-cli
    netlify login
    netlify init            # create a new site
    netlify env:set TOMTOM_KEY "your-server-key"
    netlify env:set TOMTOM_TILE_KEY "your-tile-key"
    netlify deploy --prod

Option B, Git: push this folder to GitHub, import it in Netlify, then add
both variables under Site configuration > Environment variables and redeploy.

## Use on a phone
Open your Netlify address in Chrome, then menu > Add to Home screen.
Voice and location need HTTPS, which Netlify provides.

## Speed cameras and offline use
- Camera points come from OpenStreetMap. `scripts/fetch-cameras.mjs` runs on every
  Netlify build and writes `public/cameras.json` (Telangana by default; change
  `CAM_AREA` in `netlify.toml`, e.g. `IN` for all India). OSM coverage in India is
  incomplete, so some cameras will be missing.
- During navigation the app warns by voice and on screen about cameras ahead on your route.
- Offline: after one online visit the app opens without internet. "Resume last route"
  reloads your last route with its directions, and GPS, voice and camera alerts keep working.
  Map pictures, live traffic and new searches still need internet.

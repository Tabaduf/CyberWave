# CyberWave - Cyberdeck Music Library
An ad-free, cyberdeck-inspired music library and audio queue manager for offline-first listening.
Organizes audio tracks by format and genre with a terminal aesthetic.

## Data model

| Field | Type | Notes |
| :--- | :--- | :--- |
| title | text | required, max 100 chars (Artist - Track title) |
| played | boolean | toggled from the list, default false |
| format | fixed values | FLAC, MP3, Synth |
| genre | relation | Synthwave, Dark Ambient, Cyberpunk (from week 10) |
| user | relation | owner of the deck terminal (from week 11) |

Sample data used across all stages:
1. Master Boot Record - CHKDSK, active, FLAC
2. Perturbator - Future Club, done, MP3
3. Keygen Church - Tenebre Rosso Sangue, active, Synth

## AI usage

| Tool | Used for |
| :--- | :--- |
| Gemini | Brainstorming app concept, defining data model schema, Stage 1 HTML/CSS structure |

Details per stage: see the ai-log/ folder.

## How to run
Needs only Docker Desktop (running); Node.js is not needed (Stage 12).
```
cp .env.example .env          # once; then change the passwords and JWT_SECRET
docker compose up --build     # MariaDB + API + the built app (nginx)
```
App: http://localhost:8080 · API: http://localhost:3001. Demo accounts (password `parola123`):
`ana@cyberwave.local` and `bogdan@cyberwave.local`; or press "continue as visitor".
`docker compose down` stops everything and keeps the data; `docker compose down -v` also deletes the
database, so `database/schema.sql` runs again on the next start. If port 8080 or 3001 is taken,
change `FRONTEND_PORT` / `BACKEND_PORT` in `.env`.

**Development** (instant reload, needs Node.js): the database stays in Docker, the API and the app
run with `npm run dev`.
```
cp docker-compose.override.example.yml docker-compose.override.yml   # once: publishes the DB port
docker compose up -d db                      # only the database (DB_PORT from .env, default 3306)
cd backend && cp .env.example .env           # once; same DB_* values as the root .env, + JWT_SECRET
npm install && npm run dev                   # terminal 1, API on port 3001
cd frontend && npm install && npm run dev    # terminal 2, app on http://localhost:5173
```
If port 3306 is taken by another MariaDB / MySQL, set another `DB_PORT` (e.g. 3307) in the root
`.env` and in `backend/.env`. Do not run the `backend` container at the same time (both use 3001).

## Stage 8: routing and detail page
Four pages behind React Router, inside one shared `Layout` (header with `NavLink`s, footer,
the bottom player bar and the game):
- `/` - the list page (`PiesePage`): form, turntable player and the tabs;
- `/piese/:id` - the detail page (`PiesaDetaliuPage`), route built from `resource` in `tw.json`.
  It reads the id with `useParams`, asks the server for exactly that track (`fetchPiesa`) and
  shows what doesn't fit on the card: big cover, artist / track, duration, liked, playlists,
  plus "play on deck" and links to the previous / next track. Tracks from the RANDOM tab live
  at `/sugestii` on the server, so their link adds `?sursa=sugestii`. A missing id (`/piese/999`)
  shows an error message and a way back;
- `/despre` - the about page;
- `*` - the app's 404 page.

The app state (data, player, music, game) moved from `App.jsx` into `hooks/useCyberwave.js`,
called once in `Layout`, so the music keeps playing while you navigate. Pages read it with
`useOutletContext()`. Component styles moved to CSS Modules (`*.module.css` next to each
component); `index.css` keeps only the color variables, genre palettes and shared classes.
Fixed values moved to `constants.js`.

## Stage 9: own backend
*(Stage 10 replaced the in-memory data: `date.js` and `colectie.js` are gone, see the Stage 10
section. The links in the Stage 9 checklist point to the files as they were in the "etapa 9" commit.)*

json-server is gone. The API is an Express server in `backend/`, with REST routes, server side
validation and CORS. Data is still kept in memory and resets on restart (the starting data, taken
from the old `db.json`, lives in `backend/src/date.js`).

```
backend/
  .env.example         PORT, CORS_ORIGIN
  package.json         "type": "module", scripts start / dev
  src/
    server.js          starts the server (app.listen)
    app.js             cors(), express.json(), /health, routes, 404, error handler
    validation.js      valideazaPiesa, valideazaPlaylist, parseId (field whitelist)
    date.js            starting data (in memory)
    routes/
      colectie.js      the five REST routes, shared by the three resources
      piese.js         /piese        (resource from tw.json)
      sugestii.js      /sugestii     (the RANDOM tab)
      playlisturi.js   /playlisturi
```

The frontend kept the same addresses, so only `request()` in `api.js` changed: it now reads the
`{ error: "..." }` message sent by the server (e.g. `/piese/999` shows "Piesa nu există").

Validation for a track: `titlu` required, max 100 characters; `format` one of `flac`, `mp3`,
`synth`; `gen` one of the 8 genres in `constants.js`; `bpm` whole number 40-220; `durata` whole
number 1-3600; `redata` / `liked` true or false (default false); `cover` null or a path.
Missing `format` / `gen` / `bpm` / `durata` get the same defaults as the form. Any other field
(`id`, `user_id`...) is ignored. PATCH checks only the fields it receives.

## Stage 10: MariaDB and full CRUD
MariaDB runs in Docker. Data lives in four tables, with foreign keys, parameterized queries and a
JOIN that brings the genre name with every track. Editing and deleting are done on the detail page.

```
docker-compose.yml     mariadb:11.4, volume db_data, schema.sql, healthcheck
.env.example           DB_ROOT_PASSWORD, DB_NAME, DB_USER, DB_PASSWORD, DB_PORT
database/schema.sql    tables + test data (runs only on an empty volume)
backend/
  .env.example         PORT, CORS_ORIGIN, DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME
  src/
    db.js              mysql2 connection pool
    server.js          loads .env (dotenv), checks the DB with SELECT 1, then listens
    app.js             routes + DB errors turned into 400 (unknown genre, duplicate name)
    validation.js      field whitelist; gen_id instead of the genre name
    routes/
      piese.js         /piese (sursa = 'coada'); SELECT_PIESA with LEFT JOIN genuri
      sugestii.js      /sugestii (same table, sursa = 'random')
      playlisturi.js   /playlisturi
      genuri.js        GET /genuri (categories in tw.json)
```

**Schema** (`database/schema.sql`):

| Table | Columns | Keys |
| :--- | :--- | :--- |
| `users` | id, nume, email (UNIQUE), parola_hash, created_at | demo user 1; login comes in Stage 11 |
| `genuri` | id, nume (UNIQUE) | the 8 genres from `constants.js` |
| `piese` | id, user_id, gen_id, sursa ENUM('coada','random'), titlu VARCHAR(100), redata BOOLEAN, format ENUM('flac','mp3','synth'), bpm, durata, liked BOOLEAN, cover, created_at | user_id -> users ON DELETE CASCADE, gen_id -> genuri ON DELETE SET NULL |
| `playlisturi` | id, user_id, gen_id, nume, piese_ids JSON, created_at | same two foreign keys; UNIQUE (user_id, nume) |

- The queue and the RANDOM tab are the same kind of thing, so they share the `piese` table; the
  `sursa` column tells them apart, and the API addresses stayed the same.
- `piese_ids` is a JSON list, not a link table, because a playlist may also hold tracks generated
  in FOR_YOU, which are not in the database.
- The API returns both `gen_id` and `gen` (the name, through `LEFT JOIN genuri`), so the colors and
  filters that use `piesa.gen` did not change. A track without a genre (`gen_id` NULL, test track 6)
  stays in the list thanks to the LEFT JOIN and is shown as `UNKNOWN`.
- Every query uses `?` placeholders. In UPDATE, the column names come only from the keys accepted
  by the validation, never from the request.

**Frontend:** `PiesaForm` is reused for adding and editing (`initial`, `onSubmit`, `submitLabel`,
`resetDupaSalvare`, `arataStatus`); the genre select (`form-gen_id`) is filled from `GET /genuri`,
and the `form-redata` checkbox shows only when editing. The detail page has `✎ EDIT`
(`detail-edit`) and `✖ DELETE` (`detail-delete`, with confirmation, then back to `/`).

### Testing with curl (Git Bash)
Since Stage 11 every one of these routes needs a token: first run the `TOKEN=...` line from the
Stage 11 section, then add `-H "Authorization: Bearer $TOKEN"` to each command (the ids are
Ana's; on a fresh database the next new id is 314, not 108, or higher if you registered an
account first, because a new account gets 3 RANDOM suggestions).
```
curl -s -w ' -> %{http_code}\n' http://localhost:3001/genuri
curl -s -w ' -> %{http_code}\n' http://localhost:3001/piese
curl -s -w ' -> %{http_code}\n' -X POST http://localhost:3001/piese \
  -H "Content-Type: application/json" \
  -d '{"titlu":"Din curl","redata":false,"format":"flac","gen_id":2,"bpm":128}'
curl -s -w ' -> %{http_code}\n' -X PATCH http://localhost:3001/piese/108 \
  -H "Content-Type: application/json" -d '{"redata":true}'
curl -s -w ' -> %{http_code}\n' -X DELETE http://localhost:3001/piese/108
curl -s -w ' -> %{http_code}\n' http://localhost:3001/piese/108
curl -s -w ' -> %{http_code}\n' -X POST http://localhost:3001/piese \
  -H "Content-Type: application/json" -d '{"titlu":""}'
curl -s -w ' -> %{http_code}\n' -X POST http://localhost:3001/piese \
  -H "Content-Type: application/json" -d '{"titlu":"Lab","gen_id":99}'
curl -s -w ' -> %{http_code}\n' -X POST http://localhost:3001/piese \
  -H "Content-Type: application/json" -d "{\"titlu\":\"x'); DROP TABLE piese; --\"}"
curl -s -w ' -> %{http_code}\n' "http://localhost:3001/piese/1%20OR%201=1"
```
Expected codes: 200, 200, 201 (id 108 on a fresh database), 200, 204, 404, 400
(`titlu este obligatoriu`), 400 (`Genul nu există`), 201 (the title is saved as plain text),
400 (`Id invalid`).

Check the data straight in the database (the password is the one from `.env`):
```
docker compose exec db mariadb -u cyberwave -p cyberwave -t -e "SELECT p.id, p.titlu, p.redata, g.nume AS gen FROM piese p LEFT JOIN genuri g ON g.id = p.gen_id"
```

## Stage 11: authentication with JWT
Every user has their own tracks, RANDOM tab and playlists. Passwords are hashed with bcrypt, the
session is a signed JWT, and **every** data route is protected by a middleware. On top of the
guide: a visitor role (read-only preview), optional two-factor login (TOTP, QR code for Google /
Microsoft Authenticator) and a log of login attempts.

```
database/schema.sql          6 tables: roluri, users, genuri, piese, playlisturi, autentificari
backend/
  .env.example               + JWT_SECRET (min. 32 chars), JWT_EXPIRES_IN=2h
  src/
    server.js                refuses to start without JWT_SECRET (>= 32 chars)
    app.js                   cors credentials; /auth public; requireAuth on all data routes
    middleware/auth.js       requireAuth, blocheazaVizitator, signing / verifying the JWT, cookie
    routes/auth.js           register, login, login/2fa, vizitator, logout, me, 2FA, login log
    totp.js                  TOTP codes (RFC 6238) with node:crypto
    routes/piese.js ...      every query has user_id = req.user.id (DEMO_USER_ID removed)
frontend/src/
  auth/AuthContext.jsx       the session: user, login, register, logout, 401 -> logged out
  auth/ProtectedRoute.jsx    private routes; without a session -> /login
  pages/LoginPage.jsx        email + password, 2FA code step, "continue as visitor"
  pages/RegisterPage.jsx     new account (name, email, password + confirmation)
  pages/ContPage.jsx         /cont: account data, enable / disable 2FA (QR), last logins
  pages/AuthForm.module.css  styles for the three pages
```

**API**

| Route | Access | Answer |
| :--- | :--- | :--- |
| `POST /auth/register` `{nume, email, parola}` | public | 201 `{token, user}`; 400 invalid data; 409 email already used |
| `POST /auth/login` `{email, parola}` | public | 200 `{token, user}`; 401 "Email sau parolă greșită" (same text for unknown email and wrong password); 429 after 10 wrong tries in 15 min |
| `POST /auth/login/2fa` `{tokenTemporar, cod}` | public | only for accounts with 2FA on: 200 `{token, user}` / 401 |
| `POST /auth/vizitator` | public | 200 `{token, user}` with role `vizitator` |
| `POST /auth/logout` | public | 204, deletes the cookie |
| `GET /auth/me` | token | 200 `{id, nume, email, rol, totp_activ}` / 401 |
| `GET /auth/autentificari` | token | the last 10 logins of my account |
| `POST /auth/2fa/setup`, `/activeaza`, `/dezactiveaza` | token, role utilizator | QR + secret; enable / disable with a valid code |
| `/piese`, `/sugestii`, `/playlisturi`, `/genuri` | token | 401 without / with a bad token; visitor: GET only, 403 on writes |

**How it works**
- **Passwords:** `bcrypt.hash(parola, 10)` -> hashes that start with `$2b$10$`; the plain password is
  never stored or sent back. bcrypt is slow on purpose and salts every hash; SHA-256 / MD5 are not
  used because they are fast, so a stolen hash could be brute-forced quickly. Unknown emails still
  run one `bcrypt.compare` (against a dummy hash), so the response time does not reveal which
  emails exist.
- **Digital signature (JWT):** the token is signed with HMAC-SHA256 (`HS256`) and `JWT_SECRET`, which
  only the server knows. The payload (`sub` = user id, `rol`, `exp`) can be read, but changing it
  breaks the signature, so `jwt.verify` rejects it (tested: a changed `sub` and `alg: none` both
  give 401). The algorithm is pinned to HS256.
- **Not in localStorage:** the server puts the token in an `httpOnly`, `SameSite=Lax` cookie
  (`cw_token`). Page JavaScript cannot read it, so an XSS script cannot steal it; the browser sends
  it by itself (`credentials: "include"` in `api.js`, `credentials: true` in CORS). The React app
  keeps only the public `user` object. For curl and tests the same token also works as
  `Authorization: Bearer <token>` (that is why it is also in the JSON answer).
- **Every route protected:** `requireAuth` reads the token (header or cookie), verifies it and sets
  `req.user`. The routes only use `req.user.id`, never an id sent by the client, so another user's
  track returns 404 on GET, PATCH and DELETE, the same as one that does not exist.
- **User vs visitor:** the `roluri` table has `utilizator` and `vizitator`. "Continue as visitor"
  opens a session on a shared demo account; `blocheazaVizitator` answers 403 to any POST / PATCH /
  DELETE, and the UI hides the form and edit / delete buttons and shows "PREVIEW MODE".
- **2FA (optional):** on `/cont` the server makes a random secret and a QR code
  (`otpauth://totp/...`). After scanning it with Google or Microsoft Authenticator, the first
  correct 6-digit code turns 2FA on. From then on the password alone gives only a 5-minute
  temporary token, which opens no route except `/auth/login/2fa`.
- **Session in the browser:** on load, `AuthContext` asks `GET /auth/me`, so a page reload keeps you
  logged in while the cookie is valid. Any 401 from the API (expired token) logs you out and sends
  you to `/login`; after logging in you go back to the page you wanted. `Layout` has
  `key={user.id}`, so when someone else logs in nothing from the previous account stays on screen.
- **Separate data:** Ana has the tracks from the earlier stages, Bogdan has his own (ids 201-213),
  and a new account starts with an empty queue and 3 RANDOM suggestions copied from the demo catalog.

### Testing with curl (Git Bash)
```
B=http://localhost:3001
curl -s -w ' -> %{http_code}\n' $B/piese
curl -s -w ' -> %{http_code}\n' $B/piese -H "Authorization: Bearer abc.def.ghi"
curl -s -w ' -> %{http_code}\n' -X POST $B/auth/register -H "Content-Type: application/json" \
  -d '{"nume":"Test","email":"test@x.ro","parola":"parola123"}'
curl -s -w ' -> %{http_code}\n' -X POST $B/auth/register -H "Content-Type: application/json" \
  -d '{"nume":"Test","email":"test@x.ro","parola":"parola123"}'
curl -s -w ' -> %{http_code}\n' -X POST $B/auth/login -H "Content-Type: application/json" \
  -d '{"email":"ana@cyberwave.local","parola":"gresita"}'
curl -s -w ' -> %{http_code}\n' -X POST $B/auth/login -H "Content-Type: application/json" \
  -d '{"email":"nimeni@x.ro","parola":"parola123"}'
TOKEN=$(curl -s -X POST $B/auth/login -H "Content-Type: application/json" \
  -d '{"email":"ana@cyberwave.local","parola":"parola123"}' | sed 's/.*"token":"\([^"]*\)".*/\1/')
curl -s -w ' -> %{http_code}\n' $B/auth/me -H "Authorization: Bearer $TOKEN"
curl -s -w ' -> %{http_code}\n' $B/piese/201 -H "Authorization: Bearer $TOKEN"
curl -s -w ' -> %{http_code}\n' -X PATCH $B/piese/201 -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"titlu":"HACK"}'
curl -s -w ' -> %{http_code}\n' -X DELETE $B/piese/201 -H "Authorization: Bearer $TOKEN"
```
Expected: 401, 401, 201, 409, 401, 401 (the same message twice), 200 (Ana, without the hash),
then 404, 404, 404 (track 201 is Bogdan's). Passwords in the database:
```
docker compose exec db mariadb -u cyberwave -p cyberwave -t -e "SELECT id, email, LEFT(parola_hash, 7) AS hash FROM users"
```

## Stage 12: Docker Compose
The whole app runs with one command: nginx serves the built frontend, Node runs the API, MariaDB
keeps the data. No Node.js and no extra setup on the computer, only Docker.

    cp .env.example .env
    docker compose up --build

App: http://localhost:8080 · API: http://localhost:3001

```
docker-compose.yml                  3 services: db, backend, frontend; volume db_data
.env.example                        DB_*, JWT_SECRET (>= 32 chars), JWT_EXPIRES_IN, FRONTEND_PORT, BACKEND_PORT
docker-compose.override.example.yml dev only: publishes the DB port for npm run dev (the copy is gitignored)
backend/
  Dockerfile                        node:22-alpine, npm ci --omit=dev, runs as user node
  .dockerignore                     node_modules, .env, .git
  src/server.js                     retries the DB connection (10 x 3 s) before listening
frontend/
  Dockerfile                        2 steps: Node builds dist/, nginx:1.27-alpine serves it (no Node inside)
  nginx.conf                        try_files -> index.html (React Router), long cache for /assets/
  .dockerignore                     node_modules, dist, .env, .git
```

**How the services talk** (the compose network):

| Who | Calls | Address | Why |
| :--- | :--- | :--- | :--- |
| browser (on the computer) | frontend | `http://localhost:8080` | published port `8080:80` |
| browser (React code) | backend | `http://localhost:3001` | the React code runs in the browser, not in a container, so `VITE_API_URL` is the address seen from the computer, never `http://backend:3001` |
| backend container | db | `db:3306` | inside the compose network the service name is the address; the DB port is not published at all |

- `VITE_API_URL` is written into the JavaScript files by `npm run build`, so it is a build argument
  (`args` in compose, `ARG` in the Dockerfile), not a variable given when the container starts.
- `CORS_ORIGIN` is `http://localhost:${FRONTEND_PORT}`: the page now comes from nginx on 8080, not
  from Vite on 5173. With `credentials: true` (Stage 11) the browser still sends the httpOnly cookie,
  because `localhost:8080` and `localhost:3001` are the same site (the port does not count).
- The cookie's `Secure` flag no longer depends on `NODE_ENV`: the image sets `NODE_ENV=production`
  but runs on plain `http://localhost`, where a `Secure` cookie could be dropped by the browser.
  It is turned on only with `COOKIE_SECURE=true`, for an HTTPS deployment.
- Required secrets use `${VAR:?message}`: with a `.env` from Stage 10 (no `JWT_SECRET`),
  `docker compose up` stops with `required variable JWT_SECRET is missing a value: seteaza JWT_SECRET in .env`.
- Start order: `backend` waits for `db` to be **healthy** (the healthcheck from Stage 10), and the
  server still retries the connection, so a slow first start does not crash it.
- `try_files $uri $uri/ /index.html`: a refresh on `/piese/1` gets `index.html` and React Router draws
  the detail page; an unknown address like `/ceva` shows the app's own 404 page, not nginx's.
- The `.env.example` values start the app as they are (the checker copies the file), but they are
  public: in `.env` put real passwords and a generated `JWT_SECRET`.

Checked on a copy of only the files that go to GitHub (no `.env`, `node_modules`, `dist`, new
database volume): `cp .env.example .env`, `docker compose up --build -d` -> the three services up,
login from the UI and the whole Stage 11 flow work on the nginx app, a reload on `/piese/1` shows
the detail page, a track added before `docker compose down` + `up -d` is still there. The backend
image runs as `node`; the frontend image is ~74 MB and has no Node.

| Command | What it does |
| :--- | :--- |
| `docker compose up --build` | builds the images and starts everything |
| `docker compose up -d` | starts in the background, without rebuilding |
| `docker compose ps` | state of the three services |
| `docker compose logs -f backend` | follow what the backend writes |
| `docker compose down` | stops everything, keeps the data |
| `docker compose down -v` | stops and deletes the database (schema.sql runs again) |

## Extra: TRENDING (suggested by the professor)
A charts page like Spotify Charts, at `/trending` (link "▲ TRENDING" in the menu): simulated
listeners from 12 countries in 5 regions play a public catalog, and the real plays of the
accounts are added on top.

- **4 charts**, as sub-tabs: tracks, public playlists, artists, genres. Filters: region ->
  country, genre, period (24 hours / 7 days / all time). The filters live in the address
  (`/trending?tab=artisti&tara=RO&perioada=24h`), so a reload or a shared link shows the same chart.
- **▲▼ / NEW**: each place is compared with the previous period of the same length.
- **Bars** in the genre's color, and a **map of the regions** (SVG) on the genres tab: every region
  and country has the color of its dominant genre; a click sets the filter.
- **Actions on a track**: ▶ play on the deck, ♥ (also shows in LIKED_SONGS), + QUEUE (a copy in
  your queue, linked to the original), and a detail page `/trending/piese/:id` with the place in
  every region, plays per country, the public playlists that contain it and your own plays.
- **Real plays count**: after 30 s of listening (or the whole track, if shorter), once per 10 minutes
  for the same track and account; the server checks both. They count for the country of the
  account, chosen at register and changeable on `/cont`. A copy in the queue counts for the original
  (`piese.catalog_id`). The visitor can listen, but is not counted (403 on writes, as before).

**Database** (`database/02-trending.sql`, 8 new tables, 14 in all, all linked by foreign keys):

| Table | What it holds |
| :--- | :--- |
| `regiuni`, `tari` | 5 regions, 12 countries; each country has a favorite and a second genre and a weight (how many simulated listeners) |
| `artisti`, `catalog` | 16 invented artists (with a home country), 48 public tracks |
| `playlisturi_publice`, `playlist_publice_piese` | 8 editorial playlists and their tracks, in order |
| `ascultari` | every play of a track or a public playlist: country, user (NULL for simulated) and time |
| `like_catalog` | ♥ on catalog tracks (separate from the `liked` field of your own tracks) |

New columns: `users.tara_id` (-> `tari`) and `piese.catalog_id` (-> `catalog`).

**The simulated listeners** are generated once, in SQL, when the database is created: ~19,700
track plays and ~2,600 playlist plays over 14 days. The random numbers come from `CRC32` of a
fixed text, so the data is the same every time. For every country, day and track, the chance of
being played is `popularity x4 (country's favorite genre) or x2 (second genre) x3 (local artist)
x EXP(trend x days)`, so charts differ by country (Japan: chiptune, Germany: industrial, Romania:
darksynth) and some tracks rise or fall. "Last 24 hours" is measured from the newest simulated
play, not from the clock, so the filters keep working on a database created weeks ago.

**An existing database keeps its data.** `02-trending.sql` only adds: `CREATE TABLE IF NOT EXISTS`,
`ADD COLUMN IF NOT EXISTS`, `INSERT IGNORE`, and the simulated plays only if there are none. On a new
volume it runs by itself after `schema.sql`. On a database that already has accounts, run it once
(no `down -v` needed):
```
docker compose exec -T db sh -c 'mariadb -u"$MARIADB_USER" -p"$MARIADB_PASSWORD"' < database/02-trending.sql
```

**API** (all behind `requireAuth`; `GET /auth/tari` is public, the register form needs it):

| Route | Answer |
| :--- | :--- |
| `GET /trending/piese` / `playlisturi` / `artisti` / `genuri` `?regiune=EU&tara=RO&gen=darksynth&perioada=24h&limita=20` | the chart, with place, previous place, change and plays; 400 for an unknown filter |
| `GET /trending/piese/:id?perioada=7d` | detail of a catalog track; 404 if it does not exist |
| `GET /trending/harta?perioada=7d` | dominant genre per region and country |
| `GET /trending/catalog` | the 48 tracks (with my ♥) and the public playlists |
| `POST /trending/ascultari` `{catalog_id, secunde}` or `{playlist_id, secunde}` | 201 counted; 200 `numarata: false` within 10 minutes; 400 under 30 s; 403 for the visitor |
| `POST` / `DELETE /trending/piese/:id/like` | ♥ / remove ♥ -> `{liked, likes}` |
| `PATCH /auth/me` `{tara: "DE"}` | change the account's country |

## Status
- [x] Stage 1: static mockup
- [x] Stage 2: data logic in JavaScript
- [x] Stage 3: The app now lives in `frontend/`, built with Vite. The track data from stage 2
moved into the main component; the queue is still printed raw.
- [x] Stage 4: components and props
- [x] Stage 5: state, events, light / dark theme
- [x] Stage 6: data from an API (json-server), loading and error states
- [x] Stage 7: form and validation, changes saved on the server
- [x] Stage 8: routing and detail page
- [x] Stage 9: own backend with Express
- [x] Stage 10: MariaDB and full CRUD
- [x] Stage 11: authentication with JWT
- [x] Stage 12: Docker Compose
- [x] Extra: TRENDING charts (suggested by the professor)
- [ ] Stage 13: final presentation

## Checklist

| ID | Requirement | Where (permalink) | How to check |
| :--- | :--- | :--- | :--- |
| S1-R1 | README: description, fields, sample data, how to run | README.md | read |
| S1-R2 | AI usage section | README.md | read |
| S1-R3 | AI log for stage 1 | ai-log/etapa-01.md | read |
| S1-R4 | header, form (text + select), 3 cards with own data | index.html | open the page |
| S1-R5 | finished card looks different | style.css (.done) | look at the card |
| S1-R6 | 2 columns on desktop, 1 under 700px | style.css (@media) | resize < 700px |
| S1-R7 | visible focus, readable dark theme | style.css | Tab; dark mode |
| S1-R8 | commit "Stage 1" pushed | commit history | commit history |

### Stage 8 checklist

| ID | Requirement | Where (permalink) | How to check |
| :--- | :--- | :--- | :--- |
| S8-R1 | header navigation changes page without reload | frontend/src/App.jsx#L23-L30, frontend/src/components/Layout.jsx#L97-L104 | click links, watch Network |
| S8-R2 | click on an item opens its detail page | frontend/src/components/PiesaCard.jsx#L62-L64, frontend/src/pages/PiesaDetaliuPage.jsx | click a title |
| S8-R3 | refresh on the detail URL works; missing id shows an error | frontend/src/pages/PiesaDetaliuPage.jsx#L38-L84 | refresh /piese/1, open /piese/999 |
| S8-R4 | unknown URL shows the app 404 page | frontend/src/App.jsx#L28 (path="*"), frontend/src/pages/NotFoundPage.jsx | open /ceva |
| S8-R5 | each component has its .module.css; index.css only shared styles | frontend/src/components, frontend/src/pages, frontend/src/index.css | read |
| S8-R6 | data-testid attributes from tables 7.3 and 8.2; detail route /piese/:id | Layout.jsx, PiesaCard.jsx, PiesaDetaliuPage.jsx, NotFoundPage.jsx | querySelector in the console |
| S8-R7 | README Stage 8 section + AI log | README.md, ai-log/etapa-08.md | read |
| S8-R8 | commit "Stage 8" pushed | link to the commit | commit history |
### Stage 9 checklist

| ID | Requirement | Where (permalink) | How to check |
| :--- | :--- | :--- | :--- |
| S9-R1 | npm run dev in backend/ starts the API on 3001 | backend/package.json#L7-L10, backend/src/server.js | run it, open /health |
| S9-R2 | all five routes answer with the right codes | backend/src/routes/colectie.js#L43-L84, backend/src/app.js#L28-L30 | curl commands from README |
| S9-R3 | invalid data returns 400 with a clear message | backend/src/validation.js#L95-L128, backend/src/routes/colectie.js#L56-L60 | POST with empty title |
| S9-R4 | React app works with json-server removed | frontend/package.json, frontend/src/api.js#L35-L40 | stop everything but backend |
| S9-R5 | no CORS errors in the browser console | backend/src/app.js#L17 (cors) | open console |
| S9-R6 | README Stage 9 section + AI log | README.md, ai-log/etapa-09.md | read |
| S9-R7 | commit "Stage 9" pushed | link to the commit | commit history |

### Stage 10 checklist

| ID | Requirement | Where (permalink) | How to check |
| :--- | :--- | :--- | :--- |
| S10-R1 | four tables with primary and foreign keys | database/schema.sql#L20-L74 | read |
| S10-R2 | data survives server and container restart | docker-compose.yml#L19 (volume db_data) | restart, refresh |
| S10-R3 | list shows the genre name via JOIN | backend/src/routes/piese.js#L29-L34 (SELECT_PIESA), backend/src/routes/genuri.js | open the list |
| S10-R4 | add, edit, toggle, delete from the UI | frontend/src/pages/PiesaDetaliuPage.jsx#L82-L101, frontend/src/components/PiesaForm.jsx | try each |
| S10-R5 | no SQL built from client values | backend/src/routes/piese.js, backend/src/routes/playlisturi.js (all queries use ?) | search for ${ in queries |
| S10-R6 | .env not on GitHub, app user is not root | .gitignore, backend/.gitignore, backend/.env.example | repo file list |
| S10-R7 | compose up starts the DB, down -v resets it | docker-compose.yml | run both |
| S10-R8 | README Stage 10 section + AI log | README.md, ai-log/etapa-10.md | read |
| S10-R9 | commit "Stage 10" pushed | link to the commit | commit history |

### Stage 11 checklist

| ID | Requirement | Where (permalink) | How to check |
| :--- | :--- | :--- | :--- |
| S11-R1 | passwords hashed with bcrypt (cost 10, `$2b$`), never in plain text or in answers | backend/src/routes/auth.js#L37, backend/src/routes/auth.js#L126, database/schema.sql#L122-L128 | `SELECT LEFT(parola_hash,7) FROM users` |
| S11-R2 | JWT signed with JWT_SECRET (>= 32 chars), server refuses to start without it; .env.example has JWT_SECRET and JWT_EXPIRES_IN | backend/src/server.js#L16-L21, backend/src/middleware/auth.js#L36-L57, backend/.env.example#L10-L16 | start with a short secret |
| S11-R3 | register 201 / 409 / 400, login 401 with the same message, GET /auth/me | backend/src/routes/auth.js#L115-L199, backend/src/routes/auth.js#L250-L257 | curl commands above |
| S11-R4 | requireAuth on every data route: 401 without / with a bad token | backend/src/middleware/auth.js#L104-L117, backend/src/app.js#L39-L45 | `curl /piese` |
| S11-R5 | every query uses user_id = req.user.id; another user's item is 404 on GET, PATCH, DELETE | backend/src/routes/piese.js#L52-L146, backend/src/routes/playlisturi.js | log in as Bogdan, open /piese/1 |
| S11-R6 | AuthContext, ProtectedRoute, Login / Register pages, AuthForm.module.css | frontend/src/auth/, frontend/src/pages/LoginPage.jsx, frontend/src/pages/RegisterPage.jsx, frontend/src/App.jsx#L37-L51 | open / without a session |
| S11-R7 | Layout shows the user and `logout`; login fields have the data-testid; nav keeps `nav` | frontend/src/components/Layout.jsx#L113-L148, frontend/src/pages/LoginPage.jsx#L127-L156 | querySelector in the console |
| S11-R8 | reload keeps the session; a 401 logs out automatically; token not in localStorage (httpOnly cookie) | frontend/src/auth/AuthContext.jsx#L35-L58, frontend/src/api.js#L30-L64 | reload; delete the cookie and click |
| S11-R9 | README Stage 11 section + AI log; commit "Stage 11" pushed | README.md, ai-log/etapa-11.md | read; commit history |

### Stage 12 checklist

| ID | Requirement | Where (permalink) | How to check |
| :--- | :--- | :--- | :--- |
| S12-R1 | on a clean clone, compose up --build starts all three services | docker-compose.yml, backend/Dockerfile, frontend/Dockerfile | clone, cp .env.example .env, up |
| S12-R2 | app opens on 8080 and login works | docker-compose.yml#L43 (CORS_ORIGIN), docker-compose.yml#L62 (VITE_API_URL) | open localhost:8080 |
| S12-R3 | refresh on a detail page is not a 404 | frontend/nginx.conf#L11 (try_files) | refresh /piese/1 |
| S12-R4 | data survives compose down + up | docker-compose.yml#L24 (db_data) | down, up, check |
| S12-R5 | .env.example in the repo, .env not | .env.example, .gitignore | repo file list |
| S12-R6 | package-lock.json committed for both projects | backend/package-lock.json, frontend/package-lock.json | repo file list |
| S12-R7 | README Stage 12 section + AI log | README.md, ai-log/etapa-12.md | read |
| S12-R8 | commit "Stage 12" pushed | link to the commit | commit history |

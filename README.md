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
```
cd backend && npm install && npm run dev     # terminal 1, API on port 3001
cd frontend && npm install && npm run dev    # terminal 2, app on port 5173
```
Then open http://localhost:5173. Settings for the backend are documented in
`backend/.env.example` (`PORT`, `CORS_ORIGIN`).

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

### Testing with curl (Git Bash)
```
curl -s -w ' -> %{http_code}\n' http://localhost:3001/piese
curl -s -w ' -> %{http_code}\n' -X POST http://localhost:3001/piese \
  -H "Content-Type: application/json" \
  -d '{"titlu":"Din curl","redata":false,"format":"flac","gen":"darksynth","bpm":128}'
curl -s -w ' -> %{http_code}\n' http://localhost:3001/piese/6
curl -s -w ' -> %{http_code}\n' -X PATCH http://localhost:3001/piese/6 \
  -H "Content-Type: application/json" -d '{"redata":true}'
curl -s -w ' -> %{http_code}\n' -X DELETE http://localhost:3001/piese/6
curl -s -w ' -> %{http_code}\n' http://localhost:3001/piese/6
curl -s -w ' -> %{http_code}\n' -X POST http://localhost:3001/piese \
  -H "Content-Type: application/json" -d '{"titlu":""}'
```
Expected codes: 200, 201, 200, 200, 204, 404, 400 (`{"error":"titlu este obligatoriu"}`).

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
- [ ] Stage 10: MariaDB and full CRUD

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

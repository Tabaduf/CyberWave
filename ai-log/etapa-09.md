# Stage 9: AI log

## Tools
- Claude

## Conversations
- Replacing json-server with my own API in Node.js + Express (`backend/`), adapted to my theme: three resources (`/piese`, `/sugestii`, `/playlisturi`) instead of the single `/tasks` from the guide, server side validation for my fields, CORS, and removing json-server from the frontend.

## Key requests

### 1. The backend project
- **Asked:** Read the Stage 9 guide and add what my project needs to meet the requirements.
- **Got:** `backend/` next to `frontend/`, with `package.json` (`"type": "module"`, `start` and `dev` with `node --watch`), Express 5 and `cors`, a `.gitignore` (`node_modules`, `.env`) and `.env.example` (`PORT=3001`, `CORS_ORIGIN=http://localhost:5173`). `app.js` builds the app (middleware, `/health`, routes, 404, error handler) and `server.js` only calls `listen`.
- **Changed or rejected:** The guide has only one resource. My frontend also uses `/sugestii` (the RANDOM tab) and `/playlisturi`, so with only `/piese` the app would have stopped working. Writing the same five routes three times would have meant three copies of the same code, so the routes live in one function, `creeazaRouter` in `routes/colectie.js`, which takes the starting data, the validation function and the 404 message. `piese.js`, `sugestii.js` and `playlisturi.js` each call it with their own values. The starting data from the old `db.json` moved to `src/date.js`. I left out the test tracks I had added by hand (`ballokxs`, `TESSSS...`), so the app starts with the 5 tracks from stage 6.

### 2. Validation
- **Asked:** The validation from step 4, for my fields.
- **Got:** `valideazaPiesa` and `valideazaPlaylist` in `validation.js`. Both return `{ erori, date }`, where `date` has only the known fields (a whitelist), so an `id` or any other field sent by the client is ignored. For a track: `titlu` required (max 100), `format` from `FORMATE`, `gen` from `GENURI`, `bpm` a whole number 40-220 (same limits as `PiesaForm`), `durata`, `redata` / `liked` booleans and `cover` null or a path. For a playlist: `nume`, `gen` and `pieseIds` (a list of positive whole numbers, with duplicates removed). `partial: true` for PATCH checks only the fields that were sent.
- **Changed or rejected:** The fixed values have to match `constants.js` in the frontend exactly, so I copied the 3 formats and 8 genres and put a note in both files. The `sample` in `tw.json` (`flac`, `darksynth`, 128 BPM) passes validation. `bpm` sent as text (`"120"`) is rejected, not converted, because the form always sends a number. I also added a case the guide doesn't have: a broken JSON body made `express.json()` throw, which ended up as a 500 "Eroare internă". Now the error handler checks `err.type === "entity.parse.failed"` and answers 400 "Corpul cererii nu este JSON valid".

### 3. The frontend
- **Asked:** Connect the frontend and remove json-server.
- **Got:** In `api.js`, `request()` reads `body.error` from the error response (with `.catch(() => ({}))` when there's no JSON body). `db.json`, the `api` script and `json-server` were removed from `frontend/package.json`, then `npm install` updated `package-lock.json`.
- **Changed or rejected:** Two error messages in the app still told the user to run `npm run api`, which doesn't exist anymore. They now point to `npm run dev` in `backend/`. I also updated the stack line on the about page and the comments in `api.js`, `constants.js` and `env.example`.

## What I learned / what did not work
I tested the API with curl before opening React: list 200, POST 201 (with `id` 6 from the server and the defaults filled in, while the `id: 999` I sent was ignored), GET 200, PATCH 200, DELETE 204, GET on the deleted id 404 `{"error":"Piesa nu există"}`, empty object and empty title 400 `{"error":"titlu este obligatoriu"}`, `/piese/abc` 400 "Id invalid", an unknown route 404 "Ruta nu există". The `Access-Control-Allow-Origin` header is `http://localhost:5173`. Then I built the frontend and opened it in a headless browser against the new server: `/` shows 5 `item`s, `/piese/1` shows the title, and `/piese/999` now shows the server's message "Piesa nu există" instead of "Eroare server: 404". There were no CORS errors in the console. `npm run lint` and `npm run build` pass. CORS is not a bug in my code: the browser blocks the response because `:5173` and `:3001` are different origins, and only the server can allow it. `localhost` and `127.0.0.1` also count as different origins. The data is still in memory, so anything added is lost when the server restarts. Stage 10 moves it to MariaDB.

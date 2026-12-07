# Stage 10: AI log

## Tools
- Claude

## Conversations
- Moving the data from the server's memory into MariaDB (Docker), with foreign keys, parameterized queries and a JOIN, and adding the missing CRUD operation: editing from the detail page. Before writing any code I asked for the plan first, checked it, and only then said OK.

## Key requests

### 1. The plan and the schema
- **Asked:** Read the Stage 10 guide and tell me the plan before doing anything, adapted to my theme.
- **Got:** A plan with four tables instead of the guide's three: `users`, `genuri` (the second table, the guide's `categorii`), `piese` (the entity) and `playlisturi`. `piese` has `format ENUM('flac','mp3','synth')`, `redata` and `liked` as BOOLEAN, `gen_id` -> `genuri` ON DELETE SET NULL and `user_id` -> `users` ON DELETE CASCADE.
- **Changed or rejected:** My app has more than one list. The queue and the RANDOM tab are both tracks, so they share the `piese` table with a `sursa` column (`'coada'` / `'random'`); `/piese` and `/sugestii` stay the same addresses, so the frontend didn't need new requests. For playlists, the AI checked the code first: a playlist can hold tracks generated in FOR_YOU, which are only in the browser. A link table with a foreign key would reject them, so `piese_ids` is a JSON column. The API returns the genre both as `gen_id` and as `gen` (the name, from `LEFT JOIN genuri`), so the ~30 places that color or filter by `piesa.gen` kept working. I asked it to check what was already installed before installing anything: `express` and `cors` were there, so only `mysql2` and `dotenv` were added.

### 2. Docker and the connection
- **Asked:** The database in Docker, as in the guide.
- **Got:** `docker-compose.yml` with `mariadb:11.4`, the `db_data` volume, `schema.sql` mounted in `docker-entrypoint-initdb.d` and the healthcheck; `.env.example` in the root and in `backend/`; `db.js` with the pool; `server.js` loads `.env` and runs `SELECT 1` before listening. The app connects as the `cyberwave` user, not root, and `.env` is in `.gitignore`.
- **Changed or rejected:** Port 3306 was already taken on my computer by `mariadb-tw`, a container from the lab that starts with Docker. Instead of stopping it, I kept 3306 in both `.env.example` files (for a clean clone) and set `DB_PORT=3307` only in my local `.env` files, which is the fix the guide gives for "port is already allocated". The images I already had were 11.8 and 12.2, so `mariadb:11.4` (the version the guide fixes) had to be downloaded once.

### 3. The routes on the database
- **Asked:** Rewrite the routes with parameterized queries.
- **Got:** One function builds the routes for `/piese` and `/sugestii` (with `sursa` as a parameter); `SELECT_PIESA` with the JOIN is reused for the list, the detail and the answer after INSERT / UPDATE; `mapPiesa` turns 0 / 1 into true / false. Every query has `AND user_id = ?` with the demo user. In PATCH, the column names come from the keys returned by the validation. New route `GET /genuri`. The error handler turns `ER_NO_REFERENCED_ROW_2` into 400 "Genul nu există" and `ER_DUP_ENTRY` (a playlist name used twice) into 400.
- **Changed or rejected:** The validation now checks `gen_id` (a positive whole number or null) instead of the genre name; whether the genre exists is checked by the foreign key. `tw.json` got `"categories": "genuri"` and `"gen_id": 2` in `sample`.

### 4. Editing in the frontend
- **Asked:** The reusable form and editing on the detail page.
- **Got:** `PiesaForm` takes `genuri`, `initial`, `onSubmit`, `submitLabel`, `resetDupaSalvare` and `arataStatus`; the genre select (`form-gen_id`) is filled from `/genuri` (`""` becomes null, the rest `Number(...)`), and the `form-redata` checkbox shows only when editing. The detail page has two modes: view (with `✎ EDIT` / `✖ DELETE`, `detail-edit` / `detail-delete`) and the form, with `✕ CANCEL`.
- **Changed or rejected:** In the guide, the detail page calls the API directly. In my app the list, the player and the playlists live in `useCyberwave`, so saving and deleting go through it (`handleEditeazaPiesa`, `stergePiesa`). That way the list, the bottom bar and the playlists update at once, and deleting also removes the track from playlists. The list keeps the order by id, not "newest first", because it is the play queue. A track with no genre has `gen: null`, which would have crashed every `piesa.gen.toUpperCase()`, so `api.js` replaces null with `unknown` in one place. Tracks from FOR_YOU only have the genre name, so when they go into the queue or a new playlist the name is turned into `gen_id` using the list from `/genuri`.

## What I learned / what did not work
`BOOLEAN` in MariaDB is a number, so without `Boolean(row.redata)` the checkbox got 0 / 1. `schema.sql` runs only on an empty volume: `docker compose down -v` then `up -d` deleted my test rows and brought back the 13 tracks from the schema. Tests with curl: `/genuri` 200, POST 201 with the genre name from the JOIN, a genre that doesn't exist 400 "Genul nu există", the title `x'); DROP TABLE piese; --` saved as plain text (201) and the table still there, `/piese/1 OR 1=1` 400 "Id invalid", a PATCH with `sursa` / `user_id` ignored them. The id after a rejected insert jumped by one, because MariaDB uses up an id even for the insert refused by the foreign key. I also ran the whole flow in a headless browser: add (the card shows the genre name), check, reload, edit (the form starts with the track's values, and after saving the title, genre and status change on the page and in the list), CANCEL changes nothing, an empty title shows the form error, delete goes back to `/`, track 6 without a genre shows `UNKNOWN`, `/piese/999` shows "Piesa nu există", and a RANDOM track can be edited too. There were no CORS errors in the console. Then I stopped the server and the container, started them again, and the changes were still there. `npm run lint` and `npm run build` pass.

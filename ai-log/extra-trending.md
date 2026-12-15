# Extra: TRENDING charts, AI log

## Tools
- Claude

## Conversations
- The professor suggested a Spotify-like trending tab: simulated listeners who play certain tracks and playlists more in some regions, countries and genres. I asked the AI to interview me first ("grill me") until the plan was clear, and only then to build it. After I said the plan was good, I told it to go ahead, not to delete the database or anything that already works, and to keep everything within Stage 12 (the project must still start from zero with `docker compose up --build`).

## Key requests

### 1. The plan (the interview)
- **Asked:** Make a plan with me, one question at a time.
- **Got:** Questions with options, and my answers:
  - a new public catalog, not the users' tracks, which would break the privacy from Stage 11;
  - fixed simulated plays plus real plays on top, with continents, then countries;
  - the user's country chosen at register and changeable on `/cont`;
  - all 4 charts (tracks, playlists, artists, genres) as sub-tabs;
  - periods 24 hours, 7 days and all time, with ▲▼;
  - ▶, ♥, + QUEUE and a detail page;
  - catalog likes also in LIKED_SONGS;
  - the visitor sees and listens but is not counted;
  - a play counts after 30 s, once per 10 minutes;
  - each country with its favorite genres and local artists;
  - the data generated in SQL, on a separate `/trending` page;
  - bars and a map of the regions;
  - copies in the queue count for the original track.
- **Changed or rejected:** I picked fixed simulated data instead of a live simulator. The AI then pointed out that fixed dates would make "last 7 days" empty after a week, so the periods are measured from the newest simulated play, and real plays always fall inside the current window. I did not want the daily chart on the detail page, so it shows tables instead.

### 2. The database, without losing my data
- **Asked:** Add everything without deleting my database.
- **Got:** `database/02-trending.sql`, which only adds things:
  - 8 new tables (`regiuni`, `tari`, `artisti`, `catalog`, `playlisturi_publice`, `playlist_publice_piese`, `ascultari`, `like_catalog`);
  - 2 new columns (`users.tara_id`, `piese.catalog_id`);
  - written with `IF NOT EXISTS` / `INSERT IGNORE`, so it can run any number of times.

  The ~22,000 simulated plays are generated in SQL with window functions (a weighted "roulette" per country and day) and `CRC32` instead of `RAND()`, so they are the same every time. Before touching my database it made a backup. It tested the script on a separate, throwaway MariaDB container, including a second run, which changed nothing. Only then did it run it on my database. My 7 accounts, 42 tracks and 7 playlists were all still there.
- **Changed or rejected:**
  - **Local hits too strong.** The first version made every country's top 3 only its local artist, so the local factor went from x5 to x3.
  - **Arrows too big.** The trend changed too much between two weeks (a track jumped ▲45), so it was halved. To redo the simulated plays on my database it deleted only the rows with `simulata = TRUE`, which it had generated minutes before.
  - **Diacritics.** Sending the file through a PowerShell pipe would have broken the letters (`România` -> `Rom?nia`), so it fed the file byte for byte.

### 3. Backend and frontend
- **Asked:** The routes and the pages from the plan.
- **Got:**
  - **Backend:**
    - `routes/trending.js` has the 4 charts with filters, built from a whitelist; the place in the previous period gives the ▲▼.
    - The other routes are the detail page, the map, the catalog, the likes and the plays. The 30 s rule and the 10-minute limit are checked on the server.
    - `GET /auth/tari` is public, for the register form, and `PATCH /auth/me` changes the country.
  - **Frontend:**
    - `TrendingPage`: filters kept in the address, the 4 sub-tabs, bars, ▲▼ and the actions.
    - `TrendingDetaliuPage` and `HartaRegiuni`, an SVG map colored by the dominant genre.
    - A country select on Register and on `/cont`.
    - In `useCyberwave`: the catalog in the shared state, the 30-second counter in the player's clock, ♥ on the catalog, + QUEUE and playing a public playlist.
- **Changed or rejected:** Catalog tracks get the id `1,000,000 + id` in the app, so they never collide with my own tracks or the FOR_YOU ones. A catalog track in LIKED_SONGS links to its trending page, and its ✕ / checkbox only show a message, because it is not my track. While doing this it also fixed an old bug: a playlist with a FOR_YOU track that no longer exists after a reload could crash the player.

### 4. Staying within Stage 12
- **Asked:** At the end, check that everything still fits Stage 12.
- **Got:** The first test on a clean copy failed: `docker-compose.yml` did not mount `02-trending.sql`, so a new database had no trending tables. That would have failed the checker's clean clone. The mount was added, and the clean copy (`cp .env.example .env`, `docker compose up --build`) then worked.

## What I learned / what did not work
Tests on a clean copy of the repository, with a new database:
- **API:** 29 checks passed. They covered:
  - a play under 30 s gives 400, at 31 s it is counted, and a second play within 10 minutes is not;
  - the chart of the account's country goes up by exactly 1;
  - changing the country, likes (twice is the same as once, other accounts don't see mine), + QUEUE with `catalog_id`;
  - the visitor gets 403, and 401 without a token.
- **Browser:**
  - the filters change the address, the 4 tabs and the map work, and a click on Asia sets the filter;
  - after 30 s of playing, REDSAND_ROLLER went from #20 to #11 in Romania's 24-hour chart, by itself;
  - ♥ and + QUEUE work, and the detail page survives a reload through nginx;
  - the liked catalog track appears in LIKED_SONGS;
  - the country changes on `/cont` and is set at register;
  - the visitor sees the chart, but its ♥ only shows PREVIEW MODE.
- **The old tests from Stages 11 and 12** passed again, and the data survived `down` + `up`.

One test failed only in Docker: the 2FA codes. The Docker Desktop VM clock was 57 minutes ahead of my computer after sleep, so the TOTP codes did not match. Restarting Docker Desktop fixes it; the code was not the problem. `npm run lint` and `npm run build` pass.

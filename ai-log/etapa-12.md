# Stage 12: AI log

## Tools
- Claude

## Conversations
- Packing the whole app into Docker Compose: MariaDB, the Express API and the React app built and served by nginx, started with one command, `docker compose up --build`, on a computer with only Docker. I gave it the Stage 12 guide and asked it to adapt it to my project, not to commit anything, and to tell me what it added, how it thought about it and what it removed.

## Key requests

### 1. The files from the guide
- **Asked:** Do Stage 12 on top of what the project has after Stage 11.
- **Got:** `backend/Dockerfile` (node:22-alpine, `npm ci --omit=dev`, runs as user `node`), `frontend/Dockerfile` in two steps (Node builds `dist/`, then only the files go into `nginx:1.27-alpine`), `frontend/nginx.conf` with `try_files` for React Router, the two `.dockerignore` files, `docker-compose.yml` with the three services, and `server.js` retrying the database 10 times, 3 seconds apart. The service names stayed `db`, `backend`, `frontend`; the database name stayed `cyberwave`, which already matched `.env` and `schema.sql`.
- **Changed or rejected:** It checked first what already existed: both `package-lock.json` files were already on GitHub (needed by `npm ci`), so nothing to do there. The images `node:22-alpine` and `nginx:1.27-alpine` were not on my computer, so they were downloaded once by the first build.

### 2. What was different in my project
- **Asked:** Make it work with the cookie login from Stage 11.
- **Got:** In Stage 11 the cookie with the token got the `Secure` flag when `NODE_ENV=production`. The guide's backend Dockerfile sets exactly `NODE_ENV=production`, but the app runs on plain `http://localhost`, where a browser can refuse a `Secure` cookie, and then login would stop working only in Docker. So `Secure` now depends on its own variable, `COOKIE_SECURE=true`, for a real HTTPS deployment. The cookie still reaches the API from the page on 8080, because `localhost:8080` and `localhost:3001` are the same site for cookies (the port does not count), and CORS allows `http://localhost:${FRONTEND_PORT}` with credentials.
- **Changed or rejected:** I asked what it removed. The `ports` of the database came out of `docker-compose.yml`, as in the guide: only the backend uses it, through the internal network (`DB_HOST: db`). But I still develop with `npm run dev`, which needs the database on my computer (port 3307, because 3306 is taken by my lab container). Putting the port back in the main file could make the checker fail with "port is already allocated" on another computer, so it made `docker-compose.override.example.yml`: I copy it to `docker-compose.override.yml`, which compose reads by itself, and that copy is in `.gitignore`. A clean clone starts exactly like in the guide. Also removed: the single connection attempt in `server.js` (now the retry loop) and the "npm run dev" way as the main way to run in the README; it is now the "Development" part.

### 3. The .env files
- **Asked:** The `.env.example` from the guide.
- **Got:** `JWT_SECRET` (over 32 characters), `JWT_EXPIRES_IN`, `FRONTEND_PORT`, `BACKEND_PORT` added, with a note that the values are public and only for tests. `DB_PORT` stayed, used only by the override file. In my own `.env` it added a generated secret.
- **Changed or rejected:** Port 8080 is taken on my computer by a Windows service (`ApplicationWebServer`). It did not stop it; it set `FRONTEND_PORT=8081` only in my local `.env`, which is the fix from the guide's table of problems. `.env.example` keeps 8080 for the checker.

## What I learned / what did not work
The browser runs on my computer, not in the compose network, so `VITE_API_URL` must be `http://localhost:3001`; `http://backend:3001` only works from container to container. And it is fixed when the image is built, so changing it needs `--build`. Tests: `docker compose config` with a Stage 10 `.env` stops with "required variable JWT_SECRET is missing a value"; the three containers start, the backend runs as `node`, the frontend image is about 74 MB and has no Node. With the database stopped, the restarted backend logged `Baza de date indisponibilă (1/10)`, `(2/10)` and connected when the database came back. Then the test that matters: a copy of only the files that would go to GitHub (no `.env`, no `node_modules`, a new database volume), `cp .env.example .env`, `docker compose up --build -d`. On it, the whole UI test from Stage 11 passed on the nginx app (login, reload, add, logout, Bogdan does not see Ana's track, visitor, automatic logout on 401, register), loading and reloading `/piese/1` directly showed the detail page, `/ceva/inexistent` showed the app's 404 page, not nginx's, and after `down` and `up -d` the account and the new track were still there. One mistake by the AI during the tests: `curl -o NUL` in PowerShell wrote a real file named `NUL` into the project; it was found and deleted before anything was committed.

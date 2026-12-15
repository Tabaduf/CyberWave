/* ============================================================
   CYBERWAVE // api.js
   Toate cererile HTTP ale aplicației stau AICI; componentele nu
   apelează niciodată fetch direct. În Etapa 9 serverul s-a
   schimbat (json-server -> API-ul Express din backend/), iar aici
   s-a modificat doar citirea mesajului de eroare.

   Resursele API-ului (backend/src/routes):
     /piese        - coada principală (aici adaugă formularul)
     /sugestii     - piesele din panoul RANDOM
     /playlisturi  - playlisturile, cu id-urile pieselor lor
     /genuri       - Etapa 10: genurile (a doua tabelă din MariaDB)
     /auth         - Etapa 11: register, login (+2FA), vizitator, logout, me
     /trending     - clasamentele, catalogul public, ascultările, like-urile

   Metodele HTTP (Etapa 7):
     GET    /piese      - citirea listei
     GET    /piese/3    - o singură piesă (Etapa 8, pagina de detaliu)
     POST   /piese      - adăugarea (fără id; id-ul îl dă serverul)
     PATCH  /piese/3    - modificarea doar a câmpurilor trimise
     DELETE /piese/3    - ștergerea
   ============================================================ */

import { CATALOG_OFFSET, FARA_GEN } from "./constants.js";

/* Adresa serverului vine din variabila de mediu VITE_API_URL
   (fișierul .env). ?? = "dacă lipsește, folosește valoarea din dreapta". */
export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

/* Etapa 11: cine trebuie anunțat când serverul răspunde 401 (sesiunea a
   expirat sau tokenul nu mai e valid). AuthContext își înregistrează aici
   funcția de delogare, deci orice cerere respinsă scoate utilizatorul din cont. */
let laNeautorizat = null;
export function setUnauthorizedHandler(fn) {
  laNeautorizat = fn;
}

/* Funcția comună: singurul loc cu fetch.
   - ...options copiază ce primește (metoda, corpul cererii);
   - antetul spune serverului că trimitem JSON;
   - Etapa 11: credentials: "include" trimite cookie-ul httpOnly cu tokenul
     JWT. Tokenul NU stă în localStorage și JavaScript-ul nu îl vede deloc:
     browserul îl pune singur în cereri;
   - fetch NU aruncă eroare la 404 sau 500, deci verificăm noi res.ok;
   - 204 No Content nu are corp: res.json() ar da "Unexpected end of JSON input". */
async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  if (!res.ok) {
    // Etapa 9: API-ul propriu răspunde cu { error: "..." }.
    // .catch: dacă răspunsul de eroare nu are corp JSON, rămâne mesajul generic.
    const body = await res.json().catch(() => ({}));
    // Etapa 11: 401 pe o resursă = sesiune expirată -> delogare automată.
    // Rutele /auth/ (parolă greșită, /auth/me fără sesiune) își tratează singure eroarea.
    if (res.status === 401 && !path.startsWith("/auth/") && laNeautorizat) laNeautorizat();
    const err = new Error(body.error || `Eroare server: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}

/* Etapa 10: numele genului vine din baza de date, prin JOIN (câmpul gen).
   O piesă sau un playlist fără gen (gen_id NULL) are gen = null; îl
   înlocuim aici, într-un singur loc, cu FARA_GEN, ca toate componentele
   care afișează genul să primească mereu un text. */
function cuGen(element) {
  return { ...element, gen: element.gen ?? FARA_GEN };
}

const cuGenLista = (lista) => lista.map(cuGen);

/* --- Coada (piese) --- */
export function fetchPiese() {
  return request("/piese").then(cuGenLista);
}

/* Etapa 8: o singură piesă, pentru pagina de detaliu.
   resursa = "piese" (coada) sau "sugestii" (panoul RANDOM).
   Pentru un id inexistent serverul răspunde 404, iar request aruncă eroarea. */
export function fetchPiesa(id, resursa = "piese") {
  return request(`/${resursa}/${id}`).then(cuGen);
}

export function createPiesa(piesa) {
  return request("/piese", { method: "POST", body: JSON.stringify(piesa) }).then(cuGen);
}

export function updatePiesa(id, changes) {
  return request(`/piese/${id}`, { method: "PATCH", body: JSON.stringify(changes) }).then(cuGen);
}

export function deletePiesa(id) {
  return request(`/piese/${id}`, { method: "DELETE" });
}

/* --- Sugestiile (panoul RANDOM): se pot bifa, aprecia, edita și șterge --- */
export function fetchSugestii() {
  return request("/sugestii").then(cuGenLista);
}

export function updateSugestie(id, changes) {
  return request(`/sugestii/${id}`, { method: "PATCH", body: JSON.stringify(changes) }).then(cuGen);
}

export function deleteSugestie(id) {
  return request(`/sugestii/${id}`, { method: "DELETE" });
}

/* --- Playlisturile --- */
export function fetchPlaylisturi() {
  return request("/playlisturi").then(cuGenLista);
}

export function createPlaylist(playlist) {
  return request("/playlisturi", { method: "POST", body: JSON.stringify(playlist) }).then(cuGen);
}

export function updatePlaylist(id, changes) {
  return request(`/playlisturi/${id}`, { method: "PATCH", body: JSON.stringify(changes) }).then(cuGen);
}

/* --- Etapa 10: genurile, pentru select-ul din formular --- */
export function fetchGenuri() {
  return request("/genuri");
}

/* ------------------------------------------------------------
   Etapa 11: conturile. Serverul pune tokenul în cookie-ul httpOnly;
   aici păstrăm doar datele publice ale utilizatorului (user).
   ------------------------------------------------------------ */
const post = (path, body) =>
  request(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });

// { token, user } sau, dacă are 2FA, { doiFactori: true, tokenTemporar }
export function login(email, parola) {
  return post("/auth/login", { email, parola });
}

export function login2fa(tokenTemporar, cod) {
  return post("/auth/login/2fa", { tokenTemporar, cod });
}

// TRENDING: tara = codul țării contului (ex. "RO"), pentru clasamente
export function register(nume, email, parola, tara) {
  return post("/auth/register", { nume, email, parola, tara });
}

// Previzualizare fără cont (rolul vizitator: doar citire)
export function loginVizitator() {
  return post("/auth/vizitator");
}

export function logout() {
  return post("/auth/logout");
}

// Utilizatorul sesiunii curente; 401 dacă nu există sesiune
export function fetchMe() {
  return request("/auth/me");
}

export function fetchAutentificari() {
  return request("/auth/autentificari");
}

// 2FA: { secret, otpauth, qr } -> QR-ul se scanează cu Google / Microsoft Authenticator
export function setup2fa() {
  return post("/auth/2fa/setup");
}

export function activeaza2fa(cod) {
  return post("/auth/2fa/activeaza", { cod });
}

export function dezactiveaza2fa(cod) {
  return post("/auth/2fa/dezactiveaza", { cod });
}

/* Trending: lista țărilor (publică, pentru formularul de register) */
export function fetchTari() {
  return request("/auth/tari");
}

// Schimbarea țării contului: { tara: "DE" }
export function updateMe(changes) {
  return request("/auth/me", { method: "PATCH", body: JSON.stringify(changes) });
}

/* ------------------------------------------------------------
   TRENDING: catalogul public și clasamentele.
   O piesă din catalog devine în aplicație o piesă ca oricare alta
   (titlu "ARTIST - TRACK", gen, bpm, durata), cu:
     id        = CATALOG_OFFSET + id-ul din catalog (unic în aplicație);
     catalogId = id-ul din catalog (pentru API);
     sursa     = "catalog".
   ------------------------------------------------------------ */
export function dinCatalog(c) {
  return {
    id: CATALOG_OFFSET + c.id,
    catalogId: c.id,
    sursa: "catalog",
    titlu: `${c.artist} - ${c.titlu}`,
    artist: c.artist,
    tara_artist: c.tara_artist,
    gen: c.gen,
    gen_id: c.gen_id,
    format: c.format,
    bpm: c.bpm,
    durata: c.durata,
    redata: false,
    liked: c.liked,
    likes: c.likes,
    cover: null,
  };
}

// { piese: [...], playlisturi: [{ id, nume, gen, pieseIds (id-uri din aplicație) }] }
export async function fetchCatalog() {
  const { piese, playlisturi } = await request("/trending/catalog");
  return {
    piese: piese.map(dinCatalog),
    playlisturi: playlisturi.map((pl) => ({
      ...pl,
      pieseIds: pl.pieseIds.map((id) => CATALOG_OFFSET + id),
    })),
  };
}

// Doar filtrele alese ajung în adresă (?tara=RO&perioada=24h)
function queryDin(filtre) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(filtre)) if (v) q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : "";
}

// tip: "piese" | "playlisturi" | "artisti" | "genuri"
export function fetchTrending(tip, filtre) {
  return request(`/trending/${tip}${queryDin(filtre)}`);
}

export function fetchHarta(perioada) {
  return request(`/trending/harta${queryDin({ perioada })}`);
}

export function fetchTrendingPiesa(catalogId, perioada) {
  return request(`/trending/piese/${catalogId}${queryDin({ perioada })}`);
}

// ♥ / scoate ♥ pe o piesă din catalog -> { id, likes, liked }
export function likeCatalog(catalogId, liked) {
  return request(`/trending/piese/${catalogId}/like`, { method: liked ? "POST" : "DELETE" });
}

// O ascultare reală: { catalog_id, secunde } sau { playlist_id, secunde }
export function trimiteAscultare(date) {
  return request("/trending/ascultari", { method: "POST", body: JSON.stringify(date) });
}

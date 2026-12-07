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

   Metodele HTTP (Etapa 7):
     GET    /piese      - citirea listei
     GET    /piese/3    - o singură piesă (Etapa 8, pagina de detaliu)
     POST   /piese      - adăugarea (fără id; id-ul îl dă serverul)
     PATCH  /piese/3    - modificarea doar a câmpurilor trimise
     DELETE /piese/3    - ștergerea
   ============================================================ */

import { FARA_GEN } from "./constants.js";

/* Adresa serverului vine din variabila de mediu VITE_API_URL
   (fișierul .env). ?? = "dacă lipsește, folosește valoarea din dreapta". */
export const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

/* Funcția comună: singurul loc cu fetch.
   - ...options copiază ce primește (metoda, corpul cererii);
   - antetul spune serverului că trimitem JSON;
   - fetch NU aruncă eroare la 404 sau 500, deci verificăm noi res.ok;
   - 204 No Content nu are corp: res.json() ar da "Unexpected end of JSON input". */
async function request(path, options = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  if (!res.ok) {
    // Etapa 9: API-ul propriu răspunde cu { error: "..." }.
    // .catch: dacă răspunsul de eroare nu are corp JSON, rămâne mesajul generic.
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Eroare server: ${res.status}`);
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

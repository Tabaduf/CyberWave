/* ============================================================
   CYBERWAVE // validation.js
   Etapa 9: validarea pe server. Datele de la client nu sunt
   niciodată de încredere: cu curl sau Postman oricine poate trimite
   orice, fără să treacă prin formular.

   Fiecare funcție întoarce { erori, date }:
   - erori: lista de mesaje (goală = totul e în regulă);
   - date: DOAR câmpurile cunoscute, deja curățate (lista albă).
     Orice altceva trimite clientul (id, user_id...) este ignorat.

   ATENȚIE: valorile fixe trebuie să fie identice cu cele din
   frontend/src/constants.js, altfel formularul trimite valori pe
   care serverul le refuză.
   ============================================================ */

/* Valorile fixe (aceleași ca în constants.js din frontend) */
export const FORMATE = ["flac", "mp3", "synth"];
export const GENURI = [
  "synthwave",
  "darksynth",
  "chiptune",
  "industrial",
  "vaporwave",
  "lo-fi",
  "drum&bass",
  "ambient",
];

/* Limitele (aceleași ca în PiesaForm.jsx) */
const TITLU_MAX = 100;
const BPM_MIN = 40;
const BPM_MAX = 220;
const DURATA_MAX = 3600; // o oră
const COVER_MAX = 300;
const NUME_PLAYLIST_MAX = 40;

/* Valorile implicite pentru o piesă nouă (ca în formular) */
const IMPLICIT = { format: "flac", gen: "synthwave", bpm: 120, durata: 240 };

// true dacă un câmp trebuie verificat: la POST mereu, la PATCH doar dacă a fost trimis
function deVerificat(body, camp, partial) {
  return !partial || body[camp] !== undefined;
}

// Textul obligatoriu, fără spații la capete, cu lungime maximă
function verificaText(body, camp, max, erori, date) {
  const v = body[camp];
  if (typeof v !== "string" || v.trim() === "") {
    erori.push(`${camp} este obligatoriu`);
  } else if (v.trim().length > max) {
    erori.push(`${camp} are maximum ${max} de caractere`);
  } else {
    date[camp] = v.trim();
  }
}

// O valoare dintr-o listă fixă; la POST lipsa ei înseamnă valoarea implicită
function verificaValoareFixa(body, camp, permise, implicit, erori, date) {
  const v = body[camp] ?? implicit;
  if (!permise.includes(v)) {
    erori.push(`${camp} trebuie să fie una din: ${permise.join(", ")}`);
  } else {
    date[camp] = v;
  }
}

// Un număr întreg între min și max (fără conversii: "120" ca text este refuzat)
function verificaIntreg(body, camp, min, max, implicit, erori, date) {
  const v = body[camp] ?? implicit;
  if (!Number.isInteger(v) || v < min || v > max) {
    erori.push(`${camp} trebuie să fie un număr întreg între ${min} și ${max}`);
  } else {
    date[camp] = v;
  }
}

// true / false; la POST lipsa lui înseamnă false
function verificaBoolean(body, camp, partial, erori, date) {
  if (body[camp] !== undefined) {
    if (typeof body[camp] !== "boolean") {
      erori.push(`${camp} trebuie să fie true sau false`);
    } else {
      date[camp] = body[camp];
    }
  } else if (!partial) {
    date[camp] = false;
  }
}

/* ------------------------------------------------------------
   Piesa (folosită și pentru /piese, și pentru /sugestii).
   partial = true pentru PATCH: se verifică doar câmpurile trimise.
   ------------------------------------------------------------ */
export function valideazaPiesa(body, { partial = false } = {}) {
  const erori = [];
  const date = {};

  if (deVerificat(body, "titlu", partial)) {
    verificaText(body, "titlu", TITLU_MAX, erori, date);
  }
  if (deVerificat(body, "format", partial)) {
    verificaValoareFixa(body, "format", FORMATE, IMPLICIT.format, erori, date);
  }
  if (deVerificat(body, "gen", partial)) {
    verificaValoareFixa(body, "gen", GENURI, IMPLICIT.gen, erori, date);
  }
  if (deVerificat(body, "bpm", partial)) {
    verificaIntreg(body, "bpm", BPM_MIN, BPM_MAX, IMPLICIT.bpm, erori, date);
  }
  if (deVerificat(body, "durata", partial)) {
    verificaIntreg(body, "durata", 1, DURATA_MAX, IMPLICIT.durata, erori, date);
  }

  verificaBoolean(body, "redata", partial, erori, date);
  verificaBoolean(body, "liked", partial, erori, date);

  // Coperta: null (fără copertă) sau adresa unei imagini
  if (deVerificat(body, "cover", partial)) {
    const c = body.cover ?? null;
    if (c !== null && (typeof c !== "string" || c.trim() === "" || c.length > COVER_MAX)) {
      erori.push(`cover trebuie să fie null sau o adresă de maximum ${COVER_MAX} de caractere`);
    } else {
      date.cover = c === null ? null : c.trim();
    }
  }

  return { erori, date };
}

/* ------------------------------------------------------------
   Playlistul: nume, gen și lista de id-uri ale pieselor.
   ------------------------------------------------------------ */
export function valideazaPlaylist(body, { partial = false } = {}) {
  const erori = [];
  const date = {};

  if (deVerificat(body, "nume", partial)) {
    verificaText(body, "nume", NUME_PLAYLIST_MAX, erori, date);
  }
  if (deVerificat(body, "gen", partial)) {
    verificaValoareFixa(body, "gen", GENURI, IMPLICIT.gen, erori, date);
  }
  if (deVerificat(body, "pieseIds", partial)) {
    const ids = body.pieseIds ?? [];
    if (!Array.isArray(ids) || !ids.every((id) => Number.isInteger(id) && id > 0)) {
      erori.push("pieseIds trebuie să fie o listă de id-uri (numere întregi pozitive)");
    } else {
      date.pieseIds = [...new Set(ids)]; // fără dubluri
    }
  }

  return { erori, date };
}

// Id-urile din adresă vin ca text; se acceptă doar numere întregi pozitive
export function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

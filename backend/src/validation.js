/* ============================================================
   CYBERWAVE // validation.js
   Validarea pe server. Datele de la client nu sunt niciodată de
   încredere: cu curl sau Postman oricine poate trimite orice, fără
   să treacă prin formular.

   Fiecare funcție întoarce { erori, date }:
   - erori: lista de mesaje (goală = totul e în regulă);
   - date: DOAR câmpurile cunoscute, deja curățate (lista albă).
     Orice altceva trimite clientul (id, user_id, sursa...) este
     ignorat. Etapa 10: cheile din date sunt și numele coloanelor
     din UPDATE, deci clientul nu poate alege alte coloane.

   ATENȚIE: FORMATE trebuie să fie identic cu ENUM-ul din
   database/schema.sql și cu FORMATE din frontend/src/constants.js.
   Genurile stau acum în tabela genuri; aici se verifică doar că
   gen_id are forma unui id, iar existența lui o verifică cheia
   străină din baza de date (eroarea devine 400 în app.js).
   ============================================================ */

/* Valorile fixe (aceleași ca în schema.sql și constants.js) */
export const FORMATE = ["flac", "mp3", "synth"];

/* Limitele (aceleași ca în PiesaForm.jsx și în schema.sql) */
const TITLU_MAX = 100;
const BPM_MIN = 40;
const BPM_MAX = 220;
const DURATA_MAX = 3600; // o oră
const COVER_MAX = 300;
const NUME_PLAYLIST_MAX = 40;

/* Valorile implicite pentru o piesă nouă (ca în formular) */
const IMPLICIT = { format: "flac", bpm: 120, durata: 240 };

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

// gen_id: null sau lipsă înseamnă „fără gen”; altfel un id valid din tabela genuri
function verificaGenId(body, partial, erori, date) {
  if (!deVerificat(body, "gen_id", partial)) return;
  const g = body.gen_id ?? null;
  if (g !== null && (!Number.isInteger(g) || g <= 0)) {
    erori.push("gen_id trebuie să fie un id valid sau null");
  } else {
    date.gen_id = g;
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
  verificaGenId(body, partial, erori, date);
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

  // Trending: catalog_id leagă o copie din coadă (+ QUEUE) de piesa din
  // catalogul public, ca ascultările ei să se numere la original.
  // Doar la adăugare: la PATCH câmpul nu există, deci nu se poate schimba.
  if (!partial) {
    const c = body.catalog_id ?? null;
    if (c !== null && (!Number.isInteger(c) || c <= 0)) {
      erori.push("catalog_id trebuie să fie un id valid sau null");
    } else {
      date.catalog_id = c;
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
  verificaGenId(body, partial, erori, date);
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

/* ------------------------------------------------------------
   Etapa 11: datele de cont (POST /auth/register și /auth/login).
   Parola NU se curăță cu trim: spațiile fac parte din ea.
   72 de caractere: bcrypt folosește doar primii 72 de octeți.
   ------------------------------------------------------------ */
const NUME_MAX = 100;
const EMAIL_MAX = 255;
const PAROLA_MIN = 6;
const PAROLA_MAX = 72;
// ceva@ceva.ceva, fără spații (verificare de formă, nu de existență)
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function verificaEmail(body, erori, date) {
  const v = body.email;
  if (typeof v !== "string" || v.trim() === "") {
    erori.push("email este obligatoriu");
  } else if (v.trim().length > EMAIL_MAX || !EMAIL_RE.test(v.trim())) {
    erori.push("email nu are un format valid");
  } else {
    date.email = v.trim().toLowerCase(); // Ana@X.ro și ana@x.ro sunt același cont
  }
}

export function valideazaRegister(body) {
  const erori = [];
  const date = {};
  verificaText(body, "nume", NUME_MAX, erori, date);
  verificaEmail(body, erori, date);
  const p = body.parola;
  if (typeof p !== "string" || p.length < PAROLA_MIN) {
    erori.push(`parola are minimum ${PAROLA_MIN} caractere`);
  } else if (Buffer.byteLength(p, "utf8") > PAROLA_MAX) {
    erori.push(`parola are maximum ${PAROLA_MAX} de caractere`);
  } else {
    date.parola = p;
  }
  // Trending: țara contului, cod de 2 litere; lipsă = România.
  // Dacă există în tabela tari se verifică în rută.
  const tara = body.tara ?? "RO";
  if (typeof tara !== "string" || !/^[A-Z]{2}$/.test(tara)) {
    erori.push("tara trebuie să fie un cod de țară din 2 litere (ex. RO)");
  } else {
    date.tara = tara;
  }
  return { erori, date };
}

export function valideazaLogin(body) {
  const erori = [];
  const date = {};
  verificaEmail(body, erori, date);
  if (typeof body.parola !== "string" || body.parola === "") {
    erori.push("parola este obligatorie");
  } else {
    date.parola = body.parola;
  }
  return { erori, date };
}

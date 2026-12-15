/* ============================================================
   CYBERWAVE // constants.js
   Etapa 8: valorile fixe și etichetele lor, într-un singur loc.
   Înainte erau copiate în PiesaForm, PiesaCard și Genuri; acum
   le folosesc și pagina de detaliu, deci stau aici.
   Etapa 9: valorile (flac/mp3/synth, genurile) trebuie să fie
   IDENTICE cu cele din backend/src/validation.js, altfel serverul
   refuză ce trimite formularul.
   Etapa 10: FORMATE = ENUM-ul format din database/schema.sql, iar
   GENURI = numele din tabela genuri (formularul ia genurile chiar
   de la server, prin GET /genuri; aici rămân pentru culori și filtre).
   ============================================================ */

/* Formatele audio: valoarea salvată pe server + textul din formular */
export const FORMATE = [
  { value: "flac", label: "FLAC (Lossless)" },
  { value: "mp3", label: "MP3 (320kbps)" },
  { value: "synth", label: "SYNTH (MIDI)" },
];

/* { flac: "FLAC", mp3: "MP3", synth: "SYNTH" }: textul de pe badge.
   Object.fromEntries transformă lista de perechi într-un obiect. */
export const ETICHETE_FORMAT = Object.fromEntries(
  FORMATE.map((f) => [f.value, f.value.toUpperCase()])
);

/* Genurile afișate direct pe rândul de filtre */
export const GENURI_PRINCIPALE = ["synthwave", "darksynth", "chiptune"];

/* Genurile ascunse în meniul derulant MORE */
export const GENURI_EXTRA = ["industrial", "vaporwave", "lo-fi", "drum&bass", "ambient"];

/* Toate genurile, în ordinea din formular */
export const GENURI = [...GENURI_PRINCIPALE, ...GENURI_EXTRA];

/* Etapa 10: genul unei piese fără gen (gen_id NULL în baza de date).
   api.js îl pune în locul lui null, ca afișarea să nu se strice. */
export const FARA_GEN = "unknown";

/* TRENDING: piesele din catalogul public au în aplicație id-ul
   CATALOG_OFFSET + id-ul din catalog, ca să nu se confunde cu piesele
   proprii (id-uri mici) sau cu cele generate în FOR_YOU. */
export const CATALOG_OFFSET = 1_000_000;

/* Perioadele clasamentului, cu eticheta din interfață */
export const PERIOADE_TRENDING = [
  { id: "24h", text: "24 ORE" },
  { id: "7d", text: "7 ZILE" },
  { id: "tot", text: "TOT TIMPUL" },
];

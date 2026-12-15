/* ============================================================
   CYBERWAVE // server.js
   Pornește API-ul. Aplicația (middleware, rute, erori) se
   construiește în app.js, ca să poată fi folosită și fără port.
   Etapa 10: încarcă .env și verifică legătura cu baza de date
   înainte de a primi cereri.
   Etapa 11: refuză să pornească fără JWT_SECRET (minimum 32 de caractere).
   Etapa 12: în Docker, baza de date poate avea nevoie de câteva
   secunde în plus la prima pornire, deci legătura se reîncearcă.
   ============================================================ */

import "dotenv/config"; // încarcă backend/.env când există (dezvoltare locală); în container nu există
import app from "./app.js";
import { pool } from "./db.js";

const PORT = Number(process.env.PORT) || 3001;

// Etapa 11: fără o cheie de semnare lungă, tokenurile s-ar putea falsifica
// (o cheie scurtă se ghicește prin încercări). Serverul nu pornește.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET lipsește sau are sub 32 de caractere (minimum 32 de caractere).");
  process.exit(1);
}

// Etapa 12: se reîncearcă legătura cu baza de date (10 încercări, la 3 secunde),
// în loc ca serverul să se oprească la prima eroare
async function asteaptaDb(incercari = 10, pauzaMs = 3000) {
  for (let i = 1; i <= incercari; i++) {
    try {
      await pool.query("SELECT 1");
      console.log("Conectat la MariaDB");
      return;
    } catch (err) {
      console.log(`Baza de date indisponibilă (${i}/${incercari}): ${err.message}`);
      await new Promise((r) => setTimeout(r, pauzaMs));
    }
  }
  console.error("Nu mă pot conecta la baza de date.");
  process.exit(1);
}

await asteaptaDb();

app.listen(PORT, () => {
  console.log(`API pornit pe portul ${PORT}`);
});

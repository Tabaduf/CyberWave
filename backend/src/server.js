/* ============================================================
   CYBERWAVE // server.js
   Pornește API-ul. Aplicația (middleware, rute, erori) se
   construiește în app.js, ca să poată fi folosită și fără port.
   Etapa 10: încarcă .env și verifică legătura cu baza de date
   înainte de a primi cereri.
   Etapa 11: refuză să pornească fără JWT_SECRET (minimum 32 de caractere).
   ============================================================ */

import "dotenv/config"; // încarcă backend/.env în process.env
import app from "./app.js";
import { pool } from "./db.js";

const PORT = Number(process.env.PORT) || 3001;

// Etapa 11: fără o cheie de semnare lungă, tokenurile s-ar putea falsifica
// (o cheie scurtă se ghicește prin încercări). Serverul nu pornește.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET lipsește sau are sub 32 de caractere (vezi backend/.env.example)");
  process.exit(1);
}

// Verifică legătura cu baza de date înainte de a primi cereri
try {
  await pool.query("SELECT 1");
  console.log("Conectat la MariaDB");
} catch (err) {
  console.error("Nu mă pot conecta la baza de date:", err.message);
  process.exit(1);
}

app.listen(PORT, () => {
  console.log(`API pornit pe http://localhost:${PORT}`);
});

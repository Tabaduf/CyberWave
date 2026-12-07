/* ============================================================
   CYBERWAVE // server.js
   Pornește API-ul. Aplicația (middleware, rute, erori) se
   construiește în app.js, ca să poată fi folosită și fără port.
   Etapa 10: încarcă .env și verifică legătura cu baza de date
   înainte de a primi cereri.
   ============================================================ */

import "dotenv/config"; // încarcă backend/.env în process.env
import app from "./app.js";
import { pool } from "./db.js";

const PORT = Number(process.env.PORT) || 3001;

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

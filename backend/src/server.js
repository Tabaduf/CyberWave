/* ============================================================
   CYBERWAVE // server.js
   Etapa 9: pornește API-ul. Aplicația (middleware, rute, erori)
   se construiește în app.js, ca să poată fi folosită și fără port.
   ============================================================ */

import app from "./app.js";

const PORT = Number(process.env.PORT) || 3001;

app.listen(PORT, () => {
  console.log(`API pornit pe http://localhost:${PORT}`);
});

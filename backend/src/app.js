/* ============================================================
   CYBERWAVE // app.js
   Etapa 9: aplicația Express care înlocuiește json-server.
   Ordinea contează: middleware-uri -> rute -> 404 -> erori.
   ============================================================ */

import express from "express";
import cors from "cors";
import pieseRouter from "./routes/piese.js";
import sugestiiRouter from "./routes/sugestii.js";
import playlisturiRouter from "./routes/playlisturi.js";

const app = express();

// CORS: browserul blochează cererile de pe :5173 către :3001
// dacă serverul nu spune explicit că le permite
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));

// Transformă corpul JSON al cererii în req.body
app.use(express.json());

// Verificare rapidă că serverul rulează
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// Resursele (aceleași adrese ca în db.json, deci frontendul nu se schimbă)
app.use("/piese", pieseRouter); // coada principală (resource din tw.json)
app.use("/sugestii", sugestiiRouter); // panoul RANDOM
app.use("/playlisturi", playlisturiRouter);

// Rută necunoscută
app.use((req, res) => {
  res.status(404).json({ error: "Ruta nu există" });
});

// Tratare centralizată a erorilor (Express 5 trimite aici și erorile async).
// next rămâne în listă: Express recunoaște funcția după cei 4 parametri.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // Corp JSON stricat (ex. virgulă lipsă): e vina clientului, deci 400
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Corpul cererii nu este JSON valid" });
  }
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: status === 500 ? "Eroare internă" : err.message });
});

export default app;

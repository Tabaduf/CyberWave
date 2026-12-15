/* ============================================================
   CYBERWAVE // app.js
   Aplicația Express (Etapa 9), legată de MariaDB în Etapa 10,
   cu conturi și rute protejate în Etapa 11.
   Ordinea contează: middleware-uri -> rute -> 404 -> erori.
   ============================================================ */

import express from "express";
import cors from "cors";
import pieseRouter from "./routes/piese.js";
import sugestiiRouter from "./routes/sugestii.js";
import playlisturiRouter from "./routes/playlisturi.js";
import genuriRouter from "./routes/genuri.js";
import authRouter from "./routes/auth.js";
import trendingRouter from "./routes/trending.js";
import { blocheazaVizitator, requireAuth } from "./middleware/auth.js";

const app = express();

// CORS: browserul blochează cererile de pe :5173 către :3001
// dacă serverul nu spune explicit că le permite.
// Etapa 11: credentials: true lasă browserul să trimită cookie-ul cu tokenul;
// merge doar cu o origine exactă (nu "*"), deci alt site nu primește răspunsurile.
app.use(
  cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173", credentials: true })
);

// Transformă corpul JSON al cererii în req.body
app.use(express.json());

// Verificare rapidă că serverul rulează
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// Etapa 11: conturile. Publice: register, login, vizitator, logout;
// /auth/me și restul își pun singure requireAuth.
app.use("/auth", authRouter);

// Etapa 11: TOATE resursele de date sunt protejate. requireAuth verifică
// tokenul (401 fără el), blocheazaVizitator lasă rolul vizitator doar să citească (403).
const protejat = [requireAuth, blocheazaVizitator];
app.use("/piese", protejat, pieseRouter); // coada principală (resource din tw.json)
app.use("/sugestii", protejat, sugestiiRouter); // panoul RANDOM
app.use("/playlisturi", protejat, playlisturiRouter);
app.use("/genuri", protejat, genuriRouter); // a doua tabelă (categories din tw.json)
app.use("/trending", protejat, trendingRouter); // clasamentele, catalogul public, ascultările

// Rută necunoscută
app.use((req, res) => {
  res.status(404).json({ error: "Ruta nu există" });
});

// Tratare centralizată a erorilor (Express 5 trimite aici și erorile rutelor async).
// next rămâne în listă: Express recunoaște funcția după cei 4 parametri.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  // Corp JSON stricat (ex. virgulă lipsă): e vina clientului, deci 400
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Corpul cererii nu este JSON valid" });
  }
  // Cheie străină invalidă: gen_id care nu există în tabela genuri
  if (err.code === "ER_NO_REFERENCED_ROW_2") {
    return res.status(400).json({ error: "Genul nu există" });
  }
  // Valoare unică repetată: un playlist cu un nume care există deja
  if (err.code === "ER_DUP_ENTRY") {
    return res.status(400).json({ error: "Există deja un element cu acest nume" });
  }
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: status === 500 ? "Eroare internă" : err.message });
});

export default app;

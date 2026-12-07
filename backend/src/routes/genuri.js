/* ============================================================
   CYBERWAVE // routes/genuri.js
   Etapa 10: a doua tabelă (categoriile din ghid). Lista comună de
   genuri, folosită de select-ul din formular (cheia categories
   din tw.json).
   ============================================================ */

import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

// GET /genuri (în ordinea id-urilor, aceeași ca GENURI din constants.js)
router.get("/", async (req, res) => {
  const [rows] = await pool.query("SELECT id, nume FROM genuri ORDER BY id");
  res.json(rows);
});

export default router;

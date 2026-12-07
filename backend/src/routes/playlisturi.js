/* ============================================================
   CYBERWAVE // routes/playlisturi.js
   Etapa 10: playlisturile, în tabela playlisturi.
   Lista pieselor stă în coloana JSON piese_ids, pentru că un
   playlist poate conține și piese generate local în FOR_YOU,
   care nu sunt în tabela piese. API-ul o trimite ca pieseIds,
   la fel ca până acum.
   ============================================================ */

import { Router } from "express";
import { pool } from "../db.js";
import { parseId, valideazaPlaylist } from "../validation.js";
import { DEMO_USER_ID } from "./piese.js";

const router = Router();

// JOIN cu genuri, ca răspunsul să conțină și numele genului
const SELECT_PLAYLIST = `
  SELECT pl.id, pl.nume, pl.gen_id, g.nume AS gen, pl.piese_ids, pl.created_at
  FROM playlisturi pl
  LEFT JOIN genuri g ON g.id = pl.gen_id
`;

// În MariaDB, JSON este text: se transformă înapoi în listă
function mapPlaylist(row) {
  const { piese_ids, ...rest } = row;
  const ids = typeof piese_ids === "string" ? JSON.parse(piese_ids) : piese_ids;
  return { ...rest, pieseIds: ids ?? [] };
}

// Câmpurile validate -> coloanele tabelei (pieseIds se salvează ca text JSON)
function coloaneDin(date) {
  const coloane = {};
  if (date.nume !== undefined) coloane.nume = date.nume;
  if (date.gen_id !== undefined) coloane.gen_id = date.gen_id;
  if (date.pieseIds !== undefined) coloane.piese_ids = JSON.stringify(date.pieseIds);
  return coloane;
}

async function getPlaylist(id, userId) {
  const [rows] = await pool.query(`${SELECT_PLAYLIST} WHERE pl.id = ? AND pl.user_id = ?`, [
    id,
    userId,
  ]);
  return rows.length ? mapPlaylist(rows[0]) : null;
}

// Validează :id și încarcă playlistul, sau răspunde cu 400 / 404
async function loadPlaylist(req, res) {
  const id = parseId(req.params.id);
  if (!id) {
    res.status(400).json({ error: "Id invalid" });
    return null;
  }
  const playlist = await getPlaylist(id, DEMO_USER_ID);
  if (!playlist) {
    res.status(404).json({ error: "Playlistul nu există" });
    return null;
  }
  return playlist;
}

// GET /playlisturi
router.get("/", async (req, res) => {
  const [rows] = await pool.query(`${SELECT_PLAYLIST} WHERE pl.user_id = ? ORDER BY pl.id`, [
    DEMO_USER_ID,
  ]);
  res.json(rows.map(mapPlaylist));
});

// GET /playlisturi/:id
router.get("/:id", async (req, res) => {
  const playlist = await loadPlaylist(req, res);
  if (playlist) res.json(playlist);
});

// POST /playlisturi
router.post("/", async (req, res) => {
  const { erori, date } = valideazaPlaylist(req.body ?? {});
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }
  const c = coloaneDin(date);
  const [result] = await pool.query(
    "INSERT INTO playlisturi (user_id, nume, gen_id, piese_ids) VALUES (?, ?, ?, ?)",
    [DEMO_USER_ID, c.nume, c.gen_id, c.piese_ids]
  );
  res.status(201).json(await getPlaylist(result.insertId, DEMO_USER_ID));
});

// PATCH /playlisturi/:id (modificare parțială)
router.patch("/:id", async (req, res) => {
  const playlist = await loadPlaylist(req, res);
  if (!playlist) return;

  const { erori, date } = valideazaPlaylist(req.body ?? {}, { partial: true });
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }
  const c = coloaneDin(date);
  const coloane = Object.keys(c); // doar coloanele cunoscute, nu ce trimite clientul
  if (coloane.length === 0) {
    return res.status(400).json({ error: "Nimic de actualizat" });
  }
  const set = coloane.map((col) => `${col} = ?`).join(", ");
  await pool.query(`UPDATE playlisturi SET ${set} WHERE id = ? AND user_id = ?`, [
    ...coloane.map((col) => c[col]),
    playlist.id,
    DEMO_USER_ID,
  ]);
  res.json(await getPlaylist(playlist.id, DEMO_USER_ID));
});

// DELETE /playlisturi/:id
router.delete("/:id", async (req, res) => {
  const playlist = await loadPlaylist(req, res);
  if (!playlist) return;
  await pool.query("DELETE FROM playlisturi WHERE id = ? AND user_id = ?", [
    playlist.id,
    DEMO_USER_ID,
  ]);
  res.status(204).end();
});

export default router;

/* ============================================================
   CYBERWAVE // routes/piese.js
   Etapa 10: rutele pieselor, pe baza de date MariaDB.

   Coada (/piese) și panoul RANDOM (/sugestii) stau în aceeași
   tabelă, piese, deosebite de coloana sursa ('coada' / 'random').
   Aceeași funcție construiește routerul pentru amândouă.

     GET    /           - lista                       200
     GET    /:id        - o piesă                     200 / 400 / 404
     POST   /           - adăugare (id de la server)  201 / 400
     PATCH  /:id        - modificare parțială         200 / 400 / 404
     DELETE /:id        - ștergere, fără corp         204 / 400 / 404

   Etapa 11: rutele sunt protejate (requireAuth), iar fiecare
   interogare filtrează după req.user.id, din tokenul verificat.

   REGULA ETAPEI: nicio valoare primită de la client nu ajunge în
   textul SQL. Toate valorile trec prin semnul întrebării (?).
   ============================================================ */

import { Router } from "express";
import { pool } from "../db.js";
import { parseId, valideazaPiesa } from "../validation.js";

// Etapa 11: utilizatorul vine din token (req.user, pus de requireAuth în app.js).
// Fiecare interogare are user_id = req.user.id: piesa altui cont dă 404,
// exact ca una care nu există (nu aflăm nici măcar că există).

// JOIN cu genuri, ca răspunsul să conțină și numele genului (gen),
// pe care frontendul îl folosește pentru culori și filtre.
// LEFT JOIN păstrează și piesele fără gen (gen_id NULL -> gen NULL).
const SELECT_PIESA = `
  SELECT p.id, p.titlu, p.redata, p.format, p.gen_id, g.nume AS gen,
         p.bpm, p.durata, p.liked, p.cover, p.catalog_id, p.created_at
  FROM piese p
  LEFT JOIN genuri g ON g.id = p.gen_id
`;

// MariaDB întoarce BOOLEAN ca 0 sau 1; frontendul așteaptă true / false
function mapPiesa(row) {
  return { ...row, redata: Boolean(row.redata), liked: Boolean(row.liked) };
}

/* sursa:    'coada' pentru /piese, 'random' pentru /sugestii
   mesaj404: textul trimis când piesa nu există */
export function creeazaRouterPiese(sursa, mesaj404) {
  const router = Router();

  async function getPiesa(id, userId) {
    const [rows] = await pool.query(
      `${SELECT_PIESA} WHERE p.id = ? AND p.user_id = ? AND p.sursa = ?`,
      [id, userId, sursa]
    );
    return rows.length ? mapPiesa(rows[0]) : null;
  }

  // Validează :id și încarcă piesa, sau răspunde cu 400 / 404
  async function loadPiesa(req, res) {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Id invalid" });
      return null;
    }
    const piesa = await getPiesa(id, req.user.id);
    if (!piesa) {
      res.status(404).json({ error: mesaj404 });
      return null;
    }
    return piesa;
  }

  // GET / (ordinea cozii de redare: după id, ca până acum)
  router.get("/", async (req, res) => {
    const [rows] = await pool.query(
      `${SELECT_PIESA} WHERE p.user_id = ? AND p.sursa = ? ORDER BY p.id ASC`,
      [req.user.id, sursa]
    );
    res.json(rows.map(mapPiesa));
  });

  // GET /:id
  router.get("/:id", async (req, res) => {
    const piesa = await loadPiesa(req, res);
    if (piesa) res.json(piesa);
  });

  // POST / (o cerere fără corp devine {} și ajunge la validare)
  router.post("/", async (req, res) => {
    const { erori, date } = valideazaPiesa(req.body ?? {});
    if (erori.length > 0) {
      return res.status(400).json({ error: erori.join("; ") });
    }
    // Trending: copia unei piese din catalog trebuie să trimită spre o piesă
    // care există (altfel cheia străină ar da un mesaj despre gen)
    if (date.catalog_id !== null) {
      const [c] = await pool.query("SELECT id FROM catalog WHERE id = ?", [date.catalog_id]);
      if (c.length === 0) return res.status(400).json({ error: "Piesa din catalog nu există" });
    }
    // Semnele de întrebare țin datele în afara textului SQL: fără SQL injection
    const [result] = await pool.query(
      `INSERT INTO piese (user_id, gen_id, catalog_id, sursa, titlu, redata, format, bpm, durata, liked, cover)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        date.gen_id,
        date.catalog_id,
        sursa,
        date.titlu,
        date.redata,
        date.format,
        date.bpm,
        date.durata,
        date.liked,
        date.cover,
      ]
    );
    // Se întoarce piesa citită din baza de date (cu numele genului, prin JOIN)
    res.status(201).json(await getPiesa(result.insertId, req.user.id));
  });

  // PATCH /:id (modificare parțială: se schimbă doar câmpurile trimise)
  router.patch("/:id", async (req, res) => {
    const piesa = await loadPiesa(req, res);
    if (!piesa) return;

    const { erori, date } = valideazaPiesa(req.body ?? {}, { partial: true });
    if (erori.length > 0) {
      return res.status(400).json({ error: erori.join("; ") });
    }

    // Numele coloanelor vin din cheile validate de valideazaPiesa (lista albă),
    // nu din ce trimite clientul; valorile rămân parametri.
    const coloane = Object.keys(date);
    if (coloane.length === 0) {
      return res.status(400).json({ error: "Nimic de actualizat" });
    }
    const set = coloane.map((col) => `${col} = ?`).join(", ");
    await pool.query(
      `UPDATE piese SET ${set} WHERE id = ? AND user_id = ? AND sursa = ?`,
      [...coloane.map((col) => date[col]), piesa.id, req.user.id, sursa]
    );
    res.json(await getPiesa(piesa.id, req.user.id));
  });

  // DELETE /:id
  router.delete("/:id", async (req, res) => {
    const piesa = await loadPiesa(req, res);
    if (!piesa) return;
    await pool.query("DELETE FROM piese WHERE id = ? AND user_id = ? AND sursa = ?", [
      piesa.id,
      req.user.id,
      sursa,
    ]);
    res.status(204).end();
  });

  return router;
}

// /piese: coada principală (resource din tw.json)
export default creeazaRouterPiese("coada", "Piesa nu există");

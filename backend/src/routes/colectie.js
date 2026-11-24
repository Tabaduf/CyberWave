/* ============================================================
   CYBERWAVE // routes/colectie.js
   Etapa 9: cele cinci rute REST pentru o colecție din memorie.
   /piese, /sugestii și /playlisturi au exact aceleași operații,
   deci le construiește aceeași funcție (fără cod copiat de 3 ori).

     GET    /           - lista                    200
     GET    /:id        - un element               200 / 400 / 404
     POST   /           - adăugare (id de la server) 201 / 400
     PATCH  /:id        - modificare parțială      200 / 400 / 404
     DELETE /:id        - ștergere, fără corp      204 / 400 / 404

   Toate erorile au aceeași formă: { error: "..." }.
   ============================================================ */

import { Router } from "express";
import { parseId } from "../validation.js";

/* dateInitiale: elementele de pornire (se copiază, ca să nu fie modificate)
   valideaza:    funcția din validation.js pentru entitatea colecției
   mesaj404:     textul trimis când id-ul nu există */
export function creeazaRouter({ dateInitiale, valideaza, mesaj404 }) {
  const router = Router();

  // Etapa 9: datele stau în memorie și se pierd la repornire (Etapa 10 le mută în MariaDB)
  const elemente = dateInitiale.map((e) => structuredClone(e));
  let nextId = elemente.reduce((max, e) => Math.max(max, e.id), 0) + 1;

  // Validează :id și găsește elementul, sau răspunde cu 400 / 404
  function gasesteIndex(req, res) {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: "Id invalid" });
      return -1;
    }
    const index = elemente.findIndex((e) => e.id === id);
    if (index === -1) {
      res.status(404).json({ error: mesaj404 });
    }
    return index;
  }

  // GET /
  router.get("/", (req, res) => {
    res.json(elemente);
  });

  // GET /:id
  router.get("/:id", (req, res) => {
    const index = gasesteIndex(req, res);
    if (index === -1) return;
    res.json(elemente[index]);
  });

  // POST / (o cerere fără corp devine {} și ajunge la validare)
  router.post("/", (req, res) => {
    const { erori, date } = valideaza(req.body ?? {});
    if (erori.length > 0) {
      return res.status(400).json({ error: erori.join("; ") });
    }
    const element = { id: nextId++, ...date };
    elemente.push(element);
    res.status(201).json(element);
  });

  // PATCH /:id (modificare parțială: se schimbă doar câmpurile trimise)
  router.patch("/:id", (req, res) => {
    const index = gasesteIndex(req, res);
    if (index === -1) return;
    const { erori, date } = valideaza(req.body ?? {}, { partial: true });
    if (erori.length > 0) {
      return res.status(400).json({ error: erori.join("; ") });
    }
    elemente[index] = { ...elemente[index], ...date };
    res.json(elemente[index]);
  });

  // DELETE /:id
  router.delete("/:id", (req, res) => {
    const index = gasesteIndex(req, res);
    if (index === -1) return;
    elemente.splice(index, 1);
    res.status(204).end();
  });

  return router;
}

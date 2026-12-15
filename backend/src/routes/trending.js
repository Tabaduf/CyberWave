/* ============================================================
   CYBERWAVE // routes/trending.js
   TRENDING (sugestia profesorului, după Etapa 12): clasamente ca
   la Spotify Charts, din catalogul public și ascultările lui.

     GET    /trending/catalog            - catalogul + playlisturile publice
     GET    /trending/harta              - genul dominant pe regiuni și țări
     GET    /trending/piese/:id          - detaliul unei piese din catalog
     POST   /trending/piese/:id/like     - ♥            200 / 404
     DELETE /trending/piese/:id/like     - scoate ♥     200 / 404
     POST   /trending/ascultari          - o ascultare reală   201 / 200 / 400 / 404
     GET    /trending/:tip               - clasamentul: piese | playlisturi | artisti | genuri

   Filtre (query string, toate opționale):
     regiune=EU  tara=RO  gen=darksynth  perioada=24h|7d|tot  limita=1..50

   Ceasul clasamentului: ascultările simulate au fost generate o singură
   dată (database/02-trending.sql), deci „ultimele 24 de ore” se măsoară
   față de cea mai nouă ascultare simulată (ref), nu față de ora de acum.
   Fereastra curentă nu are limită în viitor: ascultările reale, făcute
   oricând după generare, intră mereu în ea. Perioada anterioară, de
   aceeași lungime, dă săgețile ▲▼.

   Toate rutele trec prin requireAuth (app.js); vizitatorul poate citi,
   dar POST / DELETE primesc 403 (blocheazaVizitator), deci ascultările
   și like-urile lui nu ajung în clasament.
   ============================================================ */

import { Router } from "express";
import { pool } from "../db.js";
import { parseId } from "../validation.js";

const router = Router();

const PERIOADE = { "24h": 24, "7d": 24 * 7, tot: null };
const TIPURI = ["piese", "playlisturi", "artisti", "genuri"];
const PRAG_SECUNDE = 30; // o ascultare se numără după 30 s (sau toată piesa, dacă e mai scurtă)
const PAUZA_MINUTE = 10; // aceeași piesă, același cont: cel mult o dată la 10 minute

/* ---------- Filtrele: valori din liste albe, verificate în baza de date ---------- */

async function citesteFiltre(query) {
  const erori = [];
  const filtre = { regiuneId: null, taraId: null, genId: null };

  const perioada = query.perioada ?? "7d";
  if (!(perioada in PERIOADE)) erori.push("perioada trebuie să fie una din: 24h, 7d, tot");

  let limita = 20;
  if (query.limita !== undefined) {
    limita = Number(query.limita);
    if (!Number.isInteger(limita) || limita < 1 || limita > 50) {
      erori.push("limita trebuie să fie un număr întreg între 1 și 50");
    }
  }

  if (query.regiune !== undefined) {
    const [r] = await pool.query("SELECT id FROM regiuni WHERE cod = ?", [String(query.regiune)]);
    if (r.length === 0) erori.push("Regiunea nu există");
    else filtre.regiuneId = r[0].id;
  }
  if (query.tara !== undefined) {
    const [t] = await pool.query("SELECT id, regiune_id FROM tari WHERE cod = ?", [String(query.tara)]);
    if (t.length === 0) erori.push("Țara nu există");
    else if (filtre.regiuneId && t[0].regiune_id !== filtre.regiuneId) {
      erori.push("Țara nu face parte din regiunea aleasă");
    } else filtre.taraId = t[0].id;
  }
  if (query.gen !== undefined) {
    const [g] = await pool.query("SELECT id FROM genuri WHERE nume = ?", [String(query.gen)]);
    if (g.length === 0) erori.push("Genul nu există");
    else filtre.genId = g[0].id;
  }

  return { erori, filtre, perioada, limita };
}

// Ferestrele de timp ale perioadei: [start, ∞) acum și [startAnterior, start) înainte
async function ferestre(perioada) {
  const [[{ ref }]] = await pool.query(
    "SELECT COALESCE(MAX(created_at), NOW()) AS ref FROM ascultari WHERE simulata = TRUE"
  );
  const ore = PERIOADE[perioada];
  if (ore === null) return { ref, start: new Date(0), anterior: null };
  const start = new Date(ref.getTime() - ore * 3600 * 1000);
  const startAnterior = new Date(ref.getTime() - 2 * ore * 3600 * 1000);
  return { ref, start, anterior: { de: startAnterior, pana: start } };
}

/* ---------- Clasamentul generic ----------
   cheie:     coloana după care se grupează (c.id, c.artist_id, c.gen_id, pl.id)
   sursa:     JOIN-ul spre catalog sau spre playlisturile publice
   coloanaGen: unde se aplică filtrul de gen
   Textul SQL se construiește doar din bucățile de mai jos, scrise în cod;
   toate valorile venite de la client merg ca parametri (?). */
const SURSE = {
  piese: { cheie: "c.id", join: "JOIN catalog c ON c.id = a.catalog_id", gen: "c.gen_id" },
  artisti: { cheie: "c.artist_id", join: "JOIN catalog c ON c.id = a.catalog_id", gen: "c.gen_id" },
  genuri: { cheie: "c.gen_id", join: "JOIN catalog c ON c.id = a.catalog_id", gen: null },
  playlisturi: {
    cheie: "pl.id",
    join: "JOIN playlisturi_publice pl ON pl.id = a.playlist_id",
    gen: "pl.gen_id",
  },
};

function conditii(sursa, filtre) {
  let sql = "";
  const params = [];
  if (filtre.regiuneId) {
    sql += " AND t.regiune_id = ?";
    params.push(filtre.regiuneId);
  }
  if (filtre.taraId) {
    sql += " AND t.id = ?";
    params.push(filtre.taraId);
  }
  if (filtre.genId && sursa.gen) {
    sql += ` AND ${sursa.gen} = ?`;
    params.push(filtre.genId);
  }
  return { sql, params };
}

async function clasament(tip, filtre, fer, limita) {
  const sursa = SURSE[tip];
  const f = conditii(sursa, filtre);
  const baza = `FROM ascultari a ${sursa.join} JOIN tari t ON t.id = a.tara_id WHERE 1 = 1${f.sql}`;
  // Fără perioadă anterioară („tot”): fereastra imposibilă dă o listă goală
  const de = fer.anterior ? fer.anterior.de : new Date(0);
  const pana = fer.anterior ? fer.anterior.pana : new Date(0);

  const [rows] = await pool.query(
    `WITH cur AS (
       SELECT ${sursa.cheie} AS k, COUNT(*) AS n ${baza} AND a.created_at > ? GROUP BY ${sursa.cheie}
     ), prev AS (
       SELECT ${sursa.cheie} AS k, COUNT(*) AS n ${baza}
         AND a.created_at > ? AND a.created_at <= ? GROUP BY ${sursa.cheie}
     ), rc AS (
       SELECT k, n, ROW_NUMBER() OVER (ORDER BY n DESC, k) AS poz FROM cur
     ), rp AS (
       SELECT k, ROW_NUMBER() OVER (ORDER BY n DESC, k) AS poz FROM prev
     )
     SELECT rc.k, rc.n, rc.poz, rp.poz AS poz_anterioara,
            (SELECT SUM(n) FROM cur) AS total
     FROM rc LEFT JOIN rp ON rp.k = rc.k
     ORDER BY rc.poz
     LIMIT ?`,
    [...f.params, fer.start, ...f.params, de, pana, limita]
  );
  return rows.map((r) => ({
    k: r.k,
    n: Number(r.n),
    poz: Number(r.poz),
    total: Number(r.total),
    poz_anterioara: r.poz_anterioara === null ? null : Number(r.poz_anterioara),
  }));
}

// ▲3 / ▼1 / = / NEW (sau null pentru „tot”, unde nu există perioadă anterioară)
function schimbare(rand, comparabil) {
  if (!comparabil) return null;
  if (rand.poz_anterioara === null) return "NEW";
  return rand.poz_anterioara - rand.poz; // pozitiv = a urcat
}

/* ---------- Detaliile elementelor din clasament ---------- */

const SELECT_CATALOG = `
  SELECT c.id, c.titlu, c.format, c.bpm, c.durata, c.gen_id, g.nume AS gen,
         ar.id AS artist_id, ar.nume AS artist, ta.cod AS tara_artist, ta.nume AS tara_artist_nume,
         (SELECT COUNT(*) FROM like_catalog lc WHERE lc.catalog_id = c.id) AS likes,
         EXISTS (SELECT 1 FROM like_catalog lc WHERE lc.catalog_id = c.id AND lc.user_id = ?) AS liked
  FROM catalog c
  JOIN artisti ar ON ar.id = c.artist_id
  JOIN tari ta ON ta.id = ar.tara_id
  JOIN genuri g ON g.id = c.gen_id
`;

function mapCatalog(row) {
  return { ...row, likes: Number(row.likes), liked: Boolean(row.liked) };
}

async function detalii(tip, ids, userId) {
  if (ids.length === 0) return new Map();
  let rows;
  if (tip === "piese") {
    [rows] = await pool.query(`${SELECT_CATALOG} WHERE c.id IN (?)`, [userId, ids]);
    rows = rows.map(mapCatalog);
  } else if (tip === "artisti") {
    [rows] = await pool.query(
      `SELECT ar.id, ar.nume, ar.gen_id, g.nume AS gen, t.cod AS tara, t.nume AS tara_nume,
              (SELECT COUNT(*) FROM catalog c WHERE c.artist_id = ar.id) AS nr_piese
       FROM artisti ar JOIN genuri g ON g.id = ar.gen_id JOIN tari t ON t.id = ar.tara_id
       WHERE ar.id IN (?)`,
      [ids]
    );
  } else if (tip === "genuri") {
    [rows] = await pool.query("SELECT id, nume, nume AS gen FROM genuri WHERE id IN (?)", [ids]);
  } else {
    [rows] = await pool.query(
      `SELECT pl.id, pl.nume, pl.descriere, pl.gen_id, g.nume AS gen,
              (SELECT COUNT(*) FROM playlist_publice_piese pp WHERE pp.playlist_id = pl.id) AS nr_piese
       FROM playlisturi_publice pl JOIN genuri g ON g.id = pl.gen_id
       WHERE pl.id IN (?)`,
      [ids]
    );
  }
  return new Map(rows.map((r) => [r.id, r]));
}

/* ---------- GET /trending/catalog ----------
   Toate piesele publice (cu ♥ al contului curent) și playlisturile publice,
   cu piesele lor în ordine. Frontendul le încarcă o dată, ca să le poată
   pune pe disc, în LIKED_SONGS sau în playlisturile proprii. */
router.get("/catalog", async (req, res) => {
  const [piese] = await pool.query(`${SELECT_CATALOG} ORDER BY c.id`, [req.user.id]);
  const [pl] = await pool.query(
    `SELECT pl.id, pl.nume, pl.descriere, pl.gen_id, g.nume AS gen
     FROM playlisturi_publice pl JOIN genuri g ON g.id = pl.gen_id ORDER BY pl.id`
  );
  const [legaturi] = await pool.query(
    "SELECT playlist_id, catalog_id FROM playlist_publice_piese ORDER BY playlist_id, pozitie"
  );
  res.json({
    piese: piese.map(mapCatalog),
    playlisturi: pl.map((p) => ({
      ...p,
      pieseIds: legaturi.filter((l) => l.playlist_id === p.id).map((l) => l.catalog_id),
    })),
  });
});

/* ---------- GET /trending/harta ----------
   Pentru fiecare regiune și țară: câte ascultări, genul dominant și cât la sută
   din ascultări are el. Se calculează din tabelul (țară, gen) -> număr. */
router.get("/harta", async (req, res) => {
  const { erori, perioada } = await citesteFiltre({ perioada: req.query.perioada });
  if (erori.length > 0) return res.status(400).json({ error: erori.join("; ") });
  const fer = await ferestre(perioada);

  const [tari] = await pool.query(
    `SELECT t.id, t.cod, t.nume, t.regiune_id, r.cod AS regiune_cod, r.nume AS regiune_nume
     FROM tari t JOIN regiuni r ON r.id = t.regiune_id ORDER BY r.id, t.id`
  );
  const [randuri] = await pool.query(
    `SELECT a.tara_id, g.nume AS gen, COUNT(*) AS n
     FROM ascultari a JOIN catalog c ON c.id = a.catalog_id JOIN genuri g ON g.id = c.gen_id
     WHERE a.created_at > ?
     GROUP BY a.tara_id, g.nume`,
    [fer.start]
  );

  // { gen: număr } -> genul cu cele mai multe ascultări și procentul lui
  const dominant = (numere) => {
    const total = Object.values(numere).reduce((s, n) => s + n, 0);
    const [gen, n] = Object.entries(numere).sort((x, y) => y[1] - x[1])[0] ?? [null, 0];
    return { total, gen_dominant: gen, procent: total ? Math.round((n / total) * 100) : 0 };
  };

  const regiuni = new Map();
  for (const t of tari) {
    const numere = {};
    for (const r of randuri.filter((x) => x.tara_id === t.id)) numere[r.gen] = Number(r.n);
    if (!regiuni.has(t.regiune_id)) {
      regiuni.set(t.regiune_id, { cod: t.regiune_cod, nume: t.regiune_nume, numere: {}, tari: [] });
    }
    const reg = regiuni.get(t.regiune_id);
    for (const [gen, n] of Object.entries(numere)) reg.numere[gen] = (reg.numere[gen] ?? 0) + n;
    reg.tari.push({ cod: t.cod, nume: t.nume, ...dominant(numere) });
  }

  res.json({
    perioada,
    regiuni: [...regiuni.values()].map(({ numere, ...reg }) => ({ ...reg, ...dominant(numere) })),
  });
});

/* ---------- GET /trending/piese/:id ----------
   Detaliul unei piese din catalog: ascultări pe țări, locul global și în
   fiecare regiune, playlisturile publice care o conțin. */
router.get("/piese/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "Id invalid" });
  const { erori, perioada } = await citesteFiltre({ perioada: req.query.perioada });
  if (erori.length > 0) return res.status(400).json({ error: erori.join("; ") });

  const [rows] = await pool.query(`${SELECT_CATALOG} WHERE c.id = ?`, [req.user.id, id]);
  if (rows.length === 0) return res.status(404).json({ error: "Piesa nu există în catalog" });
  const fer = await ferestre(perioada);

  const [peTari] = await pool.query(
    `SELECT t.cod, t.nume, COUNT(*) AS n
     FROM ascultari a JOIN tari t ON t.id = a.tara_id
     WHERE a.catalog_id = ? AND a.created_at > ?
     GROUP BY t.id ORDER BY n DESC, t.id`,
    [id, fer.start]
  );
  // Locul piesei în fiecare regiune: clasament pe regiune (PARTITION BY), apoi piesa
  const [peRegiuni] = await pool.query(
    `WITH x AS (
       SELECT t.regiune_id AS r, a.catalog_id AS k, COUNT(*) AS n
       FROM ascultari a JOIN tari t ON t.id = a.tara_id
       WHERE a.catalog_id IS NOT NULL AND a.created_at > ?
       GROUP BY t.regiune_id, a.catalog_id
     ), y AS (
       SELECT r, k, n, ROW_NUMBER() OVER (PARTITION BY r ORDER BY n DESC, k) AS poz FROM x
     )
     SELECT rg.cod, rg.nume, y.poz, y.n FROM y JOIN regiuni rg ON rg.id = y.r
     WHERE y.k = ? ORDER BY rg.id`,
    [fer.start, id]
  );
  const [global] = await pool.query(
    `WITH x AS (
       SELECT catalog_id AS k, COUNT(*) AS n FROM ascultari
       WHERE catalog_id IS NOT NULL AND created_at > ? GROUP BY catalog_id
     )
     SELECT poz, n FROM (SELECT k, n, ROW_NUMBER() OVER (ORDER BY n DESC, k) AS poz FROM x) y
     WHERE k = ?`,
    [fer.start, id]
  );
  const [playlisturi] = await pool.query(
    `SELECT pl.id, pl.nume, g.nume AS gen FROM playlist_publice_piese pp
     JOIN playlisturi_publice pl ON pl.id = pp.playlist_id JOIN genuri g ON g.id = pl.gen_id
     WHERE pp.catalog_id = ? ORDER BY pl.id`,
    [id]
  );
  const [[eu]] = await pool.query(
    "SELECT COUNT(*) AS n FROM ascultari WHERE catalog_id = ? AND user_id = ?",
    [id, req.user.id]
  );

  res.json({
    perioada,
    piesa: mapCatalog(rows[0]),
    ascultari: peTari.reduce((s, r) => s + Number(r.n), 0),
    ascultariMele: Number(eu.n),
    pozitieGlobala: global[0] ? Number(global[0].poz) : null,
    peTari: peTari.map((r) => ({ ...r, n: Number(r.n) })),
    peRegiuni: peRegiuni.map((r) => ({ ...r, poz: Number(r.poz), n: Number(r.n) })),
    playlisturi,
  });
});

/* ---------- ♥ pe o piesă din catalog ---------- */
async function raspunsLike(res, catalogId, userId) {
  const [[r]] = await pool.query(
    `SELECT COUNT(*) AS likes,
            SUM(user_id = ?) AS al_meu
     FROM like_catalog WHERE catalog_id = ?`,
    [userId, catalogId]
  );
  res.json({ id: catalogId, likes: Number(r.likes), liked: Number(r.al_meu) > 0 });
}

async function exista(catalogId) {
  const [c] = await pool.query("SELECT id FROM catalog WHERE id = ?", [catalogId]);
  return c.length > 0;
}

router.post("/piese/:id/like", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "Id invalid" });
  if (!(await exista(id))) return res.status(404).json({ error: "Piesa nu există în catalog" });
  // INSERT IGNORE: al doilea ♥ pe aceeași piesă nu e o eroare
  await pool.query("INSERT IGNORE INTO like_catalog (user_id, catalog_id) VALUES (?, ?)", [
    req.user.id,
    id,
  ]);
  await raspunsLike(res, id, req.user.id);
});

router.delete("/piese/:id/like", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: "Id invalid" });
  if (!(await exista(id))) return res.status(404).json({ error: "Piesa nu există în catalog" });
  await pool.query("DELETE FROM like_catalog WHERE user_id = ? AND catalog_id = ?", [
    req.user.id,
    id,
  ]);
  await raspunsLike(res, id, req.user.id);
});

/* ---------- POST /trending/ascultari ----------
   { catalog_id, secunde } sau { playlist_id, secunde }
   Regulile sunt verificate AICI, nu doar în browser:
     - minimum 30 de secunde ascultate (sau toată piesa, dacă e mai scurtă);
     - aceeași piesă / același playlist, același cont: cel mult o dată la 10 minute
       (a doua cerere primește 200 cu numarata: false, nu o eroare);
     - țara este cea din contul utilizatorului, nu una trimisă de client. */
router.post("/ascultari", async (req, res) => {
  const body = req.body ?? {};
  const catalogId = body.catalog_id ?? null;
  const playlistId = body.playlist_id ?? null;
  const secunde = body.secunde;

  const erori = [];
  if ((catalogId === null) === (playlistId === null)) {
    erori.push("Trimite fie catalog_id, fie playlist_id");
  }
  for (const [nume, v] of [["catalog_id", catalogId], ["playlist_id", playlistId]]) {
    if (v !== null && (!Number.isInteger(v) || v <= 0)) erori.push(`${nume} trebuie să fie un id valid`);
  }
  if (typeof secunde !== "number" || !Number.isFinite(secunde) || secunde < 0 || secunde > 86400) {
    erori.push("secunde trebuie să fie un număr între 0 și 86400");
  }
  if (erori.length > 0) return res.status(400).json({ error: erori.join("; ") });

  // Pragul: 30 s, sau durata piesei dacă e mai scurtă (cu o secundă toleranță)
  let prag = PRAG_SECUNDE;
  if (catalogId !== null) {
    const [c] = await pool.query("SELECT durata FROM catalog WHERE id = ?", [catalogId]);
    if (c.length === 0) return res.status(404).json({ error: "Piesa nu există în catalog" });
    prag = Math.min(PRAG_SECUNDE, c[0].durata) - 1;
  } else {
    const [p] = await pool.query("SELECT id FROM playlisturi_publice WHERE id = ?", [playlistId]);
    if (p.length === 0) return res.status(404).json({ error: "Playlistul nu există" });
  }
  if (secunde < prag) {
    return res.status(400).json({ error: `O ascultare se numără după minimum ${PRAG_SECUNDE} de secunde` });
  }

  const coloana = catalogId !== null ? "catalog_id" : "playlist_id";
  const tinta = catalogId ?? playlistId;
  const [recent] = await pool.query(
    `SELECT 1 FROM ascultari
     WHERE user_id = ? AND ${coloana} = ? AND created_at > NOW() - INTERVAL ${PAUZA_MINUTE} MINUTE
     LIMIT 1`,
    [req.user.id, tinta]
  );
  if (recent.length > 0) {
    return res.json({
      numarata: false,
      motiv: `Ai mai ascultat-o în ultimele ${PAUZA_MINUTE} minute; se numără o singură dată`,
    });
  }

  const [[u]] = await pool.query("SELECT tara_id FROM users WHERE id = ?", [req.user.id]);
  await pool.query(
    `INSERT INTO ascultari (${coloana}, tara_id, user_id, simulata) VALUES (?, ?, ?, FALSE)`,
    [tinta, u.tara_id, req.user.id]
  );
  res.status(201).json({ numarata: true });
});

/* ---------- GET /trending/:tip ---------- */
router.get("/:tip", async (req, res) => {
  const { tip } = req.params;
  if (!TIPURI.includes(tip)) {
    return res.status(404).json({ error: "Clasamentul nu există (piese, playlisturi, artisti, genuri)" });
  }
  const { erori, filtre, perioada, limita } = await citesteFiltre(req.query);
  if (erori.length > 0) return res.status(400).json({ error: erori.join("; ") });

  const fer = await ferestre(perioada);
  const randuri = await clasament(tip, filtre, fer, limita);
  const info = await detalii(tip, randuri.map((r) => r.k), req.user.id);
  const total = randuri[0]?.total ?? 0;

  res.json({
    tip,
    perioada,
    ref: fer.ref,
    total,
    rezultate: randuri.map((r) => ({
      ...info.get(r.k),
      poz: r.poz,
      poz_anterioara: r.poz_anterioara,
      schimbare: schimbare(r, fer.anterior !== null),
      ascultari: r.n,
      procent: total ? Math.round((r.n / total) * 1000) / 10 : 0,
    })),
  });
});

export default router;

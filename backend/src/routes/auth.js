/* ============================================================
   CYBERWAVE // routes/auth.js
   Etapa 11: conturile și sesiunea.

     POST /auth/register     - cont nou              201 / 400 / 409
     POST /auth/login        - email + parolă        200 / 400 / 401 / 429
     POST /auth/login/2fa    - pasul 2: codul TOTP   200 / 401
     POST /auth/vizitator    - previzualizare        200
     POST /auth/logout       - șterge cookie-ul      204
     GET  /auth/me           - cine sunt             200 / 401
     GET  /auth/autentificari        - ultimele intrări în cont   (protejat)
     POST /auth/2fa/setup | activeaza | dezactiveaza - 2FA         (protejat)
     GET  /auth/tari         - regiunile și țările (public: le cere formularul de register)
     PATCH /auth/me          - schimbă țara contului (protejat, nu pentru vizitator)
   TRENDING: fiecare cont are o țară (users.tara_id); ascultările lui
   reale se numără în clasamentul acelei țări.

   Parolele: bcrypt, cost 10 (2^10 runde), hash-uri $2b$. Nu SHA-256
   sau MD5: acelea sunt făcute să fie RAPIDE, deci o parolă se poate
   ghici prin miliarde de încercări pe secundă; bcrypt e lent intenționat
   și pune o "sare" aleatoare în fiecare hash (aceeași parolă -> alt hash).
   ============================================================ */

import { Router } from "express";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { pool } from "../db.js";
import { valideazaLogin, valideazaRegister } from "../validation.js";
import {
  requireAuth,
  semneazaToken,
  semneazaToken2fa,
  seteazaCookie,
  stergeCookie,
  verificaToken,
} from "../middleware/auth.js";
import { adresaOtpauth, genereazaSecret, verificaCod } from "../totp.js";

const router = Router();

const COST_BCRYPT = 10;
// Același mesaj pentru email inexistent și parolă greșită: un atacator nu
// află din răspuns dacă un email are cont
const MESAJ_LOGIN = "Email sau parolă greșită";

const SELECT_USER = `
  SELECT u.id, u.nume, u.email, u.parola_hash, u.totp_secret, u.totp_activ,
         u.created_at, r.nume AS rol, ta.cod AS tara_cod, ta.nume AS tara_nume
  FROM users u
  JOIN roluri r ON r.id = u.rol_id
  LEFT JOIN tari ta ON ta.id = u.tara_id
`;

// Ce vede clientul despre un utilizator: fără hash și fără secretul 2FA
function userPublic(row) {
  return {
    id: row.id,
    nume: row.nume,
    email: row.email,
    rol: row.rol,
    totp_activ: Boolean(row.totp_activ),
    tara: row.tara_cod ? { cod: row.tara_cod, nume: row.tara_nume } : null,
    created_at: row.created_at,
  };
}

async function userDupaId(id) {
  const [rows] = await pool.query(`${SELECT_USER} WHERE u.id = ?`, [id]);
  return rows[0] ?? null;
}

// Jurnalul autentificărilor (tabela autentificari)
async function noteaza(req, { userId = null, email, succes, metoda }) {
  await pool.query(
    "INSERT INTO autentificari (user_id, email, succes, metoda, ip) VALUES (?, ?, ?, ?, ?)",
    [userId, String(email).slice(0, 255), succes, metoda, req.ip ?? null]
  );
}

// Răspunsul unei autentificări reușite: token în cookie httpOnly + în corp
function trimiteSesiune(res, row, status = 200) {
  const user = userPublic(row);
  const token = semneazaToken(user);
  seteazaCookie(res, token);
  res.status(status).json({ token, user });
}

/* Limită de încercări greșite (în memorie): 10 pe 15 minute pentru aceeași
   pereche IP + email. Fără ea, o parolă se poate ghici la nesfârșit. */
const FEREASTRA = 15 * 60 * 1000;
const MAX_ESECURI = 10;
const esecuri = new Map(); // cheie -> { nr, pana }

function cheieLimita(req, email) {
  return `${req.ip}|${email}`;
}
function blocat(cheie) {
  const e = esecuri.get(cheie);
  if (!e) return false;
  if (Date.now() > e.pana) {
    esecuri.delete(cheie);
    return false;
  }
  return e.nr >= MAX_ESECURI;
}
function adaugaEsec(cheie) {
  const e = esecuri.get(cheie);
  if (!e || Date.now() > e.pana) esecuri.set(cheie, { nr: 1, pana: Date.now() + FEREASTRA });
  else e.nr += 1;
}

/* Un hash bcrypt real, folosit când emailul nu există: compare rulează
   oricum, deci răspunsul durează la fel și nu trădează emailurile existente */
let hashFals = null;
async function hashPentruComparatie() {
  hashFals ??= await bcrypt.hash("parola-care-nu-exista", COST_BCRYPT);
  return hashFals;
}

/* ---------- POST /auth/register ---------- */
router.post("/register", async (req, res) => {
  const { erori, date } = valideazaRegister(req.body ?? {});
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }

  const [existent] = await pool.query("SELECT id FROM users WHERE email = ?", [date.email]);
  if (existent.length > 0) {
    return res.status(409).json({ error: "Există deja un cont cu acest email" });
  }

  // Țara din formular (cod de 2 litere) trebuie să existe în tabela tari
  const [tara] = await pool.query("SELECT id FROM tari WHERE cod = ?", [date.tara]);
  if (tara.length === 0) {
    return res.status(400).json({ error: "Țara nu există" });
  }

  const hash = await bcrypt.hash(date.parola, COST_BCRYPT);

  // Contul și sugestiile de pornire, într-o tranzacție: ori amândouă, ori nimic
  const conn = await pool.getConnection();
  let userId;
  try {
    await conn.beginTransaction();
    const [result] = await conn.query(
      "INSERT INTO users (rol_id, tara_id, nume, email, parola_hash) VALUES ((SELECT id FROM roluri WHERE nume = 'utilizator'), ?, ?, ?, ?)",
      [tara[0].id, date.nume, date.email, hash]
    );
    userId = result.insertId;
    // Panoul RANDOM al contului nou pornește cu sugestiile din catalogul demo
    // (coada rămâne goală: e lista utilizatorului)
    await conn.query(
      `INSERT INTO piese (user_id, gen_id, sursa, titlu, format, bpm, durata)
       SELECT ?, p.gen_id, 'random', p.titlu, p.format, p.bpm, p.durata
       FROM piese p
       JOIN users u ON u.id = p.user_id
       JOIN roluri r ON r.id = u.rol_id
       WHERE r.nume = 'vizitator' AND p.sursa = 'random'
       ORDER BY p.id`,
      [userId]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    // Două înregistrări simultane cu același email: UNIQUE din baza de date
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "Există deja un cont cu acest email" });
    }
    throw err;
  } finally {
    conn.release();
  }

  await noteaza(req, { userId, email: date.email, succes: true, metoda: "register" });
  trimiteSesiune(res, await userDupaId(userId), 201);
});

/* ---------- POST /auth/login ---------- */
router.post("/login", async (req, res) => {
  const { erori, date } = valideazaLogin(req.body ?? {});
  if (erori.length > 0) {
    return res.status(400).json({ error: erori.join("; ") });
  }

  const cheie = cheieLimita(req, date.email);
  if (blocat(cheie)) {
    return res.status(429).json({ error: "Prea multe încercări greșite. Încearcă din nou peste 15 minute" });
  }

  const [rows] = await pool.query(`${SELECT_USER} WHERE u.email = ?`, [date.email]);
  // Contul de vizitator nu are parolă: se tratează ca un email inexistent
  const row = rows[0]?.rol === "utilizator" ? rows[0] : null;
  const ok = await bcrypt.compare(date.parola, row ? row.parola_hash : await hashPentruComparatie());

  if (!row || !ok) {
    adaugaEsec(cheie);
    await noteaza(req, { userId: row?.id ?? null, email: date.email, succes: false, metoda: "parola" });
    return res.status(401).json({ error: MESAJ_LOGIN });
  }
  esecuri.delete(cheie);

  // Parola e corectă, dar contul are 2FA: încă nu primește sesiune,
  // doar un token temporar pentru pasul cu codul din aplicație
  if (row.totp_activ) {
    return res.json({ doiFactori: true, tokenTemporar: semneazaToken2fa(row.id) });
  }

  await noteaza(req, { userId: row.id, email: row.email, succes: true, metoda: "parola" });
  trimiteSesiune(res, row);
});

/* ---------- POST /auth/login/2fa ---------- */
router.post("/login/2fa", async (req, res) => {
  const { tokenTemporar, cod } = req.body ?? {};
  let payload;
  try {
    payload = verificaToken(String(tokenTemporar ?? ""));
    if (payload.scop !== "2fa") throw new Error("alt tip de token");
  } catch {
    return res.status(401).json({ error: "Sesiunea de autentificare a expirat. Introdu din nou parola" });
  }

  const row = await userDupaId(Number(payload.sub));
  const cheie = cheieLimita(req, `2fa:${payload.sub}`);
  if (!row) {
    return res.status(401).json({ error: "Contul nu mai există" });
  }
  if (blocat(cheie)) {
    return res.status(429).json({ error: "Prea multe coduri greșite. Încearcă din nou mai târziu" });
  }
  if (!row.totp_activ || !verificaCod(row.totp_secret, cod)) {
    adaugaEsec(cheie);
    await noteaza(req, { userId: row.id, email: row.email, succes: false, metoda: "2fa" });
    return res.status(401).json({ error: "Cod 2FA invalid" });
  }
  esecuri.delete(cheie);
  await noteaza(req, { userId: row.id, email: row.email, succes: true, metoda: "2fa" });
  trimiteSesiune(res, row);
});

/* ---------- POST /auth/vizitator ----------
   Previzualizare fără cont: sesiune pe contul cu rolul vizitator,
   care poate doar citi (blocheazaVizitator din middleware/auth.js) */
router.post("/vizitator", async (req, res) => {
  const [rows] = await pool.query(`${SELECT_USER} WHERE r.nume = 'vizitator' ORDER BY u.id LIMIT 1`);
  if (rows.length === 0) {
    return res.status(503).json({ error: "Modul vizitator nu este disponibil" });
  }
  await noteaza(req, { userId: rows[0].id, email: rows[0].email, succes: true, metoda: "vizitator" });
  trimiteSesiune(res, rows[0]);
});

/* ---------- POST /auth/logout ---------- */
router.post("/logout", (req, res) => {
  stergeCookie(res);
  res.status(204).end();
});

/* ---------- GET /auth/me ----------
   Datele se citesc din baza de date, nu din token: un cont șters
   între timp nu mai trece, chiar dacă tokenul nu a expirat */
router.get("/me", requireAuth, async (req, res) => {
  const row = await userDupaId(req.user.id);
  if (!row) {
    stergeCookie(res);
    return res.status(401).json({ error: "Contul nu mai există" });
  }
  res.json(userPublic(row));
});

/* ---------- GET /auth/tari ----------
   Public, ca formularul de înregistrare să poată afișa lista; conține
   doar nume de țări și regiuni, nicio informație despre utilizatori. */
router.get("/tari", async (req, res) => {
  const [regiuni] = await pool.query("SELECT id, cod, nume FROM regiuni ORDER BY id");
  const [tari] = await pool.query(
    `SELECT t.cod, t.nume, r.cod AS regiune FROM tari t
     JOIN regiuni r ON r.id = t.regiune_id ORDER BY r.id, t.nume`
  );
  res.json({ regiuni, tari });
});

/* ---------- PATCH /auth/me ----------
   { tara: "DE" }: schimbă țara contului. Ascultările de până acum rămân
   la țara în care au fost făcute; cele noi se numără la țara nouă. */
router.patch("/me", requireAuth, async (req, res) => {
  if (req.user.rol !== "utilizator") {
    return res.status(403).json({ error: "Contul de vizitator nu se poate modifica" });
  }
  const cod = req.body?.tara;
  if (typeof cod !== "string" || !/^[A-Z]{2}$/.test(cod)) {
    return res.status(400).json({ error: "tara trebuie să fie un cod de țară din 2 litere (ex. RO)" });
  }
  const [tara] = await pool.query("SELECT id FROM tari WHERE cod = ?", [cod]);
  if (tara.length === 0) {
    return res.status(400).json({ error: "Țara nu există" });
  }
  await pool.query("UPDATE users SET tara_id = ? WHERE id = ?", [tara[0].id, req.user.id]);
  res.json(userPublic(await userDupaId(req.user.id)));
});

/* ---------- GET /auth/autentificari ----------
   Ultimele 10 intrări în contul meu (reușite și eșuate) */
router.get("/autentificari", requireAuth, async (req, res) => {
  const [rows] = await pool.query(
    `SELECT id, succes, metoda, ip, created_at FROM autentificari
     WHERE user_id = ? ORDER BY id DESC LIMIT 10`,
    [req.user.id]
  );
  res.json(rows.map((r) => ({ ...r, succes: Boolean(r.succes) })));
});

/* ---------- 2FA (doar pentru conturile cu rolul utilizator) ---------- */
function doarUtilizator(req, res, next) {
  if (req.user.rol !== "utilizator") {
    return res.status(403).json({ error: "Doar conturile cu parolă pot activa 2FA" });
  }
  next();
}

// Pasul 1: secret nou (încă inactiv) + QR-ul de scanat cu aplicația
router.post("/2fa/setup", requireAuth, doarUtilizator, async (req, res) => {
  const row = await userDupaId(req.user.id);
  if (row.totp_activ) {
    return res.status(409).json({ error: "2FA este deja activ" });
  }
  const secret = genereazaSecret();
  await pool.query("UPDATE users SET totp_secret = ? WHERE id = ?", [secret, req.user.id]);
  const otpauth = adresaOtpauth(secret, row.email);
  const qr = await QRCode.toDataURL(otpauth, { margin: 1, width: 220 });
  res.json({ secret, otpauth, qr });
});

// Pasul 2: primul cod corect din aplicație confirmă scanarea și pornește 2FA
router.post("/2fa/activeaza", requireAuth, doarUtilizator, async (req, res) => {
  const row = await userDupaId(req.user.id);
  if (!row.totp_secret || !verificaCod(row.totp_secret, req.body?.cod)) {
    return res.status(400).json({ error: "Cod 2FA invalid" });
  }
  await pool.query("UPDATE users SET totp_activ = TRUE WHERE id = ?", [req.user.id]);
  res.json(userPublic({ ...row, totp_activ: true }));
});

// Oprirea 2FA cere tot un cod valid (nu doar o sesiune deschisă)
router.post("/2fa/dezactiveaza", requireAuth, doarUtilizator, async (req, res) => {
  const row = await userDupaId(req.user.id);
  if (!row.totp_activ || !verificaCod(row.totp_secret, req.body?.cod)) {
    return res.status(400).json({ error: "Cod 2FA invalid" });
  }
  await pool.query("UPDATE users SET totp_activ = FALSE, totp_secret = NULL WHERE id = ?", [
    req.user.id,
  ]);
  res.json(userPublic({ ...row, totp_activ: false }));
});

export default router;

/* ============================================================
   CYBERWAVE // middleware/auth.js
   Etapa 11: tokenul JWT și middleware-urile care protejează rutele.

   Tokenul este SEMNAT DIGITAL cu HMAC-SHA256 (HS256) și cheia
   JWT_SECRET, care stă doar pe server. Oricine poate citi conținutul
   tokenului (e doar base64), dar nimeni nu îl poate modifica fără
   cheie: un id de utilizator schimbat strică semnătura, iar
   jwt.verify îl respinge. De aceea în token nu se pune nimic secret.

   Unde stă tokenul:
     - în browser, într-un cookie httpOnly (cw_token): JavaScript-ul
       paginii NU îl poate citi, deci un script injectat (XSS) nu îl
       poate fura, cum ar putea din localStorage;
     - pentru curl / teste, același token merge și în antetul
       Authorization: Bearer <token>.
   ============================================================ */

import jwt from "jsonwebtoken";

export const COOKIE_TOKEN = "cw_token";

// Durata sesiunii, din .env (ex. "2h"); aceeași și pentru cookie
const EXPIRA = () => process.env.JWT_EXPIRES_IN || "2h";

// "2h" / "30m" / "45s" / "1d" -> milisecunde (pentru maxAge al cookie-ului)
function inMilisecunde(durata) {
  const m = /^(\d+)\s*([smhd])$/.exec(String(durata).trim());
  if (!m) return 2 * 60 * 60 * 1000;
  const unitate = { s: 1e3, m: 60e3, h: 3600e3, d: 86400e3 }[m[2]];
  return Number(m[1]) * unitate;
}

// Tokenul de acces: sub = id-ul utilizatorului (standardul JWT), plus rolul.
// scop deosebește tokenul de acces de cel temporar dintre parolă și codul 2FA.
export function semneazaToken(user) {
  return jwt.sign(
    { sub: String(user.id), email: user.email, rol: user.rol, scop: "acces" },
    process.env.JWT_SECRET,
    { expiresIn: EXPIRA(), algorithm: "HS256" }
  );
}

// Token scurt (5 minute) dat după o parolă corectă, când contul are 2FA:
// nu deschide nicio rută, doar POST /auth/login/2fa
export function semneazaToken2fa(userId) {
  return jwt.sign({ sub: String(userId), scop: "2fa" }, process.env.JWT_SECRET, {
    expiresIn: "5m",
    algorithm: "HS256",
  });
}

// Verifică semnătura și expirarea; algoritmul e fixat (fără "none")
export function verificaToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
}

// Etapa 12: Secure (cookie trimis doar prin HTTPS) se pornește explicit, cu
// COOKIE_SECURE=true, când aplicația e servită prin HTTPS. Nu mai depinde de
// NODE_ENV: imaginea Docker are NODE_ENV=production, dar rulează pe http://localhost.
const COOKIE_SECURE = () => process.env.COOKIE_SECURE === "true";

// Cookie-ul de sesiune: httpOnly (inaccesibil din JS), SameSite=Lax (nu
// pleacă la cereri POST venite de pe alte site-uri: protecție CSRF),
// Secure doar cu COOKIE_SECURE=true (pe localhost nu există HTTPS)
export function seteazaCookie(res, token) {
  res.cookie(COOKIE_TOKEN, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: COOKIE_SECURE(),
    maxAge: inMilisecunde(EXPIRA()),
    path: "/",
  });
}

export function stergeCookie(res) {
  res.clearCookie(COOKIE_TOKEN, {
    httpOnly: true,
    sameSite: "lax",
    secure: COOKIE_SECURE(),
    path: "/",
  });
}

// Citește un cookie din antetul Cookie: "a=1; cw_token=xyz"
function citesteCookie(req, nume) {
  const antet = req.headers.cookie;
  if (!antet) return null;
  for (const parte of antet.split(";")) {
    const i = parte.indexOf("=");
    if (i > 0 && parte.slice(0, i).trim() === nume) {
      return decodeURIComponent(parte.slice(i + 1).trim());
    }
  }
  return null;
}

// Tokenul din cerere: întâi antetul Authorization, apoi cookie-ul
export function tokenDinCerere(req) {
  const antet = req.headers.authorization;
  if (antet && antet.startsWith("Bearer ")) return antet.slice(7).trim();
  return citesteCookie(req, COOKIE_TOKEN);
}

/* requireAuth: pus în fața rutelor protejate.
   Fără token -> 401; token stricat, falsificat sau expirat -> 401.
   Altfel req.user = { id, email, rol } și cererea merge mai departe;
   rutele folosesc DOAR req.user.id (niciodată un id trimis de client). */
export function requireAuth(req, res, next) {
  const token = tokenDinCerere(req);
  if (!token) {
    return res.status(401).json({ error: "Autentificare necesară" });
  }
  try {
    const payload = verificaToken(token);
    if (payload.scop !== "acces") throw new Error("token de alt tip");
    req.user = { id: Number(payload.sub), email: payload.email, rol: payload.rol };
    next();
  } catch {
    res.status(401).json({ error: "Token invalid sau expirat" });
  }
}

/* Rolul vizitator (previzualizare): poate citi, dar nu poate scrie.
   GET trece; POST / PATCH / DELETE primesc 403 (autentificat, dar fără drept). */
export function blocheazaVizitator(req, res, next) {
  if (req.user?.rol === "vizitator" && req.method !== "GET") {
    return res
      .status(403)
      .json({ error: "Mod vizitator: doar citire. Creează un cont ca să salvezi modificări" });
  }
  next();
}

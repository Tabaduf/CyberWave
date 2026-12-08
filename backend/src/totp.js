/* ============================================================
   CYBERWAVE // totp.js
   Etapa 11: autentificarea în doi pași (2FA) cu coduri TOTP
   (RFC 6238), aceleași pe care le arată Google Authenticator sau
   Microsoft Authenticator. Scris cu modulul crypto din Node, fără
   bibliotecă în plus.

   Cum funcționează:
     1. serverul generează un secret aleator și îl arată o singură
        dată, ca QR (otpauth://totp/...), pe care îl scanează telefonul;
     2. telefonul și serverul calculează, la fiecare 30 de secunde,
        HMAC-SHA1(secret, numărul intervalului de 30 s) -> 6 cifre;
     3. la autentificare, codul de pe telefon trebuie să fie egal cu
        cel calculat de server (se acceptă și intervalul vecin, pentru
        ceasuri ușor decalate).
   ============================================================ */

import crypto from "node:crypto";

const ALFABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; // base32 (RFC 4648)

function base32Encode(buffer) {
  let biti = "";
  for (const octet of buffer) biti += octet.toString(2).padStart(8, "0");
  let rezultat = "";
  for (let i = 0; i < biti.length; i += 5) {
    rezultat += ALFABET[parseInt(biti.slice(i, i + 5).padEnd(5, "0"), 2)];
  }
  return rezultat;
}

function base32Decode(text) {
  let biti = "";
  for (const c of text.replace(/=+$/, "").toUpperCase()) {
    const v = ALFABET.indexOf(c);
    if (v === -1) throw new Error("Secret base32 invalid");
    biti += v.toString(2).padStart(5, "0");
  }
  const octeti = [];
  for (let i = 0; i + 8 <= biti.length; i += 8) octeti.push(parseInt(biti.slice(i, i + 8), 2));
  return Buffer.from(octeti);
}

// Secret nou: 20 de octeți aleatori (160 de biți), în base32
export function genereazaSecret() {
  return base32Encode(crypto.randomBytes(20));
}

// Codul de 6 cifre pentru un anumit interval de 30 s
function codPentru(secret, interval) {
  const mesaj = Buffer.alloc(8);
  mesaj.writeBigUInt64BE(BigInt(interval));
  const hmac = crypto.createHmac("sha1", base32Decode(secret)).update(mesaj).digest();
  const offset = hmac[hmac.length - 1] & 0x0f; // "dynamic truncation" din RFC 4226
  const numar = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(numar).padStart(6, "0");
}

export function codCurent(secret, acum = Date.now()) {
  return codPentru(secret, Math.floor(acum / 30_000));
}

// Verifică un cod: intervalul curent și câte unul înainte / după (±30 s).
// timingSafeEqual: comparația durează la fel, indiferent unde diferă cifrele.
export function verificaCod(secret, cod, acum = Date.now()) {
  if (!secret || !/^\d{6}$/.test(String(cod ?? ""))) return false;
  const interval = Math.floor(acum / 30_000);
  return [-1, 0, 1].some((d) =>
    crypto.timingSafeEqual(Buffer.from(codPentru(secret, interval + d)), Buffer.from(String(cod)))
  );
}

// Adresa pe care o codifică QR-ul (formatul înțeles de aplicațiile Authenticator)
export function adresaOtpauth(secret, email) {
  const eticheta = encodeURIComponent(`CyberWave:${email}`);
  return `otpauth://totp/${eticheta}?secret=${secret}&issuer=CyberWave&algorithm=SHA1&digits=6&period=30`;
}

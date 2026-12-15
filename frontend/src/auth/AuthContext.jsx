/* ============================================================
   CYBERWAVE // auth/AuthContext.jsx
   Etapa 11: sesiunea utilizatorului, disponibilă în toată aplicația.

   Tokenul JWT NU ajunge în JavaScript: serverul îl pune într-un
   cookie httpOnly, iar browserul îl trimite singur la fiecare cerere
   (credentials: "include" în api.js). Aici ținem doar `user`, adică
   datele publice: { id, nume, email, rol, totp_activ }.

   - la pornire (și la reîncărcarea paginii) se cere GET /auth/me:
     dacă cookie-ul e încă valid, sesiunea continuă; altfel user = null;
   - cât timp se verifică, `verificare` e true, ca ProtectedRoute să
     nu trimită la /login un utilizator care de fapt are sesiune;
   - orice 401 de la API (token expirat) -> user = null -> /login.
   ============================================================ */

import { useEffect, useState } from "react";
import { AuthContext } from "./context.js";
import * as api from "../api.js";

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [verificare, setVerificare] = useState(true);
  // true după LOGOUT apăsat de utilizator: ProtectedRoute nu mai ține minte
  // pagina curentă ca destinație (ar duce următorul cont pe pagina celui vechi).
  // La o sesiune expirată (401) rămâne false: după login revii unde erai.
  const [iesireVoluntara, setIesireVoluntara] = useState(false);

  // Orice intrare nouă în cont
  function intra(u) {
    setIesireVoluntara(false);
    setUser(u);
  }

  // Reîncărcarea paginii: sesiunea se reia din cookie, prin /auth/me
  useEffect(() => {
    let ignore = false;
    api
      .fetchMe()
      .then((u) => {
        if (!ignore) setUser(u);
      })
      .catch(() => {
        if (!ignore) setUser(null); // fără cookie sau token expirat
      })
      .finally(() => {
        if (!ignore) setVerificare(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  // Delogare automată la 401 venit de la oricare resursă
  useEffect(() => {
    api.setUnauthorizedHandler(() => setUser(null));
    return () => api.setUnauthorizedHandler(null);
  }, []);

  // Pasul 1. Întoarce { doiFactori, tokenTemporar } dacă mai trebuie codul 2FA.
  async function login(email, parola) {
    const r = await api.login(email, parola);
    if (r.doiFactori) return r;
    intra(r.user);
    return r;
  }

  // Pasul 2 (doar pentru conturile cu 2FA)
  async function confirma2fa(tokenTemporar, cod) {
    const r = await api.login2fa(tokenTemporar, cod);
    intra(r.user);
    return r;
  }

  async function register(nume, email, parola, tara) {
    const r = await api.register(nume, email, parola, tara);
    intra(r.user);
    return r;
  }

  async function intraVizitator() {
    const r = await api.loginVizitator();
    intra(r.user);
    return r;
  }

  // Serverul șterge cookie-ul; chiar dacă cererea eșuează, ieșim local
  async function logout() {
    try {
      await api.logout();
    } catch {
      // fără rețea: sesiunea locală se închide oricum
    }
    setIesireVoluntara(true);
    setUser(null);
  }

  const valoare = {
    user,
    verificare,
    iesireVoluntara,
    login,
    confirma2fa,
    register,
    intraVizitator,
    logout,
    setUser, // pagina de cont actualizează totp_activ după activarea 2FA
  };

  return <AuthContext.Provider value={valoare}>{children}</AuthContext.Provider>;
}

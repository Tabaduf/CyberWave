/* ============================================================
   CYBERWAVE // pages/LoginPage.jsx
   Etapa 11: autentificarea, la adresa /login.

   Doi pași, dacă utilizatorul a pornit 2FA din pagina de cont:
     1. email + parolă -> serverul răspunde fie cu sesiunea, fie cu
        { doiFactori, tokenTemporar };
     2. codul de 6 cifre din Google / Microsoft Authenticator.
   Plus intrarea ca vizitator: previzualizare, doar citire.

   Eroarea vine de la server și e aceeași pentru email inexistent
   și parolă greșită ("Email sau parolă greșită").
   ============================================================ */

import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import styles from "./AuthForm.module.css";

export default function LoginPage() {
  const { user, verificare, login, confirma2fa, intraVizitator } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Pagina cerută înainte de redirecționarea la /login (ProtectedRoute)
  const destinatie = location.state?.from?.pathname ?? "/";

  const [email, setEmail] = useState("");
  const [parola, setParola] = useState("");
  const [cod, setCod] = useState("");
  const [tokenTemporar, setTokenTemporar] = useState(null); // pasul 2FA
  const [eroare, setEroare] = useState(null);
  const [trimite, setTrimite] = useState(false);

  // Deja autentificat (ex. a deschis /login cu sesiunea activă).
  // Vizitatorul poate rămâne aici: tocmai vrea să intre într-un cont.
  if (!verificare && user?.rol === "utilizator") return <Navigate to={destinatie} replace />;

  async function handleLogin(e) {
    e.preventDefault();
    setEroare(null);
    if (email.trim() === "" || parola === "") {
      setEroare("Completează emailul și parola");
      return;
    }
    setTrimite(true);
    try {
      const r = await login(email.trim(), parola);
      if (r.doiFactori) {
        setTokenTemporar(r.tokenTemporar);
        setParola(""); // parola nu mai stă în memorie după ce a fost verificată
      } else {
        navigate(destinatie, { replace: true });
      }
    } catch (err) {
      setEroare(err.message);
    } finally {
      setTrimite(false);
    }
  }

  async function handleCod(e) {
    e.preventDefault();
    setEroare(null);
    setTrimite(true);
    try {
      await confirma2fa(tokenTemporar, cod.trim());
      navigate(destinatie, { replace: true });
    } catch (err) {
      setEroare(err.message);
      setCod("");
    } finally {
      setTrimite(false);
    }
  }

  async function handleVizitator() {
    setEroare(null);
    try {
      await intraVizitator();
      navigate("/", { replace: true });
    } catch (err) {
      setEroare(err.message);
    }
  }

  return (
    <div className="container">
      <section className={`panel ${styles.wrap}`}>
        <p className={styles.cmd}>$ ssh user@cyberwave</p>
        <h2>&gt;&gt; {tokenTemporar ? "2FA_CHALLENGE" : "LOGIN"}</h2>

        {tokenTemporar ? (
          /* Pasul 2: codul din aplicația Authenticator */
          <form className={styles.form} onSubmit={handleCod} noValidate>
            <p className="info">[SYS]: INTRODU CODUL DE 6 CIFRE DIN APLICAȚIA AUTHENTICATOR.</p>
            <label>
              COD 2FA
              <input
                className={styles.cod}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={cod}
                onChange={(e) => setCod(e.target.value.replace(/\D/g, ""))}
                aria-invalid={Boolean(eroare)}
                autoFocus
                data-testid="login-2fa"
              />
            </label>
            {eroare && (
              <p className="error" role="alert" data-testid="login-error">
                [ERR]: {eroare}
              </p>
            )}
            <button type="submit" className="btn" disabled={trimite || cod.length !== 6} data-testid="login-2fa-submit">
              {trimite ? "VERIFYING..." : "EXECUTE // VERIFY"}
            </button>
            <button type="button" className={styles.secundar} onClick={() => setTokenTemporar(null)}>
              ◂ ÎNAPOI
            </button>
          </form>
        ) : (
          /* Pasul 1: email + parolă */
          <>
            <form className={styles.form} onSubmit={handleLogin} noValidate>
              <label>
                EMAIL
                <input
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={Boolean(eroare)}
                  data-testid="login-email"
                />
              </label>
              <label>
                PAROLĂ
                <input
                  type="password"
                  autoComplete="current-password"
                  value={parola}
                  onChange={(e) => setParola(e.target.value)}
                  aria-invalid={Boolean(eroare)}
                  data-testid="login-password"
                />
              </label>
              {eroare && (
                <p className="error" role="alert" data-testid="login-error">
                  [ERR]: {eroare}
                </p>
              )}
              <button type="submit" className="btn" disabled={trimite} data-testid="login-submit">
                {trimite ? "CONNECTING..." : "EXECUTE // LOGIN"}
              </button>
            </form>

            <div className={styles.separator}>SAU</div>
            <button
              type="button"
              className={styles.secundar}
              onClick={handleVizitator}
              data-testid="login-visitor"
            >
              ▷ CONTINUĂ CA VIZITATOR (PREVIEW)
            </button>

            <p className={styles.nota}>
              Nu ai cont? <Link to="/register">Creează unul</Link>. Vizitatorul poate doar să
              asculte și să răsfoiască; pentru a salva piese ai nevoie de cont.
            </p>
          </>
        )}
      </section>
    </div>
  );
}

/* ============================================================
   CYBERWAVE // pages/RegisterPage.jsx
   Etapa 11: cont nou, la adresa /register.
   Validarea de aici doar ajută utilizatorul (mesaj imediat);
   regulile adevărate sunt pe server (400 / 409). După creare,
   serverul deschide direct sesiunea (201 { token, user }).
   ============================================================ */

import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import useAuth from "../auth/useAuth.js";
import styles from "./AuthForm.module.css";

const PAROLA_MIN = 6; // aceeași limită ca în backend/src/validation.js

export default function RegisterPage() {
  const { user, verificare, register } = useAuth();
  const navigate = useNavigate();

  const [date, setDate] = useState({ nume: "", email: "", parola: "", confirmare: "" });
  const [eroare, setEroare] = useState(null);
  const [trimite, setTrimite] = useState(false);

  if (!verificare && user && user.rol === "utilizator") return <Navigate to="/" replace />;

  const schimba = (camp) => (e) => setDate((prev) => ({ ...prev, [camp]: e.target.value }));

  async function handleSubmit(e) {
    e.preventDefault();
    setEroare(null);
    if (date.nume.trim() === "" || date.email.trim() === "") {
      setEroare("Completează numele și emailul");
      return;
    }
    if (date.parola.length < PAROLA_MIN) {
      setEroare(`Parola are minimum ${PAROLA_MIN} caractere`);
      return;
    }
    if (date.parola !== date.confirmare) {
      setEroare("Parolele nu coincid");
      return;
    }
    setTrimite(true);
    try {
      await register(date.nume.trim(), date.email.trim(), date.parola);
      navigate("/", { replace: true });
    } catch (err) {
      setEroare(err.message); // ex. 409 "Există deja un cont cu acest email"
      setTrimite(false);
    }
  }

  return (
    <div className="container">
      <section className={`panel ${styles.wrap}`}>
        <p className={styles.cmd}>$ useradd --create-home</p>
        <h2>&gt;&gt; REGISTER</h2>
        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <label>
            NUME
            <input
              autoComplete="name"
              maxLength={100}
              value={date.nume}
              onChange={schimba("nume")}
              data-testid="register-name"
            />
          </label>
          <label>
            EMAIL
            <input
              type="email"
              autoComplete="email"
              maxLength={255}
              value={date.email}
              onChange={schimba("email")}
              data-testid="register-email"
            />
          </label>
          <label>
            PAROLĂ (MIN. {PAROLA_MIN} CARACTERE)
            <input
              type="password"
              autoComplete="new-password"
              value={date.parola}
              onChange={schimba("parola")}
              data-testid="register-password"
            />
          </label>
          <label>
            CONFIRMĂ PAROLA
            <input
              type="password"
              autoComplete="new-password"
              value={date.confirmare}
              onChange={schimba("confirmare")}
              aria-invalid={date.confirmare !== "" && date.confirmare !== date.parola}
              data-testid="register-confirm"
            />
          </label>
          {eroare && (
            <p className="error" role="alert" data-testid="register-error">
              [ERR]: {eroare}
            </p>
          )}
          <button type="submit" className="btn" disabled={trimite} data-testid="register-submit">
            {trimite ? "CREATING..." : "EXECUTE // CREATE ACCOUNT"}
          </button>
        </form>
        <p className={styles.nota}>
          Ai deja cont? <Link to="/login">Autentifică-te</Link>.
        </p>
      </section>
    </div>
  );
}

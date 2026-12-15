/* ============================================================
   CYBERWAVE // pages/ContPage.jsx
   Etapa 11: pagina contului, la adresa /cont (rută protejată).
     - datele contului și rolul;
     - autentificarea în doi pași (2FA, TOTP): serverul generează
       un secret și un cod QR, care se scanează cu Google sau
       Microsoft Authenticator; primul cod corect o activează;
     - ultimele intrări în cont (reușite și eșuate), din tabela
       autentificari: așa se vede dacă cineva a încercat parola.
   ============================================================ */

import { useEffect, useState } from "react";
import useAuth from "../auth/useAuth.js";
import {
  activeaza2fa,
  dezactiveaza2fa,
  fetchAutentificari,
  fetchTari,
  setup2fa,
  updateMe,
} from "../api.js";
import styles from "./AuthForm.module.css";

const METODE = { parola: "PAROLĂ", "2fa": "COD 2FA", vizitator: "VIZITATOR", register: "CONT NOU" };

export default function ContPage() {
  const { user, setUser } = useAuth();
  const esteVizitator = user.rol === "vizitator";

  const [jurnal, setJurnal] = useState([]);
  const [setup, setSetup] = useState(null); // { qr, secret } în timpul activării
  const [cod, setCod] = useState("");
  const [eroare, setEroare] = useState(null);
  const [mesaj, setMesaj] = useState(null);
  const [lucreaza, setLucreaza] = useState(false);
  // TRENDING: țara contului (ascultările noi se numără la ea)
  const [tari, setTari] = useState([]);
  const [taraNoua, setTaraNoua] = useState(user.tara?.cod ?? "RO");

  useEffect(() => {
    fetchTari()
      .then((r) => setTari(r.tari))
      .catch(() => {});
  }, []);

  const salveazaTara = (e) => {
    e.preventDefault();
    actiune(async () => {
      setUser(await updateMe({ tara: taraNoua }));
      setMesaj("ȚARA A FOST SALVATĂ. ASCULTĂRILE NOI SE NUMĂRĂ ACOLO ÎN TRENDING.");
    });
  };

  useEffect(() => {
    let ignore = false;
    fetchAutentificari()
      .then((r) => {
        if (!ignore) setJurnal(r);
      })
      .catch(() => {});
    return () => {
      ignore = true;
    };
  }, []);

  // Rulează o acțiune 2FA, cu starea de așteptare și eroarea afișată
  async function actiune(fn) {
    setEroare(null);
    setMesaj(null);
    setLucreaza(true);
    try {
      await fn();
    } catch (err) {
      setEroare(err.message);
    } finally {
      setLucreaza(false);
      setCod("");
    }
  }

  const pornesteSetup = () => actiune(async () => setSetup(await setup2fa()));

  const confirmaActivarea = (e) => {
    e.preventDefault();
    actiune(async () => {
      setUser(await activeaza2fa(cod));
      setSetup(null);
      setMesaj("2FA ACTIVAT. LA URMĂTOAREA AUTENTIFICARE ÎȚI VA CERE ȘI CODUL.");
    });
  };

  const dezactiveaza = (e) => {
    e.preventDefault();
    actiune(async () => {
      setUser(await dezactiveaza2fa(cod));
      setMesaj("2FA DEZACTIVAT.");
    });
  };

  const campCod = (
    <label>
      COD DIN APLICAȚIE
      <input
        className={styles.cod}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={cod}
        onChange={(e) => setCod(e.target.value.replace(/\D/g, ""))}
        data-testid="totp-code"
      />
    </label>
  );

  return (
    <div className="container">
      <section className={`panel ${styles.wrap}`} data-testid="account">
        <p className={styles.cmd}>$ whoami</p>
        <h2>&gt;&gt; ACCOUNT</h2>
        <dl className={styles.fields}>
          <dt>NUME</dt>
          <dd>{user.nume}</dd>
          <dt>EMAIL</dt>
          <dd>{user.email}</dd>
          <dt>ROL</dt>
          <dd>{esteVizitator ? "VIZITATOR (DOAR CITIRE)" : "UTILIZATOR"}</dd>
          <dt>2FA</dt>
          <dd data-testid="totp-status">{user.totp_activ ? "ACTIV" : "INACTIV"}</dd>
          <dt>ȚARA</dt>
          <dd data-testid="account-tara">{user.tara?.nume ?? "—"}</dd>
        </dl>

        {!esteVizitator && (
          <form className={styles.form} onSubmit={salveazaTara}>
            <label>
              ȚARA PENTRU TRENDING
              <select value={taraNoua} onChange={(e) => setTaraNoua(e.target.value)} data-testid="account-tara-select">
                {tari.map((t) => (
                  <option key={t.cod} value={t.cod}>
                    {t.nume}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="btn"
              disabled={lucreaza || taraNoua === user.tara?.cod}
              data-testid="account-tara-save"
            >
              EXECUTE // SAVE COUNTRY
            </button>
          </form>
        )}

        {esteVizitator ? (
          <p className="info">
            [SYS]: CONTUL DE VIZITATOR ESTE COMUN ȘI DOAR PENTRU CITIRE. CREEAZĂ UN CONT CA SĂ
            SALVEZI PIESE ȘI SĂ ACTIVEZI 2FA.
          </p>
        ) : (
          <>
            <h2>&gt;&gt; TWO_FACTOR_AUTH</h2>
            {user.totp_activ ? (
              <form className={styles.form} onSubmit={dezactiveaza}>
                <p className="info">[SYS]: PENTRU DEZACTIVARE, INTRODU UN COD VALID.</p>
                {campCod}
                <button type="submit" className="btn-danger" disabled={lucreaza || cod.length !== 6}>
                  ✖ DISABLE 2FA
                </button>
              </form>
            ) : setup ? (
              <form className={styles.form} onSubmit={confirmaActivarea}>
                <p className="info">
                  [SYS]: SCANEAZĂ CODUL QR CU GOOGLE AUTHENTICATOR SAU MICROSOFT AUTHENTICATOR,
                  APOI INTRODU CODUL DE 6 CIFRE.
                </p>
                <img className={styles.qr} src={setup.qr} alt="Cod QR pentru aplicația Authenticator" data-testid="totp-qr" />
                <code className={styles.secret} data-testid="totp-secret">{setup.secret}</code>
                {campCod}
                <button type="submit" className="btn" disabled={lucreaza || cod.length !== 6} data-testid="totp-activate">
                  EXECUTE // ENABLE 2FA
                </button>
                <button type="button" className={styles.secundar} onClick={() => setSetup(null)}>
                  ✕ CANCEL
                </button>
              </form>
            ) : (
              <button type="button" className="btn" onClick={pornesteSetup} disabled={lucreaza} data-testid="totp-setup">
                ⚿ ACTIVEAZĂ 2FA (GOOGLE / MICROSOFT AUTHENTICATOR)
              </button>
            )}
          </>
        )}

        {eroare && (
          <p className="error" role="alert">
            [ERR]: {eroare}
          </p>
        )}
        {mesaj && <p className="info" role="status">[SYS]: {mesaj}</p>}

        <h2>&gt;&gt; LAST_LOGINS</h2>
        {jurnal.length === 0 ? (
          <p className="info">[SYS]: NICIO ÎNREGISTRARE.</p>
        ) : (
          <table className={styles.jurnal}>
            <thead>
              <tr>
                <th>DATA</th>
                <th>METODĂ</th>
                <th>REZULTAT</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {jurnal.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleString("ro-RO")}</td>
                  <td>{METODE[r.metoda] ?? r.metoda}</td>
                  <td className={r.succes ? styles.ok : styles.esec}>{r.succes ? "OK" : "EȘUAT"}</td>
                  <td>{r.ip ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

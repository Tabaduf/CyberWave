/* ============================================================
   CYBERWAVE // pages/TrendingDetaliuPage.jsx
   TRENDING: pagina unei piese din catalogul public, la adresa
   /trending/piese/:id. Arată de unde vin ascultările ei: locul
   global și în fiecare regiune, ascultările pe țări, playlisturile
   publice care o conțin și câte ascultări i-ai dat tu.
   Datele vin de la GET /trending/piese/:id?perioada=...
   ============================================================ */

import { useEffect, useState } from "react";
import { Link, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import { fetchTrendingPiesa } from "../api.js";
import { ETICHETE_FORMAT, PERIOADE_TRENDING } from "../constants.js";
import { formatTimp } from "../format.js";
import styles from "./TrendingPage.module.css";

export default function TrendingDetaliuPage() {
  const { id } = useParams();
  const app = useOutletContext();
  const [params, setParams] = useSearchParams();
  const perioada = PERIOADE_TRENDING.some((p) => p.id === params.get("perioada"))
    ? params.get("perioada")
    : "7d";

  const [date, setDate] = useState(null);
  const [eroare, setEroare] = useState(null);

  useEffect(() => {
    let ignore = false;
    fetchTrendingPiesa(id, perioada)
      .then((d) => {
        if (ignore) return;
        setDate(d);
        setEroare(null);
      })
      .catch((err) => {
        if (!ignore) setEroare(err.message);
      });
    return () => {
      ignore = true;
    };
  }, [id, perioada, app.versiuneTrending]);

  if (eroare) {
    return (
      <div className="container">
        <section className={`panel ${styles.trending}`}>
          <h2>&gt;&gt; TRACK_NOT_FOUND</h2>
          <p className="error" data-testid="error">
            [ERR]: {eroare}
          </p>
          <Link to="/trending">◂ ÎNAPOI LA TRENDING</Link>
        </section>
      </div>
    );
  }

  if (!date) {
    return (
      <div className="container">
        <p className="info" data-testid="loading">
          [SYS]: READING CHART DATA<span className="cursor">_</span>
        </p>
      </div>
    );
  }

  const { piesa: p } = date;
  const piesa = app.catalog.find((x) => x.catalogId === p.id); // piesa din aplicație (▶, ♥)
  const liked = piesa ? app.likedIds.includes(piesa.id) : false;
  const inCoada = app.piese.some((x) => x.catalog_id === p.id);
  const maxTara = date.peTari[0]?.n || 1;

  return (
    <div className="container">
      <section className={`panel ${styles.trending}`} data-testid="trend-detail" data-gen={p.gen}>
        <Link to={`/trending?perioada=${perioada}`} className={styles.back}>
          ◂ ÎNAPOI LA TRENDING
        </Link>
        <p className={styles.cmd}>$ stat /catalog/{p.id} --since={perioada}</p>

        <div className={styles.antet}>
          <span className={styles.mare}>{date.pozitieGlobala ? `#${date.pozitieGlobala}` : "—"}</span>
          <div>
            <h2 data-testid="trend-detail-title">{p.titlu}</h2>
            <p className={styles.sub}>
              {p.artist} · {p.tara_artist_nume}
              <span className="gen-tag" data-gen={p.gen}>{p.gen.toUpperCase()}</span>
              <span className={`badge badge-${p.format}`}>{ETICHETE_FORMAT[p.format]}</span>
              {p.bpm} BPM · {formatTimp(p.durata)}
            </p>
          </div>
        </div>

        <div className={styles.perioade} role="group" aria-label="Perioada">
          {PERIOADE_TRENDING.map((x) => (
            <button
              key={x.id}
              type="button"
              className={perioada === x.id ? `${styles.perioada} ${styles.activ}` : styles.perioada}
              aria-pressed={perioada === x.id}
              onClick={() => setParams({ perioada: x.id }, { replace: true })}
            >
              {x.text}
            </button>
          ))}
        </div>

        <div className={styles.cifre}>
          <div className={styles.cifra}>
            <strong>{date.ascultari}</strong>
            <span>ASCULTĂRI</span>
          </div>
          <div className={styles.cifra}>
            <strong>{date.pozitieGlobala ? `#${date.pozitieGlobala}` : "—"}</strong>
            <span>LOC GLOBAL</span>
          </div>
          <div className={styles.cifra}>
            <strong>♥ {p.likes}</strong>
            <span>LIKE-URI</span>
          </div>
          <div className={styles.cifra}>
            <strong data-testid="trend-detail-mele">{date.ascultariMele}</strong>
            <span>ASCULTĂRILE TALE (TOTAL)</span>
          </div>
        </div>

        {piesa && (
          <div className={styles.actiuni}>
            <button
              type="button"
              className="action-btn"
              onClick={() => app.handleAlegePiesa(piesa, [piesa])}
              data-testid="trend-play"
            >
              {app.curentId === piesa.id && app.ruleaza ? "◉ ON DECK" : "▶ PLAY ON DECK"}
            </button>
            <button
              type="button"
              className={liked ? "action-btn liked-on" : "action-btn"}
              aria-pressed={liked}
              onClick={() => app.handleLike(piesa)}
              data-testid="trend-like"
            >
              {liked ? "♥ LIKED" : "♡ LIKE"}
            </button>
            <button
              type="button"
              className="action-btn"
              disabled={inCoada}
              onClick={() => app.handleCopiazaInCoada(piesa)}
              data-testid="trend-queue"
            >
              {inCoada ? "✓ IN QUEUE" : "+ QUEUE"}
            </button>
          </div>
        )}

        <div className={styles.coloane}>
          <div>
            <h2>&gt;&gt; LOC PE REGIUNI</h2>
            <table className={styles.tabel}>
              <thead>
                <tr>
                  <th>REGIUNE</th>
                  <th className={styles.dreapta}>LOC</th>
                  <th className={styles.dreapta}>ASCULTĂRI</th>
                </tr>
              </thead>
              <tbody>
                {date.peRegiuni.map((r) => (
                  <tr key={r.cod}>
                    <td>{r.nume}</td>
                    <td className={styles.dreapta}>#{r.poz}</td>
                    <td className={styles.dreapta}>{r.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h2>&gt;&gt; ASCULTĂRI PE ȚĂRI</h2>
            <ol className={styles.lista}>
              {date.peTari.map((t) => (
                <li key={t.cod} className={styles.rand} style={{ gridTemplateColumns: "3rem 1fr 3.5rem" }}>
                  <strong>{t.cod}</strong>
                  <div className={styles.bara} title={t.nume}>
                    <span style={{ width: `${(t.n / maxTara) * 100}%` }} />
                  </div>
                  <span className={styles.numar}>{t.n}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        <h2>&gt;&gt; ÎN PLAYLISTURI PUBLICE</h2>
        <p>
          {date.playlisturi.length === 0
            ? "—"
            : date.playlisturi.map((pl) => (
                <span key={pl.id} className="gen-tag" data-gen={pl.gen} style={{ marginRight: 8 }}>
                  {pl.nume}
                </span>
              ))}
        </p>
      </section>
    </div>
  );
}

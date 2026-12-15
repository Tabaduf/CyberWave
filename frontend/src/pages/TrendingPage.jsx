/* ============================================================
   CYBERWAVE // pages/TrendingPage.jsx
   TRENDING, la adresa /trending (ca Spotify Charts).

   Patru clasamente, în sub-taburi: PIESE, PLAYLISTURI, ARTIȘTI, GENURI.
   Filtre: regiune -> țară, gen, perioadă (24h / 7 zile / tot).
   Filtrele și sub-tabul stau în adresă (?tab=artisti&tara=RO&perioada=24h),
   deci reîncărcarea sau un link trimis cuiva arată exact același clasament.

   Datele vin de la GET /trending/:tip. Clasamentul se cere din nou și când
   app.versiuneTrending crește: o ascultare de-a ta tocmai s-a numărat
   sau ai dat ♥, deci se vede imediat cum urcă piesa.
   ============================================================ */

import { useEffect, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import HartaRegiuni from "../components/HartaRegiuni.jsx";
import { fetchHarta, fetchTari, fetchTrending } from "../api.js";
import { PERIOADE_TRENDING } from "../constants.js";
import useAuth from "../auth/useAuth.js";
import styles from "./TrendingPage.module.css";

const TABURI = [
  { id: "piese", text: "♫ PIESE" },
  { id: "playlisturi", text: "▤ PLAYLISTURI" },
  { id: "artisti", text: "☻ ARTIȘTI" },
  { id: "genuri", text: "◈ GENURI" },
];

// ▲3 / ▼1 / = / NEW; null = perioada „tot” (nu are cu ce compara)
function Schimbare({ valoare }) {
  if (valoare === null || valoare === undefined) return <span className={styles.schimbare}>·</span>;
  if (valoare === "NEW") return <span className={`${styles.schimbare} ${styles.nou}`}>NEW</span>;
  if (valoare > 0) return <span className={`${styles.schimbare} ${styles.sus}`}>▲{valoare}</span>;
  if (valoare < 0) return <span className={`${styles.schimbare} ${styles.jos}`}>▼{-valoare}</span>;
  return <span className={styles.schimbare}>=</span>;
}

export default function TrendingPage() {
  const app = useOutletContext();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();

  const tab = TABURI.some((t) => t.id === params.get("tab")) ? params.get("tab") : "piese";
  const regiune = params.get("regiune") ?? "";
  const tara = params.get("tara") ?? "";
  const gen = params.get("gen") ?? "";
  const perioada = PERIOADE_TRENDING.some((p) => p.id === params.get("perioada"))
    ? params.get("perioada")
    : "7d";

  const [geografie, setGeografie] = useState({ regiuni: [], tari: [] });
  const [date, setDate] = useState(null);
  const [harta, setHarta] = useState(null);
  const [eroare, setEroare] = useState(null);
  // Cererea curentă (filtrele ei); loading = încă nu a sosit răspunsul pentru ea
  const cheie = [tab, regiune, tara, gen, perioada, app.versiuneTrending].join("|");
  const [cheieIncarcata, setCheieIncarcata] = useState(null);
  const loading = cheieIncarcata !== cheie;

  // Lista regiunilor și a țărilor, pentru select-uri (o singură dată)
  useEffect(() => {
    fetchTari().then(setGeografie).catch(() => {});
  }, []);

  // Clasamentul (și harta, pe GENURI), la fiecare schimbare de filtre
  useEffect(() => {
    let ignore = false;
    const filtre = { regiune, tara, perioada, gen: tab === "genuri" ? "" : gen, limita: 20 };
    Promise.all([fetchTrending(tab, filtre), tab === "genuri" ? fetchHarta(perioada) : null])
      .then(([clasament, h]) => {
        if (ignore) return;
        setDate(clasament);
        setHarta(h);
        setEroare(null);
      })
      .catch((err) => {
        if (!ignore) setEroare(err.message);
      })
      .finally(() => {
        if (!ignore) setCheieIncarcata(cheie);
      });
    return () => {
      ignore = true;
    };
  }, [tab, regiune, tara, gen, perioada, cheie]);

  // Schimbă un filtru în adresă (valoare goală = filtrul dispare)
  function seteaza(schimbari) {
    const nou = new URLSearchParams(params);
    for (const [k, v] of Object.entries(schimbari)) {
      if (v) nou.set(k, v);
      else nou.delete(k);
    }
    setParams(nou, { replace: true });
  }

  const tariRegiune = geografie.tari.filter((t) => !regiune || t.regiune === regiune);
  const rezultate = date?.rezultate ?? [];
  const maxim = rezultate[0]?.ascultari || 1;

  // Piesele din clasament, ca piese ale aplicației (pentru ▶ și ♥)
  const dinCatalog = (catalogId) => app.catalog.find((p) => p.catalogId === catalogId);
  const pieseClasament = tab === "piese" ? rezultate.map((r) => dinCatalog(r.id)).filter(Boolean) : [];
  const inCoada = (catalogId) => app.piese.some((p) => p.catalog_id === catalogId);

  // Descrierea filtrelor, în stilul terminalului
  const numeRegiune = geografie.regiuni.find((r) => r.cod === regiune)?.nume;
  const numeTara = geografie.tari.find((t) => t.cod === tara)?.nume;
  const loc = numeTara ?? numeRegiune ?? "GLOBAL";
  const textPerioada = PERIOADE_TRENDING.find((p) => p.id === perioada).text;

  function actiuni(r) {
    if (tab === "piese") {
      const piesa = dinCatalog(r.id);
      if (!piesa) return null;
      const liked = app.likedIds.includes(piesa.id);
      return (
        <>
          <button
            type="button"
            className={styles.play}
            onClick={() => app.handleAlegePiesa(piesa, pieseClasament)}
            aria-label={`Redă ${piesa.titlu}`}
            data-testid="trend-play"
          >
            {app.curentId === piesa.id && app.ruleaza ? "◉" : "▶"}
          </button>
          <button
            type="button"
            className={liked ? "like-btn on" : "like-btn"}
            aria-pressed={liked}
            onClick={() => app.handleLike(piesa)}
            aria-label={liked ? `Scoate ${piesa.titlu} din Liked` : `Adaugă ${piesa.titlu} la Liked`}
            data-testid="trend-like"
          >
            {liked ? "♥" : "♡"}
          </button>
          <button
            type="button"
            className={styles.coada}
            disabled={inCoada(r.id)}
            onClick={() => app.handleCopiazaInCoada(piesa)}
            data-testid="trend-queue"
          >
            {inCoada(r.id) ? "✓ IN QUEUE" : "+ QUEUE"}
          </button>
        </>
      );
    }
    if (tab === "playlisturi") {
      const pl = app.playlisturiPublice.find((p) => p.id === r.id);
      return (
        pl && (
          <button
            type="button"
            className={styles.play}
            onClick={() => app.handleRedaPlaylistPublic(pl)}
            aria-label={`Redă playlistul ${pl.nume}`}
            data-testid="trend-play"
          >
            ▶
          </button>
        )
      );
    }
    if (tab === "artisti") {
      const piese = app.catalog.filter((p) => p.artist === r.nume);
      return (
        piese.length > 0 && (
          <button
            type="button"
            className={styles.play}
            onClick={() => app.handleAlegePiesa(piese[0], piese)}
            aria-label={`Redă piesele lui ${r.nume}`}
            data-testid="trend-play"
          >
            ▶
          </button>
        )
      );
    }
    return null;
  }

  function titlu(r) {
    if (tab === "piese") {
      return (
        <>
          <Link to={`/trending/piese/${r.id}?perioada=${perioada}`} className={styles.nume} data-testid="trend-link">
            {r.titlu}
          </Link>
          <span className={styles.sub}>
            {r.artist} · {r.tara_artist} <span className="gen-tag" data-gen={r.gen}>{r.gen.toUpperCase()}</span>
            {r.likes > 0 && <span className={styles.likes}>♥ {r.likes}</span>}
          </span>
        </>
      );
    }
    if (tab === "playlisturi") {
      return (
        <>
          <span className={styles.nume}>{r.nume}</span>
          <span className={styles.sub}>
            {r.nr_piese} PIESE · <span className="gen-tag" data-gen={r.gen}>{r.gen.toUpperCase()}</span>
            <span className={styles.descriere}>{r.descriere}</span>
          </span>
        </>
      );
    }
    if (tab === "artisti") {
      return (
        <>
          <span className={styles.nume}>{r.nume}</span>
          <span className={styles.sub}>
            {r.tara_nume} · {r.nr_piese} PIESE <span className="gen-tag" data-gen={r.gen}>{r.gen.toUpperCase()}</span>
          </span>
        </>
      );
    }
    return (
      <span className="gen-tag" data-gen={r.nume}>
        {r.nume.toUpperCase()}
      </span>
    );
  }

  return (
    <div className="container">
      <section className={`panel ${styles.trending}`} data-testid="trending">
        <p className={styles.cmd}>$ top --charts --region={regiune || "global"} --since={perioada}</p>
        <h2>&gt;&gt; TRENDING // {loc.toUpperCase()}</h2>

        {/* Filtrele: regiune -> țară, gen, perioadă */}
        <div className={styles.filtre}>
          <label>
            REGIUNE
            <select
              value={regiune}
              onChange={(e) => seteaza({ regiune: e.target.value, tara: "" })}
              data-testid="trend-regiune"
            >
              <option value="">GLOBAL</option>
              {geografie.regiuni.map((r) => (
                <option key={r.cod} value={r.cod}>
                  {r.nume.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
          <label>
            ȚARĂ
            <select value={tara} onChange={(e) => seteaza({ tara: e.target.value })} data-testid="trend-tara">
              <option value="">TOATE</option>
              {tariRegiune.map((t) => (
                <option key={t.cod} value={t.cod}>
                  {t.nume}
                </option>
              ))}
            </select>
          </label>
          {tab !== "genuri" && (
            <label>
              GEN
              <select value={gen} onChange={(e) => seteaza({ gen: e.target.value })} data-testid="trend-gen">
                <option value="">TOATE</option>
                {app.genuri.map((g) => (
                  <option key={g.id} value={g.nume}>
                    {g.nume.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className={styles.perioade} role="group" aria-label="Perioada">
            {PERIOADE_TRENDING.map((p) => (
              <button
                key={p.id}
                type="button"
                className={perioada === p.id ? `${styles.perioada} ${styles.activ}` : styles.perioada}
                aria-pressed={perioada === p.id}
                onClick={() => seteaza({ perioada: p.id === "7d" ? "" : p.id })}
                data-testid={`trend-perioada-${p.id}`}
              >
                {p.text}
              </button>
            ))}
          </div>
        </div>

        {/* Cele 4 clasamente */}
        <div className={styles.taburi} role="tablist">
          {TABURI.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={tab === t.id ? `${styles.tab} ${styles.activ}` : styles.tab}
              onClick={() => seteaza({ tab: t.id === "piese" ? "" : t.id })}
              data-testid={`trend-tab-${t.id}`}
            >
              {t.text}
            </button>
          ))}
        </div>

        <p className={styles.rezumat}>
          {loading
            ? "[SYS]: COMPUTING CHARTS..."
            : `[SYS]: ${date?.total ?? 0} ASCULTĂRI · ${loc.toUpperCase()} · ${
                perioada === "tot" ? "TOT TIMPUL" : `ULTIMELE ${textPerioada}`
              }${perioada === "tot" ? "" : " · ▲▼ FAȚĂ DE PERIOADA ANTERIOARĂ"}`}
          {app.doarCitire && " · PREVIEW: ASCULTĂRILE TALE NU SE NUMĂRĂ"}
        </p>

        {eroare && (
          <p className="error" role="alert" data-testid="error">
            [ERR]: {eroare}
          </p>
        )}

        {tab === "genuri" && (
          <HartaRegiuni
            harta={harta}
            regiuneActiva={regiune}
            taraActiva={tara}
            onRegiune={(cod) => seteaza({ regiune: cod, tara: "" })}
            onTara={(cod, reg) => seteaza({ tara: cod, regiune: cod ? reg : regiune })}
          />
        )}

        {!loading && rezultate.length === 0 && !eroare && (
          <p className="info">[SYS_MSG]: NO PLAYS FOR THESE FILTERS.</p>
        )}

        <ol className={styles.lista}>
          {rezultate.map((r) => (
            <li
              key={r.id}
              className={styles.rand}
              data-testid="trend-row"
              data-id={r.id}
              data-gen={r.gen ?? r.nume}
            >
              <span className={styles.poz}>{String(r.poz).padStart(2, "0")}</span>
              <Schimbare valoare={r.schimbare} />
              <div className={styles.info}>{titlu(r)}</div>
              <div className={styles.bara} aria-hidden="true">
                <span style={{ width: `${(r.ascultari / maxim) * 100}%` }} />
              </div>
              <span className={styles.numar} title={`${r.procent}% din ascultări`}>
                {r.ascultari}
                <small>{tab === "genuri" ? `${r.procent}%` : "PLAYS"}</small>
              </span>
              <div className={styles.actiuni}>{actiuni(r)}</div>
            </li>
          ))}
        </ol>

        <p className={styles.nota}>
          Ascultătorii din clasament sunt simulați (14 zile de date demonstrative), plus ascultările
          reale ale conturilor: o piesă din catalog (sau copia ei din coadă) se numără după 30 de
          secunde, cel mult o dată la 10 minute, la țara din <Link to="/cont">contul tău</Link>
          {user?.tara && !app.doarCitire ? ` (acum: ${user.tara.nume})` : ""}.
          {app.doarCitire && " Vizitatorul ascultă, dar nu intră în clasament."}
        </p>
      </section>
    </div>
  );
}

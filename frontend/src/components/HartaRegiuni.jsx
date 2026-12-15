/* ============================================================
   CYBERWAVE // components/HartaRegiuni.jsx
   TRENDING: „radarul” regiunilor, în sub-tabul GENURI.
   O hartă stilizată (SVG, fără bibliotecă): fiecare regiune are
   culoarea genului care domină acolo (data-gen alege paleta, ca la
   etichetele de gen), iar fiecare țară e un punct cu genul ei.
   Click pe o regiune = filtrul de regiune; click pe o țară = filtrul de țară.
   Coordonatele sunt aproximative: x = longitudine, y = latitudine.
   ============================================================ */

import styles from "./HartaRegiuni.module.css";

/* Contururi simplificate ale continentelor (viewBox 1000 x 500) */
const FORME = {
  NA: "90,60 330,40 335,110 290,150 255,205 205,190 140,150 90,110",
  SA: "278,228 362,228 402,268 372,350 330,420 302,402 292,320 270,268",
  EU: "458,72 600,52 640,90 612,140 540,152 480,142 458,110",
  AS: "640,60 930,60 945,150 885,200 800,232 700,192 642,140",
  OC: "818,290 930,288 942,350 882,382 818,352",
};
// Africa nu are ascultători simulați: apare doar ca reper, gri
const AFRICA = "470,170 600,170 622,250 582,350 532,362 490,262 462,202";

const ETICHETE = { NA: [200, 100], SA: [330, 300], EU: [545, 95], AS: [790, 120], OC: [880, 335] };

const PUNCTE = {
  RO: [569, 122], DE: [528, 108], GB: [494, 100], FR: [506, 124], SE: [542, 78],
  US: [228, 142], CA: [222, 92], BR: [358, 278], AR: [322, 344],
  JP: [895, 150], KR: [856, 152], AU: [872, 322],
};

export default function HartaRegiuni({ harta, regiuneActiva, taraActiva, onRegiune, onTara }) {
  if (!harta) return null;

  return (
    <figure className={styles.harta} data-testid="trend-map">
      <svg viewBox="0 0 1000 470" role="img" aria-label="Genul dominant pe regiuni și țări">
        {/* Grila de fundal, ca pe un ecran radar */}
        {[100, 200, 300, 400].map((y) => (
          <line key={y} x1="0" x2="1000" y1={y} y2={y} className={styles.grila} />
        ))}
        {[200, 400, 600, 800].map((x) => (
          <line key={x} y1="0" y2="470" x1={x} x2={x} className={styles.grila} />
        ))}

        <polygon points={AFRICA} className={styles.gol}>
          <title>Africa: fără date</title>
        </polygon>

        {harta.regiuni.map((r) => {
          const activa = regiuneActiva === r.cod;
          return (
            <g
              key={r.cod}
              data-gen={r.gen_dominant ?? "all"}
              className={activa ? `${styles.regiune} ${styles.activa}` : styles.regiune}
              onClick={() => onRegiune(activa ? "" : r.cod)}
            >
              <polygon points={FORME[r.cod]}>
                <title>{`${r.nume}: ${r.gen_dominant ?? "—"} ${r.procent}% din ${r.total} ascultări`}</title>
              </polygon>
              <text x={ETICHETE[r.cod][0]} y={ETICHETE[r.cod][1]} className={styles.eticheta}>
                {r.nume.toUpperCase()}
              </text>
              <text x={ETICHETE[r.cod][0]} y={ETICHETE[r.cod][1] + 18} className={styles.gen}>
                {(r.gen_dominant ?? "—").toUpperCase()} {r.procent}%
              </text>
            </g>
          );
        })}

        {harta.regiuni.flatMap((r) =>
          r.tari.map((t) => {
            const [x, y] = PUNCTE[t.cod] ?? [0, 0];
            const activa = taraActiva === t.cod;
            return (
              <g
                key={t.cod}
                data-gen={t.gen_dominant ?? "all"}
                className={activa ? `${styles.tara} ${styles.activa}` : styles.tara}
                onClick={(e) => {
                  e.stopPropagation();
                  onTara(activa ? "" : t.cod, r.cod);
                }}
              >
                <circle cx={x} cy={y} r={activa ? 9 : 6}>
                  <title>{`${t.nume}: ${t.gen_dominant ?? "—"} ${t.procent}%`}</title>
                </circle>
                <text x={x + 10} y={y + 4} className={styles.cod}>
                  {t.cod}
                </text>
              </g>
            );
          })
        )}
      </svg>
      <figcaption className={styles.legenda}>
        [RADAR]: CULOAREA = GENUL CU CELE MAI MULTE ASCULTĂRI. CLICK PE O REGIUNE SAU O ȚARĂ PENTRU FILTRU.
      </figcaption>
    </figure>
  );
}

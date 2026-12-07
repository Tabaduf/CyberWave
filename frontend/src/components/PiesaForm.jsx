/* ============================================================
   CYBERWAVE // PiesaForm.jsx
   Etapa 7: formularul de adăugare a unei piese în coadă
   (TaskForm din ghid, pe tema proprie).

   - formular CONTROLAT: fiecare câmp are value (din state) și onChange;
   - validarea se face înainte de trimitere, iar mesajul apare sub
     câmpuri (nu cu alert);
   - formularul nu apelează fetch: dă datele mai departe prin onSubmit,
     iar pagina le trimite la server;
   - butonul se dezactivează cât se trimite (fără dublu click), iar
     câmpurile se golesc DOAR dacă salvarea a reușit.
   Etapa 8: valorile fixe vin din constants.js, clasele din
   PiesaForm.module.css (styles.nume), iar butonul are clasa globală btn.
   Etapa 10: formularul este REFOLOSIBIL: același component adaugă
   (pagina cu lista) și modifică (pagina de detaliu). Primește valorile
   de pornire (initial) și funcția de salvare (onSubmit), deci nu mai
   știe dacă adaugă sau modifică. Genurile vin de la server (GET /genuri),
   iar câmpul trimis este gen_id, cheia străină din tabela piese.
   ============================================================ */

import { useState } from "react";
import { FORMATE } from "../constants.js";
import styles from "./PiesaForm.module.css";

/* Limitele validărilor (aceleași ca în backend/src/validation.js) */
const TITLU_MAX = 100;
const BPM_MIN = 40;
const BPM_MAX = 220;

/* Valorile unei piese noi (gen_id null = fără gen) */
const GOL = { titlu: "", format: "flac", gen_id: null, bpm: 120, redata: false };

export default function PiesaForm({
  genuri = [],
  initial = GOL,
  onSubmit,
  submitLabel = "EXECUTE // ADD",
  resetDupaSalvare = true,
  arataStatus = false,
}) {
  // Câte un state pentru fiecare câmp: state-ul e "sursa de adevăr".
  // Pornesc de la valorile primite prin initial (goale la adăugare,
  // ale piesei la editare).
  const [titlu, setTitlu] = useState(initial.titlu);
  const [format, setFormat] = useState(initial.format);
  const [genId, setGenId] = useState(initial.gen_id);
  const [bpm, setBpm] = useState(String(initial.bpm)); // text, cum vine din câmp; devine număr la trimitere
  const [redata, setRedata] = useState(initial.redata);
  const [eroare, setEroare] = useState("");
  const [trimite, setTrimite] = useState(false);

  // Întoarce mesajul de eroare sau "" dacă totul e în regulă
  function valideaza() {
    const t = titlu.trim();
    if (t === "") return "[ERR]: TITLE IS REQUIRED.";
    if (t.length > TITLU_MAX) return `[ERR]: TITLE CAN HAVE AT MOST ${TITLU_MAX} CHARACTERS.`;

    // Validarea specifică temei: tempo-ul e un număr întreg între 40 și 220
    const n = Number(bpm);
    if (bpm.trim() === "" || !Number.isInteger(n) || n < BPM_MIN || n > BPM_MAX) {
      return `[ERR]: BPM MUST BE A WHOLE NUMBER BETWEEN ${BPM_MIN} AND ${BPM_MAX}.`;
    }
    return "";
  }

  async function handleSubmit(e) {
    e.preventDefault(); // oprește reîncărcarea paginii (comportamentul implicit al formularului)

    const mesaj = valideaza();
    if (mesaj) {
      setEroare(mesaj); // nu se trimite nimic la server
      return;
    }

    setEroare(""); // ștergem eroarea rămasă de la o încercare anterioară
    setTrimite(true); // buton dezactivat + text "SAVING..."
    try {
      // FĂRĂ id: id-ul îl dă serverul. Durata, liked și coperta nu sunt în
      // formular: la adăugare serverul pune valorile implicite, la editare rămân.
      await onSubmit({
        titlu: titlu.trim(),
        format,
        gen_id: genId,
        bpm: Number(bpm),
        redata,
      });
      // Ajungem aici doar dacă salvarea a reușit: abia acum golim formularul
      if (resetDupaSalvare) {
        setTitlu(GOL.titlu);
        setFormat(GOL.format);
        setGenId(GOL.gen_id);
        setBpm(String(GOL.bpm));
        setRedata(GOL.redata);
      }
    } catch (err) {
      // Serverul oprit / eroare: mesajul apare aici, iar textul scris rămâne în câmp
      setEroare(`[ERR]: COULD NOT SAVE (${err.message}).`);
    } finally {
      setTrimite(false); // butonul revine, oricum s-ar fi terminat cererea
    }
  }

  return (
    // noValidate: mesajele sunt cele din cod, nu cele implicite ale browserului
    <form className={styles.form} onSubmit={handleSubmit} noValidate data-testid="form">
      <label>
        [TITLE]
        <input
          type="text"
          value={titlu}
          onChange={(e) => setTitlu(e.target.value)}
          placeholder="ARTIST - TRACK_NAME"
          maxLength={TITLU_MAX}
          aria-invalid={eroare.includes("TITLE")}
          data-testid="form-title"
        />
      </label>

      <label>
        [FORMAT]
        <select value={format} onChange={(e) => setFormat(e.target.value)} data-testid="form-format">
          {FORMATE.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </label>

      {/* Genul și tempo-ul, pe un rând */}
      <div className={styles.row}>
        <label>
          [GENRE]
          {/* Valorile din select sunt text: "" devine null (fără gen), restul număr */}
          <select
            value={genId ?? ""}
            onChange={(e) => setGenId(e.target.value === "" ? null : Number(e.target.value))}
            data-testid="form-gen_id"
          >
            <option value="">— NO GENRE —</option>
            {genuri.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nume.toUpperCase()}
              </option>
            ))}
          </select>
        </label>

        <label>
          [BPM]
          <input
            type="number"
            value={bpm}
            onChange={(e) => setBpm(e.target.value)}
            min={BPM_MIN}
            max={BPM_MAX}
            aria-invalid={eroare.includes("BPM")}
            data-testid="form-bpm"
          />
        </label>
      </div>

      {/* Etapa 10: bifa „redată” apare doar la editare */}
      {arataStatus && (
        <label className={styles.checkbox}>
          <input
            type="checkbox"
            checked={redata}
            onChange={(e) => setRedata(e.target.checked)}
            data-testid="form-redata"
          />
          [PLAYED]
        </label>
      )}

      {/* Mesajul de eroare, lângă formular */}
      {eroare && (
        <p className="error" role="alert" data-testid="form-error">
          {eroare}
        </p>
      )}

      <button type="submit" className="btn" disabled={trimite} data-testid="form-submit">
        {trimite ? "SAVING..." : submitLabel}
      </button>
    </form>
  );
}

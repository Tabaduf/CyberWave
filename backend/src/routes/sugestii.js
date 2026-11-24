/* ============================================================
   CYBERWAVE // routes/sugestii.js
   Etapa 9: rutele /sugestii (piesele din panoul RANDOM).
   Sunt tot piese, deci se validează la fel ca /piese.
   ============================================================ */

import { creeazaRouter } from "./colectie.js";
import { valideazaPiesa } from "../validation.js";
import { SUGESTII } from "../date.js";

export default creeazaRouter({
  dateInitiale: SUGESTII,
  valideaza: valideazaPiesa,
  mesaj404: "Sugestia nu există",
});

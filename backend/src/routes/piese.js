/* ============================================================
   CYBERWAVE // routes/piese.js
   Etapa 9: rutele /piese (coada principală, resource din tw.json).
   ============================================================ */

import { creeazaRouter } from "./colectie.js";
import { valideazaPiesa } from "../validation.js";
import { PIESE } from "../date.js";

export default creeazaRouter({
  dateInitiale: PIESE,
  valideaza: valideazaPiesa,
  mesaj404: "Piesa nu există",
});

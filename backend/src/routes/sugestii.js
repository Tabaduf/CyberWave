/* ============================================================
   CYBERWAVE // routes/sugestii.js
   Rutele /sugestii (piesele din panoul RANDOM).
   Etapa 10: sunt rândurile din tabela piese cu sursa = 'random',
   deci folosesc aceleași rute și aceeași validare ca /piese.
   ============================================================ */

import { creeazaRouterPiese } from "./piese.js";

export default creeazaRouterPiese("random", "Sugestia nu există");

/* ============================================================
   CYBERWAVE // routes/playlisturi.js
   Etapa 9: rutele /playlisturi (nume, gen, id-urile pieselor).
   ============================================================ */

import { creeazaRouter } from "./colectie.js";
import { valideazaPlaylist } from "../validation.js";
import { PLAYLISTURI } from "../date.js";

export default creeazaRouter({
  dateInitiale: PLAYLISTURI,
  valideaza: valideazaPlaylist,
  mesaj404: "Playlistul nu există",
});

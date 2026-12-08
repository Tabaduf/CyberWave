/* ============================================================
   CYBERWAVE // auth/ProtectedRoute.jsx
   Etapa 11: rutele private. Fără sesiune -> /login, iar după
   autentificare utilizatorul revine la pagina pe care o ceruse
   (adresa ei e trimisă în state.from).

   Este o rută-părinte fără path (App.jsx), deci desenează pagina
   copil prin <Outlet />. Starea aplicației vine de la Layout prin
   context și trebuie dată mai departe, altfel useOutletContext()
   din pagini ar primi undefined.

   Protecția reală e pe server (requireAuth): aici doar nu arătăm
   pagini care oricum nu ar primi date.
   ============================================================ */

import { Navigate, Outlet, useLocation, useOutletContext } from "react-router-dom";
import useAuth from "./useAuth.js";

export default function ProtectedRoute() {
  const { user, verificare, iesireVoluntara } = useAuth();
  const location = useLocation();
  const app = useOutletContext();

  if (verificare) {
    return (
      <div className="container">
        <p className="info" data-testid="loading">
          [SYS]: CHECKING SESSION<span className="cursor">_</span>
        </p>
      </div>
    );
  }

  if (!user) {
    // După LOGOUT nu se ține minte pagina (următorul cont pornește de la /)
    return <Navigate to="/login" replace state={iesireVoluntara ? null : { from: location }} />;
  }

  return <Outlet context={app} />;
}

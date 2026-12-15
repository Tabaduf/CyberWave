/* ============================================================
   CYBERWAVE // App.jsx
   Etapa 8: App rămâne doar cu harta rutelor (React Router).
   Starea și funcțiile din Etapele 5-7 s-au mutat în
   hooks/useCyberwave.js, apelat de Layout; conținutul paginii
   principale e acum în pages/PiesePage.jsx.

   Layout (ruta fără path) înconjoară fiecare pagină: antetul,
   navigația și bara de jos se desenează o singură dată, iar
   pagina potrivită cu adresa apare în locul lui <Outlet />.

   Etapa 11: rute publice (/login, /register, /despre) și rute
   private, puse sub ProtectedRoute (fără sesiune -> /login).
   key={user?.id} pe Layout: alt utilizator (login, logout, vizitator)
   înseamnă un Layout NOU, cu starea goală, deci datele unui cont nu
   rămân pe ecran după ce intră altcineva.
   ============================================================ */

import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import ProtectedRoute from "./auth/ProtectedRoute.jsx";
import useAuth from "./auth/useAuth.js";
import PiesePage from "./pages/PiesePage.jsx";
import PiesaDetaliuPage from "./pages/PiesaDetaliuPage.jsx";
import DesprePage from "./pages/DesprePage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";
import ContPage from "./pages/ContPage.jsx";
import TrendingPage from "./pages/TrendingPage.jsx";
import TrendingDetaliuPage from "./pages/TrendingDetaliuPage.jsx";
import NotFoundPage from "./pages/NotFoundPage.jsx";

// Ruta de detaliu folosește resursa din tw.json: /piese/:id
export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route element={<Layout key={user?.id ?? "anonim"} />}>
        {/* Publice */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/despre" element={<DesprePage />} />

        {/* Private: doar cu sesiune (utilizator sau vizitator) */}
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<PiesePage />} />
          <Route path="/piese/:id" element={<PiesaDetaliuPage />} />
          <Route path="/cont" element={<ContPage />} />
          {/* TRENDING: clasamentele și detaliul unei piese din catalogul public */}
          <Route path="/trending" element={<TrendingPage />} />
          <Route path="/trending/piese/:id" element={<TrendingDetaliuPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

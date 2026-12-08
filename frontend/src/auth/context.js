// Etapa 11: contextul cu sesiunea (separat de AuthProvider, ca fișierul
// componentei să exporte doar componente; vezi AuthContext.jsx și useAuth.js)
import { createContext } from "react";

export const AuthContext = createContext(null);

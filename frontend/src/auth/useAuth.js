// Etapa 11: const { user, login, logout, ... } = useAuth();
import { useContext } from "react";
import { AuthContext } from "./context.js";

export default function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth trebuie folosit în interiorul <AuthProvider>");
  return auth;
}

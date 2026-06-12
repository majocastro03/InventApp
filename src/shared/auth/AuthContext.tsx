import { createContext, type ComponentChildren } from "preact";
import { useCallback, useContext, useEffect, useState } from "preact/hooks";
import type { User } from "@/shared/db/schema";
import { login as verifyLogin, getUserById } from "@/modules/auth/services/authService";

const SESSION_KEY = "inventapp.session";

interface AuthApi {
  user: User | null;
  ready: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
}

const AuthContext = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: ComponentChildren }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  // Restore a saved session on startup.
  useEffect(() => {
    const saved = localStorage.getItem(SESSION_KEY);
    const id = saved ? Number(saved) : NaN;
    if (!Number.isFinite(id)) {
      setReady(true);
      return;
    }
    getUserById(id)
      .then((found) => setUser(found))
      .catch((err) => console.error(err))
      .finally(() => setReady(true));
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const found = await verifyLogin(username.trim(), password);
    if (!found) return false;
    localStorage.setItem(SESSION_KEY, String(found.id));
    setUser(found);
    return true;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, ready, login, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}

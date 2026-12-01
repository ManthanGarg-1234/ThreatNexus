import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const TOKEN_KEY = 'threatnexus.session';
const EXPIRY_KEY = 'threatnexus.sessionExpiry';

interface AuthState {
  token: string | null;
  expiresAt: string | null;
  isAuthenticated: boolean;
  notice: string | null;
  setNotice: (message: string | null) => void;
  login: (token: string, expiresAt: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

function readToken() {
  const token = sessionStorage.getItem(TOKEN_KEY);
  const expiresAt = sessionStorage.getItem(EXPIRY_KEY);
  const expiryTime = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  if (!token || !expiresAt || !Number.isFinite(expiryTime) || expiryTime <= Date.now()) {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRY_KEY);
    return null;
  }
  return { token, expiresAt };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(readToken);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const clear = () => {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(EXPIRY_KEY);
      setSession(null);
    };
    window.addEventListener('threatnexus:unauthorized', clear);
    return () => window.removeEventListener('threatnexus:unauthorized', clear);
  }, []);

  useEffect(() => {
    if (!session) return;

    const expiresAt = Date.parse(session.expiresAt);
    const delay = Math.max(0, expiresAt - Date.now());
    const timer = window.setTimeout(
      () => {
        if (Date.now() >= expiresAt) {
          sessionStorage.removeItem(TOKEN_KEY);
          sessionStorage.removeItem(EXPIRY_KEY);
          setSession(null);
        } else {
          setSession({ ...session });
        }
      },
      Math.min(delay, 2_147_483_647),
    );

    return () => window.clearTimeout(timer);
  }, [session]);

  const value = useMemo<AuthState>(
    () => ({
      token: session?.token ?? null,
      expiresAt: session?.expiresAt ?? null,
      isAuthenticated: Boolean(session),
      notice,
      setNotice,
      login(token, expiresAt) {
        if (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now()) {
          throw new Error('The server returned an invalid session expiry.');
        }
        sessionStorage.setItem(TOKEN_KEY, token);
        sessionStorage.setItem(EXPIRY_KEY, expiresAt);
        setNotice(null);
        setSession({ token, expiresAt });
      },
      logout() {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(EXPIRY_KEY);
        setSession(null);
      },
    }),
    [notice, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

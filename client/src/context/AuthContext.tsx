import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, ApiError, errorDetail, onUnauthorized, type RegisterInput } from '../lib/api';
import { tokenStore } from '../lib/config';
import type { SelfUser } from '../lib/types';

interface AuthValue {
  user: SelfUser | null;
  loading: boolean;
  /** Why the user is looking at the login screen when they didn't sign out themselves. */
  notice: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: SelfUser) => void;
  /** Re-checks the session with /auth/me; signs out only if the server answers 401. */
  verifySession: () => Promise<void>;
  /** Retries restoring the session after the server was unreachable at startup. */
  retry: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<SelfUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const verifying = useRef<Promise<void> | null>(null);

  const endSession = useCallback((reason: string) => {
    tokenStore.clear();
    setUserState(null);
    setNotice(reason);
  }, []);

  /** Restores the session on page load. Only a 401 discards the stored token. */
  const restore = useCallback(async () => {
    setLoading(true);
    try {
      const { user } = await api.me();
      setUserState(user);
      setNotice(null);
    } catch (err) {
      setUserState(null);
      if (err instanceof ApiError && err.status === 401) {
        // Not signed in, or the token is no longer valid. Explain only if there was a session to lose.
        const hadToken = tokenStore.get() !== null;
        tokenStore.clear();
        setNotice(hadToken ? `Your session ended: ${errorDetail(err)}` : null);
      } else {
        // Server error or offline: keep the token so a retry can restore the session.
        setNotice(`Couldn't restore your session: ${errorDetail(err)}`);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const verifySession = useCallback(() => {
    verifying.current ??= api
      .me()
      .then(({ user }) => setUserState(user))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) endSession(`Your session ended: ${errorDetail(err)}`);
        // Anything else (5xx, network): stay signed in; the next request will tell.
      })
      .finally(() => {
        verifying.current = null;
      });
    return verifying.current;
  }, [endSession]);

  useEffect(() => {
    void restore();
  }, [restore]);

  useEffect(() => {
    // A data request got 401: confirm with /auth/me before signing out.
    onUnauthorized(() => void verifySession());
    return () => onUnauthorized(null);
  }, [verifySession]);

  const login = useCallback(async (email: string, password: string) => {
    const { user } = await api.login(email, password); // token is stored before this resolves
    setNotice(null);
    setUserState(user);
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const { user } = await api.register(input);
    setNotice(null);
    setUserState(user);
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setNotice(null);
    setUserState(null);
  }, []);

  const retry = useCallback(() => void restore(), [restore]);

  const value = useMemo<AuthValue>(
    () => ({ user, loading, notice, login, register, logout, setUser: setUserState, verifySession, retry }),
    [user, loading, notice, login, register, logout, verifySession, retry],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** The signed-in user; only call inside routes guarded by RequireAuth. */
export function useCurrentUser(): SelfUser {
  const { user } = useAuth();
  if (!user) throw new Error('No signed-in user');
  return user;
}

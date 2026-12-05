import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {useNavigate} from 'react-router';
import {apiPost, setOnUnauthorized} from '../api';
import type {User} from '../types';
import {isIdleTimedOut, useIdleTimeout} from './idleTimeout';
import {
  clearSession,
  markActive,
  readLastActive,
  readSession,
  writeSession,
  type Session,
} from './session';
import {AuthContext, type Auth} from './useAuth';

/**
 * True if this tab held a session that ended while it was closed or asleep:
 * activity was recorded (so there was no logout), but the session has gone
 * idle or its token has expired.
 */
function sessionEndedOnLoad(): boolean {
  return (
    readLastActive() !== null && (readSession() === null || isIdleTimedOut())
  );
}

/** Asks the server to revoke the token, so a copy of it stops working too. */
function revokeToken(): void {
  // Doesn't wait: the session ends here even if the tablet is offline. The
  // request reads the token before the session is cleared.
  apiPost('/api/auth/logout', {}).catch(() => {});
}

/** Holds the login state for the app. Must sit inside the router. */
export function AuthProvider({children}: {children: ReactNode}) {
  const [endedOnLoad] = useState(sessionEndedOnLoad);
  const [user, setUser] = useState<User | null>(() =>
    endedOnLoad ? null : (readSession()?.user ?? null),
  );
  // Kept here, not in router state: when the user is cleared, ProtectedRoute
  // sends the page to /login on its own and that would drop router state.
  const [sessionExpired, setSessionExpired] = useState(endedOnLoad);
  const navigate = useNavigate();

  // For the 401 handler, which must not act once the user has logged out.
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const login = useCallback(async (email: string, password: string) => {
    const session = await apiPost<Session>('/api/auth/login', {
      email,
      password,
    });
    writeSession(session);
    markActive();
    setSessionExpired(false);
    setUser(session.user);
  }, []);

  /**
   * Forgets the session in this tab and shows the login page, with the
   * "Session expired" message if it ended without a logout.
   */
  const endSession = useCallback(
    (expired: boolean) => {
      clearSession();
      setSessionExpired(expired);
      setUser(null);
      navigate('/login', {replace: true});
    },
    [navigate],
  );

  const logout = useCallback(() => {
    revokeToken();
    endSession(false);
  }, [endSession]);

  // No activity for IDLE_TIMEOUT_MS: revoke the token like logout (AC 31.1).
  const expire = useCallback(() => {
    revokeToken();
    endSession(true);
  }, [endSession]);

  useIdleTimeout(expire, user !== null);

  // A reloaded tab whose session ended while it was away already starts
  // logged out, with the message, and ProtectedRoute sends it to /login. Its
  // token may still work if it only went idle, so revoke it, then forget it.
  useEffect(() => {
    if (!endedOnLoad) return;
    revokeToken();
    clearSession();
  }, [endedOnLoad]);

  // Any API call answered 401 means the session is over, so the token is
  // already refused and there is nothing to revoke (AC 31.3).
  useEffect(() => {
    setOnUnauthorized(() => {
      if (userRef.current) endSession(true);
    });
    return () => setOnUnauthorized(undefined);
  }, [endSession]);

  const auth = useMemo<Auth>(
    () => ({user, login, logout, sessionExpired}),
    [user, login, logout, sessionExpired],
  );
  return <AuthContext value={auth}>{children}</AuthContext>;
}

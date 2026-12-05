import type {User} from '../types';

/** What POST /api/auth/login returns. expiresAt is Unix time in seconds. */
export interface Session {
  token: string;
  expiresAt: number;
  user: User;
}

const KEY = 'walkthrough.session';

// When the user last clicked, pressed a key or touched the screen (story 31).
// It is kept apart from the session so the token is not rewritten on every
// key press, and it outlives a reload so a reload doesn't restart the idle
// timeout. It is only set while logged in: clearSession removes it.
const LAST_ACTIVE_KEY = 'walkthrough.lastActive';

// sessionStorage clears when the tab closes (decision D3). Access can throw,
// e.g. with storage blocked, so every call is wrapped.

/** The stored session, or null if there is none or it has expired. */
export function readSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as Partial<Session>;
    if (
      typeof session.token !== 'string' ||
      typeof session.expiresAt !== 'number' ||
      !session.user
    ) {
      return null;
    }
    if (session.expiresAt * 1000 <= Date.now()) return null;
    return session as Session;
  } catch {
    return null;
  }
}

/** Saves the session for this tab. */
export function writeSession(session: Session): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(session));
  } catch {
    // Logged in for this page view only.
  }
}

/** Forgets the session and when it was last used. */
export function clearSession(): void {
  try {
    sessionStorage.removeItem(KEY);
    sessionStorage.removeItem(LAST_ACTIVE_KEY);
  } catch {
    // Nothing stored, so nothing to clear.
  }
}

/** Records activity at `at` (Unix time in milliseconds) for this tab. */
export function markActive(at: number = Date.now()): void {
  try {
    sessionStorage.setItem(LAST_ACTIVE_KEY, String(at));
  } catch {
    // The idle timer still runs from its own copy for this page view.
  }
}

/** When this tab's session was last used, or null if nothing is recorded. */
export function readLastActive(): number | null {
  try {
    const raw = sessionStorage.getItem(LAST_ACTIVE_KEY);
    const at = raw === null ? NaN : Number(raw);
    return Number.isFinite(at) ? at : null;
  } catch {
    return null;
  }
}

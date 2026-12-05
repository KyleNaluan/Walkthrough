import {useEffect, useRef} from 'react';
import {markActive, readLastActive} from './session';

/**
 * How long a logged-in user can go without a click, key press or touch
 * before the session ends and the token is revoked (story 31).
 *
 * This is checked in the browser. Separately, Supabase tokens stop working
 * about an hour after login whatever the user is doing, because the app does
 * not refresh them: the next API call is then refused and the user sees
 * SESSION_EXPIRED_MESSAGE as well. A tab that is closed or offline when the
 * idle time runs out cannot revoke its token, which then keeps working until
 * that hour is up.
 */
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;

/** Shown on the login page after the session ended without a logout. */
export const SESSION_EXPIRED_MESSAGE = 'Session expired, please log in again';

// pointerdown covers mouse, pen and touch; touchstart is for browsers that
// don't send pointer events. API calls are not activity, so polling can't
// keep a session alive.
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const;

/** True if this tab's recorded activity is at least IDLE_TIMEOUT_MS old. */
export function isIdleTimedOut(now: number = Date.now()): boolean {
  const lastActive = readLastActive();
  return lastActive !== null && now - lastActive >= IDLE_TIMEOUT_MS;
}

/**
 * Calls `onIdle` once there has been no activity for IDLE_TIMEOUT_MS, while
 * `enabled`. Starts from the recorded last activity, or from now if none.
 */
export function useIdleTimeout(onIdle: () => void, enabled: boolean): void {
  const onIdleRef = useRef(onIdle);
  useEffect(() => {
    onIdleRef.current = onIdle;
  }, [onIdle]);

  useEffect(() => {
    if (!enabled) return;
    // Kept here too, in case sessionStorage can't be written.
    let lastActive = readLastActive() ?? Date.now();
    markActive(lastActive);
    let timer: ReturnType<typeof setTimeout> | undefined;

    // Works from the clock, not from how long the timer waited: a sleeping
    // tablet pauses timers, so one can fire late or not until the tab wakes.
    function check() {
      clearTimeout(timer);
      const remaining = lastActive + IDLE_TIMEOUT_MS - Date.now();
      if (remaining <= 0) {
        stop();
        onIdleRef.current();
      } else {
        timer = setTimeout(check, remaining);
      }
    }

    // Only records the time; check() works out the rest when the timer fires.
    function onActivity() {
      lastActive = Date.now();
      markActive(lastActive);
    }

    function onVisibilityChange() {
      if (document.visibilityState === 'visible') check();
    }

    // Capture, so a component that stops an event still counts as activity.
    const options = {capture: true, passive: true};
    function stop() {
      clearTimeout(timer);
      for (const type of ACTIVITY_EVENTS) {
        window.removeEventListener(type, onActivity, options);
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }

    for (const type of ACTIVITY_EVENTS) {
      window.addEventListener(type, onActivity, options);
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    check();
    return stop;
  }, [enabled]);
}

import { useEffect, useRef } from 'react';

export const IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const IDLE_WARNING_MS = 29 * 60 * 1000; // Warn 1 minute before logout
export const LAST_ACTIVITY_STORAGE_KEY = 'ccps_last_activity_at';

interface UseIdleLogoutOptions {
  isAuthenticated: boolean;
  onIdleLogout: () => void;
  onIdleWarning?: () => void;
}

export function stampLastActivity(): void {
  try {
    localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
}

export function clearLastActivity(): void {
  try {
    localStorage.removeItem(LAST_ACTIVITY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readLastActivity(): number | null {
  try {
    const raw = localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Automatically signs the user out after 30 minutes of inactivity.
 * Uses persisted wall-clock timestamps so laptop sleep, locked phones,
 * and backgrounded browser tabs cannot bypass the idle limit.
 */
export function useIdleLogout({
  isAuthenticated,
  onIdleLogout,
  onIdleWarning,
}: UseIdleLogoutOptions): void {
  const onIdleLogoutRef = useRef(onIdleLogout);
  const onIdleWarningRef = useRef(onIdleWarning);
  const warningShownRef = useRef(false);
  const logoutTriggeredRef = useRef(false);
  const lastThrottleStampRef = useRef(0);

  useEffect(() => {
    onIdleLogoutRef.current = onIdleLogout;
  }, [onIdleLogout]);

  useEffect(() => {
    onIdleWarningRef.current = onIdleWarning;
  }, [onIdleWarning]);

  useEffect(() => {
    if (!isAuthenticated) {
      warningShownRef.current = false;
      logoutTriggeredRef.current = false;
      return;
    }

    logoutTriggeredRef.current = false;
    warningShownRef.current = false;

    const existing = readLastActivity();
    if (existing === null) {
      stampLastActivity();
    } else if (Date.now() - existing >= IDLE_TIMEOUT_MS) {
      logoutTriggeredRef.current = true;
      onIdleLogoutRef.current();
      return;
    }

    const checkInactivity = () => {
      if (logoutTriggeredRef.current) return;
      const last = readLastActivity() ?? Date.now();
      const elapsed = Date.now() - last;

      if (elapsed >= IDLE_TIMEOUT_MS) {
        logoutTriggeredRef.current = true;
        onIdleLogoutRef.current();
        return;
      }

      if (elapsed >= IDLE_WARNING_MS && !warningShownRef.current) {
        warningShownRef.current = true;
        onIdleWarningRef.current?.();
      }
    };

    const recordActivity = () => {
      if (logoutTriggeredRef.current) return;
      const now = Date.now();
      // Check first in case device just woke from >30m sleep and first event is pointer movement
      const last = readLastActivity();
      if (last !== null && now - last >= IDLE_TIMEOUT_MS) {
        logoutTriggeredRef.current = true;
        onIdleLogoutRef.current();
        return;
      }

      if (now - lastThrottleStampRef.current >= 5000 || warningShownRef.current) {
        lastThrottleStampRef.current = now;
        warningShownRef.current = false;
        stampLastActivity();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === LAST_ACTIVITY_STORAGE_KEY && e.newValue) {
        warningShownRef.current = false;
      }
    };

    const activityEvents: Array<keyof WindowEventMap> = [
      'mousedown',
      'mousemove',
      'keydown',
      'scroll',
      'touchstart',
      'click',
    ];

    for (const evt of activityEvents) {
      window.addEventListener(evt, recordActivity, { passive: true, capture: true });
    }
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', checkInactivity);
    window.addEventListener('pageshow', checkInactivity);
    window.addEventListener('storage', handleStorage);

    const intervalId = window.setInterval(checkInactivity, 15000);

    return () => {
      window.clearInterval(intervalId);
      for (const evt of activityEvents) {
        window.removeEventListener(evt, recordActivity, true);
      }
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', checkInactivity);
      window.removeEventListener('pageshow', checkInactivity);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isAuthenticated]);
}

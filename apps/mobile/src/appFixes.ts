import { AppState } from 'react-native';
import { api } from './api';
import { useAuth } from './auth';
import { hotUpdater } from './hotUpdater';

const HOUR = 3_600_000;
let lastLook = 0;
let looking = false;
let urgent = false; // an urgent fix is downloaded and waits for a safe moment

/** Asks the server if this phone may look, and only then looks and downloads. The fix opens at the next start of the app. */
export async function lookForFix(): Promise<void> {
  if (!hotUpdater || looking || urgent || Date.now() - lastLook < HOUR) return;
  looking = true;
  try {
    if (!(await api.appFixes()).open) return;
    lastLook = Date.now();
    // In pilot mode the update server answers signed-in pilot phones only.
    const token = useAuth.getState().token;
    const fix = await hotUpdater.checkForUpdate({ updateStrategy: 'appVersion', ...(token ? { requestHeaders: { Authorization: `Bearer ${token}` } } : {}) });
    if (fix && (await fix.updateBundle())) urgent = fix.shouldForceUpdate;
  } catch {
    // No connection, an older server or a fix that did not pass its check: the app goes on as it is.
  } finally {
    looking = false;
  }
}

/** Looks now and each time the app comes back. An urgent fix opens then too, only while `atRest()`: nothing open that could be lost. */
export function startAppFixes(atRest: () => boolean): () => void {
  if (!hotUpdater) return () => undefined;
  void lookForFix();
  const sub = AppState.addEventListener('change', (st) => {
    if (st !== 'active') return;
    if (urgent && atRest()) void hotUpdater?.reload();
    else void lookForFix();
  });
  return () => sub.remove();
}

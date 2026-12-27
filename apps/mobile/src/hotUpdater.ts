import { HotUpdater } from '@hot-updater/react-native';
import { API_BASE_URL, APP_FIXES } from './config';

/**
 * The quick-fix library, or null in a build without fixes. Starting it asks the server nothing; it also tells the phone
 * that a fix opened well, so a fix that crashes on opening is undone at the next start.
 */
export const hotUpdater = APP_FIXES ? HotUpdater.init({ baseURL: () => `${API_BASE_URL}/app-fixes`, requestTimeout: 3000, onError: () => undefined }) : null;

/** The fix the app is running now ("v7"), or null on the version from the store. */
export function fixLabel(): string | null {
  const n = hotUpdater?.getReleaseLabel() ?? null;
  return n === null ? null : `v${n}`;
}

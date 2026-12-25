import { Platform } from 'react-native';
import { createApiClient } from '@wehdathub/shared';
import { toast } from './components/Toast';
import { API_BASE_URL, APP_VERSION } from './config';
import { currentLang, useAuth } from './auth';
import { BACKGROUND_WRITE, beginBusy } from './busy';
import { forgetPushToken } from './pushToken';
import { usePlanLock } from './planLock';
import { voiceTokenFor } from './voiceHeard';

/** The one API client: sends the stored token and signs the phone out when the server ends the session. */
export const api = createApiClient({
  // Read on every call: the test account can change server while the app is open.
  get baseUrl() { return API_BASE_URL; },
  headers: () => ({ 'X-App-Platform': Platform.OS, 'X-App-Version': APP_VERSION, 'X-App-Lang': currentLang(), ...(useAuth.getState().own ? { 'X-Sample-Office': '1' } : {}) }),
  getToken: () => useAuth.getState().token,
  voiceTokenFor,
  // The busy rule: a write locks the screen until it ends (the app's own background writes do not).
  onWrite: (_method, path) => (BACKGROUND_WRITE.test(path) ? undefined : beginBusy()),
  // The plan guard said 402: the pay / ask-your-manager sheet opens (no raw error text).
  onPlanLocked: (e) => usePlanLock.getState().show(e),
  // Nothing is saved in the sample office: said here once, also for screens that keep a failed save quiet.
  onSampleView: (path, message) => { if (!BACKGROUND_WRITE.test(path) && path !== '/me/checklist') toast(message); },
  onUnauthorized: () => {
    // The server no longer takes this session's calls, so the phone drops its alert token itself.
    void forgetPushToken();
    useAuth.getState().signOut();
  },
});

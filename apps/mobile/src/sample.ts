import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { Persister } from '@tanstack/react-query-persist-client';
import { ApiClientError } from '@wehdathub/shared';
import { track } from './analytics';
import { api } from './api';
import { currentLang, sampleKey, useAuth } from './auth';
import { beginBusy } from './busy';
import { toast, useToastStore } from './components/Toast';
import { errorText } from './errors';
import { t } from './i18n';
import { listsStore } from './lists';
import { usePlanLock } from './planLock';
import { meOptions } from './queries';
import { clearHeard } from './voiceHeard';

/**
 * The sample office: a full office with made-up people, units and leads to look around in, read from the server's own
 * sample tables (never the person's real data). While it is on, `useAuth().own` holds who they really are, every call
 * carries the sample header (api.ts), and nothing can be saved, called or sent.
 */
export const inSample = () => useAuth.getState().own !== null;
export const useInSample = () => useAuth((s) => s.own !== null);

/** For an action that would reach a real person or change the real account: says why it stops, and returns true in the sample office. */
export function sampleStop(): boolean {
  if (!inSample()) return false;
  toast(t(currentLang(), 'sampleStop'));
  return true;
}

/** Whether this person can be offered the sample office. Reads what /me already said; asks nothing. */
export function useSampleAvailable(): boolean {
  const on = useInSample();
  const available = useQuery(meOptions(false)).data?.sample?.available === true;
  return !on && available;
}

/** For calls made with fetch or an image address, outside the API client. */
export const authHeaders = (token: string): Record<string, string> => ({ Authorization: `Bearer ${token}`, ...(inSample() ? { 'X-Sample-Office': '1' } : {}) });

/** The lists kept on the phone are the real account's: the sample office neither writes over them nor reads them. */
export const realListsOnly: Persister = {
  persistClient: async (c) => { if (!inSample()) await listsStore.persistClient(c); },
  restoreClient: async () => (inSample() ? undefined : listsStore.restoreClient()),
  removeClient: async () => { if (!inSample()) await listsStore.removeClient(); },
};

/** Messages and sheets from one side of the door must not be acted on from the other. */
function forgetOnScreen() {
  useToastStore.setState({ text: null });
  usePlanLock.getState().clear();
  clearHeard();
}

let client: QueryClient | null = null;
let entering = false;

/** Opens the sample office for this person's role. Their own lists leave the memory first, so nothing real shows inside it. */
export async function enterSample(): Promise<boolean> {
  const { broker, agencyName, own } = useAuth.getState();
  if (!broker || own || entering) return Boolean(own);
  entering = true;
  const end = beginBusy();
  try {
    useAuth.setState({ own: { broker, agencyName } });
    const me = await api.me();
    if (!inSample()) return false; // signed out meanwhile
    if (!me.sample?.on) throw new Error('no sample');
    forgetOnScreen();
    useAuth.setState({ broker: me.broker, agencyName: me.agency.name });
    AsyncStorage.setItem(sampleKey(), JSON.stringify({ own: { broker, agencyName }, broker: me.broker, agencyName: me.agency.name })).catch(() => undefined);
    client?.clear();
    client?.setQueryData(['me'], me);
    track('sample_open', { role: me.broker.role });
    return true;
  } catch (e) {
    const lang = broker.lang;
    if (inSample()) {
      useAuth.setState({ own: null, broker, agencyName });
      // Anything read while the door was opening may be sample data: read again.
      void client?.resetQueries();
      const gone = (e instanceof ApiClientError && e.code === 'sample_unavailable') || (e instanceof Error && e.message === 'no sample');
      toast(gone ? t(lang, 'sampleUnavailable') : errorText(e, lang), true);
    }
    return false;
  } finally {
    entering = false;
    end();
  }
}

/** Back to the real account. */
export function leaveSample(): void {
  const { own } = useAuth.getState();
  if (!own) return;
  AsyncStorage.removeItem(sampleKey()).catch(() => undefined);
  // Emptied while still inside, so the sample is never written to the phone.
  client?.clear();
  forgetOnScreen();
  useAuth.setState({ own: null, broker: own.broker, agencyName: own.agencyName });
}

const REACHES_SOMEONE = /^(tel|sms|mailto|whatsapp|tg):|^https?:\/\/(wa\.me|api\.whatsapp\.com|t\.me)\b/i;

let guarded = false;

/** Call at start (safe to repeat). Every call and message leaves the app through Linking, so the sample office stops them all here. */
export function startSample(qc: QueryClient): void {
  client = qc;
  if (guarded) return;
  guarded = true;
  const open = Linking.openURL.bind(Linking);
  Linking.openURL = (url: string) => (REACHES_SOMEONE.test(url) && sampleStop() ? Promise.resolve() : open(url));
}

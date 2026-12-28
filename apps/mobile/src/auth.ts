import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import { create } from 'zustand';
import { track } from './analytics';
import { isStaging } from './config';
import { clearDraft } from './draft';
import { usePlanLock } from './planLock';
import type { ApiBroker, LoginResult } from '@wehdathub/shared';

// Staging keeps its own session, so switching server does not sign either one out.
const service = () => (isStaging() ? 'wehdathub.session.staging' : 'wehdathub.session');
export const sampleKey = () => (isStaging() ? 'wehdathub.sample.staging' : 'wehdathub.sample.v1');
export const SAVED_LANG_KEY = 'wehdathub.lang';
type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthState {
  status: Status;
  token: string | null;
  broker: ApiBroker | null;
  agencyName: string | null;
  /** While someone looks around the sample office: who they really are. `broker` is then the sample person whose work is on screen. Saved separately from Keychain so reopening the app stays in the sample office until dismissed. */
  own: { broker: ApiBroker; agencyName: string | null } | null;
  restore: () => Promise<void>;
  signIn: (r: LoginResult) => Promise<void>;
  signOut: () => Promise<void>;
  /** The language button: the broker's language changes here at once (the server is told by the caller). */
  setLang: (lang: ApiBroker['lang']) => Promise<void>;
  /** The profile photo changed (or was removed): keep it with the saved session. */
  setAvatar: (avatarUrl: string | null) => Promise<void>;
  /** The optional billing/recovery email changed: keep it with the saved session. */
  setEmail: (email: string | null) => Promise<void>;
  /** A role changed on the server: take it from /me. True when it did change. */
  syncRole: (fresh: ApiBroker) => Promise<boolean>;
}

/** The session token lives in the phone's secure storage (Keychain / Keystore), never in plain storage. */
export const useAuth = create<AuthState>((set, get) => ({
  status: 'loading',
  token: null,
  broker: null,
  agencyName: null,
  own: null,
  async restore() {
    try {
      const saved = await Keychain.getGenericPassword({ service: service() });
      if (saved) {
        const { token, broker, agencyName } = JSON.parse(saved.password);
        if (token && broker) {
          try {
            const rawSample = await AsyncStorage.getItem(sampleKey());
            if (rawSample) {
              const savedSample = JSON.parse(rawSample) as { own?: { broker?: ApiBroker; agencyName?: string | null }; broker?: ApiBroker; agencyName?: string | null };
              const ownBroker = savedSample?.own?.broker;
              if (ownBroker && ownBroker.id === broker.id && savedSample.broker) {
                return set({
                  status: 'signedIn',
                  token,
                  broker: savedSample.broker,
                  agencyName: savedSample.agencyName ?? null,
                  own: { broker: ownBroker, agencyName: savedSample.own?.agencyName ?? null },
                });
              }
              await AsyncStorage.removeItem(sampleKey()).catch(() => undefined);
            }
          } catch {
            /* unreadable sample marker falls back to real account */
          }
          return set({ status: 'signedIn', token, broker, agencyName: agencyName ?? null, own: null });
        }
      }
    } catch {
      /* unreadable storage reads as signed out */
    }
    set({ status: 'signedOut', token: null, broker: null, agencyName: null });
  },
  async signIn(r) {
    const agencyName = r.agency.name;
    await Keychain.setGenericPassword('session', JSON.stringify({ token: r.token, broker: r.broker, agencyName }), {
      service: service(),
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
    await AsyncStorage.removeItem(sampleKey()).catch(() => undefined);
    set({ status: 'signedIn', token: r.token, broker: r.broker, agencyName, own: null });
    AsyncStorage.setItem(SAVED_LANG_KEY, r.broker.lang).catch(() => undefined);
    track('sign_in');
  },
  async setLang(lang) {
    const { token, broker, agencyName, own } = get();
    if (own) return;
    AsyncStorage.setItem(SAVED_LANG_KEY, lang).catch(() => undefined);
    if (!token || !broker) return;
    const next = { ...broker, lang };
    set({ broker: next });
    await Keychain.setGenericPassword('session', JSON.stringify({ token, broker: next, agencyName }), { service: service(), accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY }).catch(() => undefined);
  },
  async setAvatar(avatarUrl) {
    const { token, broker, agencyName, own } = get();
    if (!token || !broker || own) return;
    const next = { ...broker, avatarUrl };
    set({ broker: next });
    await Keychain.setGenericPassword('session', JSON.stringify({ token, broker: next, agencyName }), { service: service(), accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY }).catch(() => undefined);
  },
  async setEmail(email) {
    const { token, broker, agencyName, own } = get();
    if (!token || !broker || own) return;
    const next = { ...broker, email };
    set({ broker: next });
    await Keychain.setGenericPassword('session', JSON.stringify({ token, broker: next, agencyName }), { service: service(), accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY }).catch(() => undefined);
  },
  async syncRole(fresh) {
    const { token, broker, agencyName, own } = get();
    if (!token || !broker || own || broker.id !== fresh.id || broker.role === fresh.role) return false;
    const next = { ...broker, role: fresh.role };
    set({ broker: next });
    await Keychain.setGenericPassword('session', JSON.stringify({ token, broker: next, agencyName }), { service: service(), accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY }).catch(() => undefined);
    return true;
  },
  async signOut() {
    const lang = (get().own ?? get()).broker?.lang;
    if (lang) await AsyncStorage.setItem(SAVED_LANG_KEY, lang).catch(() => undefined);
    await Keychain.resetGenericPassword({ service: service() }).catch(() => {});
    // Saved assistant threads belong to the signed-out broker.
    try { await AsyncStorage.removeMany((await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('wehdathub.thread.v1:'))); } catch { /* best effort */ }
    // The half-filled unit can hold the owner's phone; an expired session signs out here without the menu's clean-up.
    await clearDraft(true);
    await AsyncStorage.removeItem(sampleKey()).catch(() => undefined);
    usePlanLock.getState().clear();
    set({ status: 'signedOut', token: null, broker: null, agencyName: null, own: null });
  },
}));

export const currentLang = () => useAuth.getState().broker?.lang ?? 'ar';

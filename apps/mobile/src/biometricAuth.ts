import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import { create } from 'zustand';
import { ApiClientError } from '@wehdathub/shared';
import type { LoginResult } from '@wehdathub/shared';
import { api } from './api';
import { isStaging } from './config';
import { lockAvailable } from './lock';

const service = () => (isStaging() ? 'wehdathub.biometric.staging' : 'wehdathub.biometric');
const hintKey = () => (isStaging() ? 'wehdathub.biometric.hint.staging' : 'wehdathub.biometric.hint');
const promptedKey = () => (isStaging() ? 'wehdathub.biometric.prompted.staging' : 'wehdathub.biometric.prompted');
const LOCK_RULES = () => [Keychain.ACCESS_CONTROL.BIOMETRY_ANY_OR_DEVICE_PASSCODE, Keychain.ACCESS_CONTROL.DEVICE_PASSCODE];

/** The person cancelled the OS prompt or hit lockout: trying a second rule would only show a second prompt. */
const refused = (e: unknown) => /^E_(AUTH_|BIOMETRIC_(TIMEOUT|LOCKOUT))/.test(String((e as { code?: unknown } | null)?.code ?? ''));

export interface BiometricHint {
  enabled: boolean;
  brokerName?: string;
}

export type BiometricLoginOutcome =
  | { ok: true; session: LoginResult }
  | { ok: false; reason: 'cancelled' | 'invalid' | 'error'; error?: unknown };

export const useBiometricOffer = create<{ visible: boolean; open: () => void; close: () => void }>((set) => ({
  visible: false,
  open: () => set({ visible: true }),
  close: () => set({ visible: false }),
}));

/** Non-sensitive flag so LoginScreen can show the button without triggering a biometric prompt on mount. */
export async function getBiometricHint(): Promise<BiometricHint | null> {
  try {
    const raw = await AsyncStorage.getItem(hintKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BiometricHint>;
    return parsed?.enabled ? { enabled: true, brokerName: parsed.brokerName } : null;
  } catch {
    return null;
  }
}

export async function wasBiometricPrompted(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(promptedKey())) === '1';
  } catch {
    return true;
  }
}

export async function markBiometricPrompted(): Promise<void> {
  await AsyncStorage.setItem(promptedKey(), '1').catch(() => undefined);
}

/** Clears local Keychain entry and hint without calling the server. */
export async function clearLocalBiometric(): Promise<void> {
  await Keychain.resetGenericPassword({ service: service() }).catch(() => {});
  await AsyncStorage.removeItem(hintKey()).catch(() => undefined);
}

/**
 * Registers a biometric re-sign-in key on the server and saves it in Keychain/Keystore
 * protected by fingerprint, face, or device passcode. Rolls back server key if storage fails.
 */
export async function enableBiometricSignIn(promptTitle: string, deviceLabel?: string): Promise<boolean> {
  if (!(await lockAvailable())) return false;
  let biometricToken: string;
  let brokerName: string;
  try {
    const res = await api.biometricRegister(deviceLabel);
    biometricToken = res.biometricToken;
    brokerName = res.brokerName;
  } catch {
    return false;
  }

  for (const accessControl of LOCK_RULES()) {
    try {
      await Keychain.resetGenericPassword({ service: service() }).catch(() => {});
      await Keychain.setGenericPassword('biometric', biometricToken, {
        service: service(),
        accessControl,
        accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
        authenticationPrompt: { title: promptTitle },
      });
      await AsyncStorage.setItem(hintKey(), JSON.stringify({ enabled: true, brokerName }));
      await markBiometricPrompted();
      return true;
    } catch (e) {
      if (refused(e)) break;
    }
  }

  // Storage failed or user cancelled: revoke the unused token on the server.
  await api.biometricRevoke(biometricToken).catch(() => undefined);
  return false;
}

/** Disables biometric sign-in locally and revokes on the server (best effort, no extra prompt). */
export async function disableBiometricSignIn(): Promise<void> {
  await clearLocalBiometric();
  await api.biometricRevoke().catch(() => undefined);
}

/** Prompts for fingerprint/face/passcode, reads the stored token, and exchanges it for a fresh session. */
export async function signInWithBiometric(promptTitle: string): Promise<BiometricLoginOutcome> {
  let token: string | null = null;
  try {
    const creds = await Keychain.getGenericPassword({
      service: service(),
      authenticationPrompt: { title: promptTitle },
    });
    if (!creds || !creds.password) return { ok: false, reason: 'cancelled' };
    token = creds.password;
  } catch {
    return { ok: false, reason: 'cancelled' };
  }

  try {
    const session = await api.biometricLogin(token);
    return { ok: true, session };
  } catch (e) {
    if (e instanceof ApiClientError && e.status === 401) {
      await clearLocalBiometric();
      return { ok: false, reason: 'invalid' };
    }
    return { ok: false, reason: 'error', error: e };
  }
}

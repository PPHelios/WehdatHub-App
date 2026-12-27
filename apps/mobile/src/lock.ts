import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import { create } from 'zustand';

const FLAG = 'wehdathub.lock.enabled';
const SERVICE = 'wehdathub.lock';
const CONFIRM_SERVICE = 'wehdathub.confirm';
// Some phones refuse the biometric-or-passcode rule; fall back to the screen lock alone before giving up.
const LOCK_RULES = () => [Keychain.ACCESS_CONTROL.BIOMETRY_ANY_OR_DEVICE_PASSCODE, Keychain.ACCESS_CONTROL.DEVICE_PASSCODE];
/** The app locks after this long in the background. */
export const LOCK_AFTER_MS = 30_000;

interface LockState {
  enabled: boolean;
  locked: boolean;
  keyMissing: boolean;
  load: () => Promise<void>;
  enable: () => Promise<boolean>;
  disable: () => Promise<void>;
  lock: () => void;
  unlock: (prompt: string) => Promise<boolean>;
}

/**
 * App lock: a small secret in the Keychain/Keystore that can only be read after the phone's fingerprint, face or screen
 * lock. Reading it is the unlock. The session token itself stays where it is; the lock only hides the screens.
 */
export const useLock = create<LockState>((set) => ({
  enabled: false,
  locked: false,
  keyMissing: false,
  async load() {
    try {
      const on = (await AsyncStorage.getItem(FLAG)) === '1';
      set({ enabled: on, locked: on, keyMissing: false });
      // Removing the phone's passcode wipes the secret: say so, instead of an unlock that can never work.
      if (on) {
        try {
          if ((await Keychain.hasGenericPassword({ service: SERVICE })) === false) set({ keyMissing: true });
        } catch {
          /* unknown: keep the normal unlock */
        }
      }
    } catch {
      set({ enabled: false, locked: false });
    }
  },
  async enable() {
    for (const accessControl of LOCK_RULES()) {
      try {
        await Keychain.setGenericPassword('lock', '1', { service: SERVICE, accessControl, accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY });
        await AsyncStorage.setItem(FLAG, '1');
        set({ enabled: true, locked: false });
        return true;
      } catch {
        /* try the next rule */
      }
    }
    return false;
  },
  async disable() {
    await Keychain.resetGenericPassword({ service: SERVICE }).catch(() => {});
    await AsyncStorage.removeItem(FLAG).catch(() => {});
    set({ enabled: false, locked: false, keyMissing: false });
  },
  lock: () => set((s) => (s.enabled ? { locked: true } : s)),
  async unlock(prompt) {
    try {
      const got = await Keychain.getGenericPassword({ service: SERVICE, authenticationPrompt: { title: prompt } });
      if (got) {
        set({ locked: false });
        return true;
      }
    } catch {
      /* cancelled or failed: stay locked */
    }
    return false;
  },
}));

/** Whether this phone has a fingerprint, face or screen lock to protect the app with (unknown counts as yes, so the switch is not hidden by mistake). */
export async function lockAvailable(): Promise<boolean> {
  try {
    if (await Keychain.isPasscodeAuthAvailable()) return true;
    return (await Keychain.getSupportedBiometryType()) !== null;
  } catch {
    return true;
  }
}

/** The person cancelled the prompt or failed it: asking again under another rule would only be a second prompt. */
const refused = (e: unknown) => /^E_(AUTH_|BIOMETRIC_(TIMEOUT|LOCKOUT))/.test(String((e as { code?: unknown } | null)?.code ?? ''));

/**
 * "Confirm it's me" before a risky action, whether or not the app lock is on: fingerprint, face or the phone's passcode.
 * True when confirmed, or when this phone has no lock at all. Anything else (cancelled, failed, storage error) is false:
 * the caller must not go on. A fresh secret each time, so one that went stale (a new fingerprint) never blocks the owner.
 */
export async function confirmIdentity(title: string): Promise<boolean> {
  if (!(await lockAvailable())) return true;
  const authenticationPrompt = { title };
  for (const accessControl of LOCK_RULES()) {
    try {
      await Keychain.resetGenericPassword({ service: CONFIRM_SERVICE });
      // Android already asks here, and the read just after passes on the same confirmation; iPhone asks on the read.
      await Keychain.setGenericPassword('confirm', '1', { service: CONFIRM_SERVICE, accessControl, accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY, authenticationPrompt });
    } catch (e) {
      if (refused(e)) return false;
      continue;
    }
    try {
      return Boolean(await Keychain.getGenericPassword({ service: CONFIRM_SERVICE, authenticationPrompt }));
    } catch {
      return false;
    } finally {
      await Keychain.resetGenericPassword({ service: CONFIRM_SERVICE }).catch(() => {});
    }
  }
  return false;
}

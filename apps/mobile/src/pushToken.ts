import { getApps } from '@react-native-firebase/app';
import { deleteToken, getMessaging } from '@react-native-firebase/messaging';

/** This phone's alert (push) token, kept apart from push.ts so the API client can drop it when the server ends the session. */
let current: string | null = null;
let forgetting: Promise<void> = Promise.resolve();

export const pushToken = () => current;
export const setPushToken = (t: string) => { current = t; };

/** Deletes the token from this phone, so alerts meant for the signed-out person stop even when the server was not told. */
export function forgetPushToken(): Promise<void> {
  current = null;
  forgetting = (async () => {
    try {
      if (getApps().length) await deleteToken(getMessaging());
    } catch {
      // Offline or no alerts on this phone: signing out still goes on.
    }
  })();
  return forgetting;
}

/** Wait for a running delete, so a quick sign-in gets a new token and not the one being deleted. */
export const pushTokenForgotten = () => forgetting;

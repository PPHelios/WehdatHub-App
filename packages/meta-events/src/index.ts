import { NativeModules } from 'react-native';

type MetaEventsModule = { signedUp: () => void };
const native: MetaEventsModule | undefined = (NativeModules as { MetaEvents?: MetaEventsModule }).MetaEvents;

/** Tells Meta a sign-up was completed. Sends no details about the person. Does nothing in a build without the Meta client token. */
export function metaSignedUp(): void {
  native?.signedUp();
}

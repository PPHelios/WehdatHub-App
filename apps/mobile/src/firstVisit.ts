import AsyncStorage from '@react-native-async-storage/async-storage';

/** One non-personal, versioned flag: has this install already seen the first-visit choices (trial or sign in)? */
export const INTRO_KEY = 'wh.intro.v1';

// Decided once per process, so a navigation remount (language, sign-out) never replays the introduction.
let decided: boolean | null = null;

/**
 * Whether this launch shows the first-visit choices. A storage error answers no (sign-in comes first); a later answer than
 * the caller can wait for is the caller's to ignore: nobody waits for storage to start signing in.
 */
export async function introPending(): Promise<boolean> {
  if (decided !== null) return decided;
  let pending = false;
  try {
    pending = (await AsyncStorage.getItem(INTRO_KEY)) !== '1';
  } catch {
    pending = false;
  }
  if (decided === null) decided = pending;
  return decided;
}

/** The choices appeared, or a signed-in session came back: never show the introduction again on this install. */
export function markIntroSeen(): void {
  decided = false;
  AsyncStorage.setItem(INTRO_KEY, '1').catch(() => undefined);
}

/** Tests only: forget this process's decision. */
export function resetIntroForTests(): void {
  decided = null;
}

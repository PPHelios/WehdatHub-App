import React, { useId, type ReactNode } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { SharedTransitionBoundary } from 'react-native-reanimated';

/** A photo flies from the pressed card to the page it opens (Reanimated shared element transition). */
// The pressed card's photo and tag: the page shows the photo while it loads. The tag is the card's own,
// because one thing can have several cards (tabs, chat answers) and only the pressed one may fly.
const opening = new Map<string, { uri: string; tag: string; at: number }>();
// The page takes it as it opens; an older one is from a press that opened no page (a list beside its item).
const FRESH_MS = 2000;
export const takePhoto = (key: string) => {
  const photo = opening.get(key);
  opening.delete(key);
  return photo && Date.now() - photo.at < FRESH_MS ? photo : undefined;
};

/** For a card: put `tag` on its photo and call `remember` when it is pressed. `key` names what opens, like `unit:A1`. */
export function usePhotoGlide(key: string, uri: string | null | undefined) {
  const tag = `photo-${useId()}`;
  return { tag, remember: () => { if (uri) opening.set(key, { uri, tag, at: Date.now() }); } };
}

/** Wraps every page: photos only fly between the page being left and the page in front. */
export function PhotoTransitionPage({ children }: { children: ReactNode }) {
  return <SharedTransitionBoundary isActive={useIsFocused()}>{children}</SharedTransitionBoundary>;
}

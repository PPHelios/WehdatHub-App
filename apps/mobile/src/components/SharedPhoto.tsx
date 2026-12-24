import React, { type ReactNode } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { SharedTransitionBoundary } from 'react-native-reanimated';

/** A unit's photo flies from its card to the unit page (Reanimated shared element transition). */
// The pressed card's photo and tag: the unit page shows the photo while the unit loads. The tag is the card's own,
// because one unit can have several cards (tabs, chat answers) and only the pressed one may fly.
const opening = new Map<string, { uri: string; tag: string }>();
export const rememberUnitPhoto = (code: string, uri: string, tag: string) => { opening.set(code, { uri, tag }); };
export const takeUnitPhoto = (code: string) => {
  const photo = opening.get(code);
  opening.delete(code);
  return photo;
};

/** Wraps every page: photos only fly between the page being left and the page in front. */
export function PhotoTransitionPage({ children }: { children: ReactNode }) {
  return <SharedTransitionBoundary isActive={useIsFocused()}>{children}</SharedTransitionBoundary>;
}

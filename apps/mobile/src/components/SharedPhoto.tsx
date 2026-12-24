import React, { type ReactNode } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { SharedTransitionBoundary } from 'react-native-reanimated';

/** A unit's photo flies from its card to the unit page (Reanimated shared element transition). */
export const unitPhotoTag = (code: string) => `unit-photo-${code}`;

// The card's photo, so the unit page can show it while the unit itself is still loading.
const opening = new Map<string, string>();
export const rememberUnitPhoto = (code: string, uri: string) => { opening.set(code, uri); };
export const openingUnitPhoto = (code: string) => opening.get(code);

/** Wraps every page: photos only fly between the page being left and the page in front. */
export function PhotoTransitionPage({ children }: { children: ReactNode }) {
  return <SharedTransitionBoundary isActive={useIsFocused()}>{children}</SharedTransitionBoundary>;
}

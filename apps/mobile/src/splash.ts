import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

/** A drawn View, to measure. */
export type ViewRef = ComponentRef<typeof View>;

/** A logo on the first screen that the opening animation can land on: its mark and its name, measured where they really are. */
export interface LandingSpot { mark: RefObject<ViewRef | null>; word: RefObject<ViewRef | null>; }
const spots = new Set<LandingSpot>();

/** Adds a landing logo while it is on the screen; returns the way to take it off again. */
export function addSpot(spot: LandingSpot): () => void {
  spots.add(spot);
  return () => { spots.delete(spot); };
}

export interface Box { x: number; y: number; width: number; height: number }
/** Where a view is in the window, or null. A view that does not answer counts as not there, so nothing can wait on it for good. */
export const boxOf = (ref: RefObject<ViewRef | null>) => new Promise<Box | null>((done) => {
  if (!ref.current) return done(null);
  setTimeout(() => done(null), 100);
  ref.current.measureInWindow((x, y, width, height) => done(width > 0 && height > 0 ? { x, y, width, height } : null));
});

/** Where the logo has to go: the first landing logo that is really inside the window, or null. */
export async function findSpot(window: { width: number; height: number }): Promise<{ mark: Box; word: Box } | null> {
  const inside = (b: Box) => b.x >= 0 && b.y >= 0 && b.x + b.width <= window.width && b.y + b.height <= window.height;
  for (const s of spots) {
    const [mark, word] = await Promise.all([boxOf(s.mark), boxOf(s.word)]);
    if (mark && word && inside(mark) && inside(word)) return { mark, word };
  }
  return null;
}

/** The move that puts `from` exactly on `to`: centre to centre, and the size by height (the mark) or width (the name). */
export function moveTo(from: Box, to: Box, by: 'width' | 'height') {
  return { x: to.x + to.width / 2 - (from.x + from.width / 2), y: to.y + to.height / 2 - (from.y + from.height / 2), scale: to[by] / from[by] };
}

/** Runs `go` once three frames in a row come on time (the app has finished its heavy start), or after `cap`. Returns the way to call it off. */
export function whenSmooth(go: () => void, cap = 1200): () => void {
  const born = Date.now();
  let last = born;
  let good = 0;
  let id = 0;
  const tick = () => {
    const now = Date.now();
    good = now - last < 40 ? good + 1 : 0;
    last = now;
    if (good >= 3 || now - born > cap) go();
    else id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

/** False while the opening animation plays: the landing logo stays hidden until the moving one arrives. App.tsx starts it. */
export const useSplash = create<{ playing: boolean }>(() => ({ playing: false }));

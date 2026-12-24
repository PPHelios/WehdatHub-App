import { create } from 'zustand';
import { useAuth } from './auth';
import { enterSample } from './sample';

/** Where the sample office tour is: the step on screen, or null when no tour is running. Never saved. */
interface TourState {
  index: number | null;
  /** Opens the sample office and shows the first step. False when the office could not be opened. */
  start: () => Promise<boolean>;
  next: () => void;
  back: () => void;
  stop: () => void;
}

export const useTour = create<TourState>((set) => ({
  index: null,
  async start() {
    const opened = await enterSample();
    if (opened) set({ index: 0 });
    return opened;
  },
  next: () => set((s) => (s.index === null ? s : { index: s.index + 1 })),
  back: () => set((s) => (s.index === null ? s : { index: Math.max(0, s.index - 1) })),
  stop: () => set({ index: null }),
}));

// Leaving the sample office, or signing out inside it, ends the tour.
useAuth.subscribe?.((s, prev) => { if (prev.own && !s.own) useTour.getState().stop(); });

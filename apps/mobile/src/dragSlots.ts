/** Slot maths for the photo drag. Worklets: they run on the UI thread while the finger moves. */
export function slotFor(index: number, dy: number, row: number, count: number): number {
  'worklet';
  return Math.max(0, Math.min(count - 1, index + Math.round(dy / row)));
}

/** How far a row that is not held slides (in px) while the held row hovers over `to`. */
export function shiftFor(index: number, from: number, to: number, row: number): number {
  'worklet';
  if (index === from) return 0;
  if (from < to && index > from && index <= to) return -row;
  if (from > to && index < from && index >= to) return row;
  return 0;
}

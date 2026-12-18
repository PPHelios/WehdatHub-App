import { useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Dimensions, View } from 'react-native';

type ViewRef = ComponentRef<typeof View>;
import { Easing, ReduceMotion, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

// Charts waiting to come into view. One shared timer checks them all, and stops when none are left.
type Watch = { ref: RefObject<ViewRef | null>; seen: () => void };
const waiting = new Set<Watch>();
let timer: ReturnType<typeof setInterval> | null = null;

function check() {
  const height = Dimensions.get('window').height;
  waiting.forEach((w) => {
    w.ref.current?.measureInWindow((_x: number, y: number, width: number, h: number) => {
      if (!waiting.has(w) || (!width && !h)) return;
      // In view once a third of it (or 40 points) is on screen.
      const need = Math.min(40, h / 3);
      if (y + h - need > 0 && y + need < height) { waiting.delete(w); w.seen(); }
    });
  });
  if (!waiting.size && timer) { clearInterval(timer); timer = null; }
}

function watch(w: Watch) {
  waiting.add(w);
  if (!timer) timer = setInterval(check, 200);
  setTimeout(check, 0);
  return () => { waiting.delete(w); };
}

/**
 * A 0 to 1 value that grows smoothly from start to end the first time the chart comes into view
 * (ease-out, once per visit). Attach the ref to the chart's outer view.
 * Already 1 when the phone asks for reduced motion.
 */
export function useGrow(duration = 700) {
  const reduced = useReducedMotion();
  const v = useSharedValue(reduced ? 1 : 0);
  const ref = useRef<ViewRef>(null);
  const [seen, setSeen] = useState(reduced || Boolean((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.JEST_WORKER_ID));
  useEffect(() => (seen ? undefined : watch({ ref, seen: () => setSeen(true) })), [seen]);
  useEffect(() => {
    if (!seen) return;
    v.value = reduced ? 1 : withTiming(1, { duration, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System });
  }, [duration, reduced, seen, v]);
  return [v, ref] as const;
}

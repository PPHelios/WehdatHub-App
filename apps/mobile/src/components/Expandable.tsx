import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { DURATION } from '../motion';

/**
 * Content that opens under a row: height and content ease in together, and close a little faster. No animation when the phone
 * asks for reduced motion. Closed content is not on the screen at all.
 */
export function Expandable({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(open);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (open) { setMounted(true); return undefined; }
    const timer = setTimeout(() => setMounted(false), DURATION.fast);
    return () => clearTimeout(timer);
  }, [open]);
  const animated = useAnimatedStyle(() => {
    const motion = { duration: open ? DURATION.base : DURATION.fast, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };
    return { height: withTiming(open ? height : 0, motion), opacity: withTiming(open && height ? 1 : 0, motion) };
  });
  if (!open && !mounted) return null;
  return (
    <Animated.View style={[styles.box, animated]}>
      <View style={styles.content} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'hidden' },
  // Out of the flow, so its own height is known while the box is still closed.
  content: { position: 'absolute', start: 0, end: 0, top: 0 },
});

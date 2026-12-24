import React from 'react';
import { Pressable } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { tick } from '../haptics';
import { SPRING } from '../motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props extends Omit<PressableProps, 'style'> {
  /** Light tick on press (default true). */
  haptic?: boolean;
  /** Also sinks 1pt while held, like the website's buttons (Button sets it for every kind but quiet). */
  sink?: boolean;
  /** For rows, chips and icons: the same feel, smaller (0.98) and without the tick. */
  soft?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** The one press feel of the app. Shrinks to 0.97 while held (and sinks 1pt with `sink`) and ticks on press. Disabled: no scale, no haptic. */
export function PressableScale({ soft = false, haptic = !soft, sink = false, style, onPress, onPressIn, onPressOut, disabled, accessibilityRole = 'button', ...rest }: Props) {
  const scale = useSharedValue(1);
  const reduced = useReducedMotion();
  // The sink follows the shrink: 0 at rest, 1pt when fully pressed (scale 0.97).
  const anim = useAnimatedStyle(() => ({ transform: sink ? [{ translateY: (1 - scale.value) / 0.03 }, { scale: scale.value }] : [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      accessibilityRole={accessibilityRole}
      disabled={disabled}
      {...rest}
      style={[style, anim]}
      onPressIn={(e) => {
        if (!disabled && !reduced) scale.value = withSpring(soft ? 0.98 : 0.97, SPRING);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, SPRING);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (haptic && !disabled) tick();
        onPress?.(e);
      }}
    />
  );
}

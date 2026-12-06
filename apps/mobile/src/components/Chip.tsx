import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PressableProps, StyleProp, TextStyle, ViewStyle } from 'react-native';
import { greenGradient, softGreenGradient, spacing, useTheme } from '../theme';
import { AppText } from './AppText';

type Props = Pick<PressableProps, 'accessibilityLabel' | 'disabled' | 'onLayout' | 'onPress' | 'testID'> & {
  label: string;
  selected?: boolean;
  softSelection?: boolean;
  appearance?: 'choice' | 'filter';
  highlightBehind?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export function Chip({ label, selected, softSelection, appearance = 'choice', highlightBehind, style, textStyle, onPress, disabled, ...props }: Props) {
  const { colors, scheme } = useTheme();
  const filter = appearance === 'filter';
  const strong = selected && !softSelection && !filter;
  const unselected = selected === false;
  const fill = filter ? { backgroundColor: selected ? colors.primarySoft : colors.card } : strong ? greenGradient
    : unselected ? { backgroundColor: colors.cardSubtle }
    : selected ? { backgroundColor: colors.primarySoft }
    : softGreenGradient[scheme];
  const borderColor = strong || filter && selected ? colors.primary : unselected ? colors.border : colors.primaryLine;
  const ink = strong ? colors.onPrimary : unselected ? colors.muted : colors.primaryInk;
  const surface = [styles.chip, filter && styles.filter, !onPress && styles.badge, { borderColor }, !highlightBehind && fill, disabled && styles.disabled, style];
  const text = <AppText style={[styles.label, { color: ink }, textStyle]}>{label}</AppText>;
  return onPress ? (
    <Pressable {...props} accessibilityLabel={props.accessibilityLabel ?? label} accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [surface, pressed && styles.pressed]}>
      {filter && selected ? <AppText importantForAccessibility="no" style={{ color: colors.primaryInk }}>✓</AppText> : null}
      {text}
    </Pressable>
  ) : <View {...props} style={surface}>{text}</View>;
}

const styles = StyleSheet.create({
  chip: { borderWidth: 1, borderRadius: 999, justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  filter: { minHeight: 44, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  badge: { borderWidth: 0 },
  pressed: { opacity: 0.72 },
  label: { fontWeight: '600' },
  disabled: { opacity: 0.4 },
});

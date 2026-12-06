import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { radius, spacing, useTheme } from '../theme';
import { PressableScale } from './PressableScale';
import type { BadgeTone } from './SectionCard';

interface Props {
  variant?: 'plain' | 'elevated' | 'accent';
  /** Border tint for the accent variant. */
  accentColor?: string;
  tone?: BadgeTone;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  testID?: string;
}

export function Card({ variant = 'plain', accentColor, tone, onPress, style, children, testID }: Props) {
  const { colors, elev } = useTheme();
  const toneBorder = tone && { ok: colors.okInk, warn: colors.warnInk, critical: colors.badInk, neutral: colors.lineStrong }[tone];
  const s = [
    styles.card,
    onPress && elev('sm'),
    {
      backgroundColor: colors.card,
      borderColor: toneBorder || (variant === 'accent' && accentColor) || (onPress ? colors.primaryLine : colors.border),
      ...(toneBorder ? { borderStartWidth: 3, borderStartColor: toneBorder } : {}),
    },
    style,
  ];
  return onPress ? (
    <PressableScale testID={testID} onPress={onPress} style={s}>{children}</PressableScale>
  ) : (
    <View testID={testID} style={s}>{children}</View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.lg, gap: spacing.sm },
});

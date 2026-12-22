import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { radius, spacing, useTheme } from '../theme';
import { Icon } from './Icon';
import { AppText as Text } from './AppText';

export type BannerTone = 'info' | 'warn' | 'danger' | 'success';

interface Props {
  message: string;
  tone?: BannerTone;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** Inline notice banner aligned with theme soft tones (light & dark). */
export function StatusBanner({ message, tone = 'info', testID, style }: Props) {
  const { colors } = useTheme();
  const palette = tone === 'danger'
    ? { bg: colors.badSoft, ink: colors.badInk }
    : tone === 'warn'
      ? { bg: colors.warnSoft, ink: colors.warnInk }
      : tone === 'success'
        ? { bg: colors.okSoft, ink: colors.okInk }
        : { bg: colors.primarySoft, ink: colors.primaryInk };
  return (
    <View style={[styles.banner, { backgroundColor: palette.bg }, style]}>
      <Icon name={tone === 'success' ? 'check' : tone === 'info' ? 'bell' : tone === 'danger' ? 'cross' : 'alert'} size={18} color={palette.ink} />
      <Text
        accessibilityLiveRegion="polite"
        testID={testID}
        variant="bodySm"
        accessibilityRole={tone === 'danger' ? 'alert' : undefined}
        style={[styles.message, { color: palette.ink }]}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  message: { flex: 1 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
});

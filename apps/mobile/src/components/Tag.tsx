import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { Icon, type IconName } from './Icon';
import { spacing, useTheme } from '../theme';

type Tone = 'neutral' | 'brand' | 'warn';

/**
 * A static label: no outline, square corners, tinted fill, never pressable.
 * Filters are <FilterChip> (round, outlined); buttons are <Button>. Tags never look like either.
 */
export function Tag({ label, tone = 'neutral', icon, testID }: { label: string; tone?: Tone; icon?: IconName; testID?: string }) {
  const { colors } = useTheme();
  const palette = {
    neutral: { bg: colors.cardSubtle, ink: colors.muted },
    brand: { bg: colors.primarySoft, ink: colors.primaryInk },
    warn: { bg: colors.warnSoft, ink: colors.warnInk },
  }[tone];
  return (
    <View testID={testID} style={[styles.tag, { backgroundColor: palette.bg }]}>
      {icon ? <Icon name={icon} size={12} color={palette.ink} /> : null}
      <Text variant="caption" weight="bold" style={{ color: palette.ink }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.xs, minHeight: 26, borderRadius: 6, paddingHorizontal: spacing.sm },
});

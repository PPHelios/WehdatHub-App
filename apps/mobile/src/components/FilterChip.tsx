import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { AppText as Text } from './AppText';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { greenGradient, spacing, typeScale, useTheme } from '../theme';

interface Props {
  label: string;
  /** Count shown after the label, e.g. "(12)". */
  count?: string;
  selected: boolean;
  onPress: () => void;
  /** Selected and removable: shows × instead of ✓; tapping clears the filter. */
  removable?: boolean;
  icon?: IconName;
  /** A shared highlight draws the selected fill behind the chip (see useSelectionHighlight). */
  highlightBehind?: boolean;
  onLayout?: (e: LayoutChangeEvent) => void;
  accessibilityLabel?: string;
  disabled?: boolean;
  testID?: string;
}

/**
 * The one filter control: a bordered pill, 44pt tall. Unselected = white with an outline; selected = solid green with ✓ (or × when it clears).
 * Use for choices that narrow a list. Actions are <Button>, static labels are <Tag>.
 */
export function FilterChip({ label, count, selected, onPress, removable = false, icon, highlightBehind = false, onLayout, accessibilityLabel, disabled = false, testID }: Props) {
  const { colors } = useTheme();
  const ink = selected ? colors.onPrimary : colors.text;
  // highlightBehind: the sliding green highlight sits under this chip, so the chip must stay transparent or it hides the green.
  const fill = selected ? (highlightBehind ? { backgroundColor: 'transparent' } : greenGradient) : { backgroundColor: colors.card };
  const trailing: IconName | null = selected ? (removable ? 'cross' : 'check') : null;
  return (
    <PressableScale
      testID={testID}
      onLayout={onLayout}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? (count !== undefined ? `${label} ${count}` : label)}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, { borderColor: selected ? colors.primary : colors.fieldBorder }, fill, disabled && styles.disabled]}
    >
      {icon ? <Icon name={icon} size={14} color={selected ? colors.onPrimary : colors.primaryInk} /> : null}
      <Text variant="caption" weight="bold" style={{ color: ink }}>{label}</Text>
      {/* Fixed width: a count that changes digits (a search narrows it) must not move the chips beside it. */}
      {count !== undefined ? <Text variant="caption" weight="bold" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={[styles.count, { color: selected ? colors.onPrimary : colors.muted }]}>{count}</Text> : null}
      {trailing ? <View importantForAccessibility="no"><Icon name={trailing} size={14} color={colors.onPrimary} /></View> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.md },
  disabled: { opacity: 0.4 },
  count: { width: 32, textAlign: 'center', fontVariant: ['tabular-nums'], fontSize: typeScale.caption.fontSize },
});

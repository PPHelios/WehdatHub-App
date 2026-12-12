import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ltr } from '@wehdathub/shared';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Avatar } from './Avatar';

export type MoneyTone = 'ok' | 'warn' | 'muted' | 'plain';

/** The one figure a money card is about: a small label over a large amount. */
export function AmountHero({ label, value, muted = false, children }: { label: string; value: string; muted?: boolean; children?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.hero, { backgroundColor: colors.cardSubtle }]}>
      <Text variant="bodySm" style={{ color: colors.muted }}>{label}</Text>
      <Text variant="title" style={{ color: muted ? colors.muted : colors.text }}>{ltr(value)}</Text>
      {children}
    </View>
  );
}

/** Label on one side, amount on the other; the tone says whether the money is in, still due or unknown. */
export function MoneyRow({ label, value, tone = 'plain' }: { label: string; value: string; tone?: MoneyTone }) {
  const { colors } = useTheme();
  const ink = { ok: colors.okInk, warn: colors.warnInk, muted: colors.muted, plain: colors.text }[tone];
  return (
    <View style={styles.row}>
      <Text variant="bodySm" style={[styles.label, { color: colors.muted }]}>{label}</Text>
      <Text variant="bodySm" weight="bold" style={{ color: ink }}>{ltr(value)}</Text>
    </View>
  );
}

/** A named person with their photo, under a small label. */
export function PersonRow({ label, name, avatarUrl }: { label: string; name: string; avatarUrl?: string | null }) {
  const { colors } = useTheme();
  return (
    <View style={styles.person}>
      <Avatar name={name} uri={avatarUrl} size={28} />
      <View style={styles.label}>
        <Text variant="caption" style={{ color: colors.muted }}>{label}</Text>
        <Text variant="bodySm" weight="bold">{name}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { padding: spacing.md, borderRadius: radius.md, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  label: { flexShrink: 1 },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});

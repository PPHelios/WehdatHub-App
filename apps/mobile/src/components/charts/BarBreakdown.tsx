import React from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { AssistantCard } from '@wehdathub/shared';
import { radius, spacing, typeScale, useTheme } from '../../theme';
import { AppText as Text } from '../AppText';
import { Avatar } from '../Avatar';
import { StageBars } from '../LeadStageBreakdown';
import { ChartFrame } from './ChartFrame';
import { useGrow } from './motion';

type Card = Extract<AssistantCard, { kind: 'bar_breakdown' }>;

export function GrowBar({ pct, color }: { pct: number; color: string }) {
  const grow = useGrow();
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
  return <Animated.View style={[styles.fill, { width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: color, transformOrigin: I18nManager.isRTL ? 'right center' : 'left center' }, style]} />;
}

/** Label, a track with a bar growing from 0, and the value at the end; an optional 28px avatar per row. */
export function BarBreakdown({ card, num, onNavigate }: { card: Card; num: (n: number) => string; onNavigate?: (s: string, p?: Record<string, unknown>) => void }) {
  const { colors } = useTheme();
  const rows = card.rows ?? [];
  const max = Math.max(1, ...rows.map((r) => Number(r.count || 0)));
  if (card.layout) {
    return (
      <ChartFrame testID="card-bar-breakdown">
        <StageBars parts={card.layout === 'stages'} rows={rows.map((r) => ({ ...r, onPress: () => r.link && onNavigate?.(r.link.screen, r.link.params) }))} />
      </ChartFrame>
    );
  }
  return (
    <ChartFrame testID="card-bar-breakdown" title={card.title} summary={card.summary} link={card.link} onNavigate={onNavigate}>
      {rows.map((r) => (
        <Pressable key={r.key} testID={`bar-${r.key}`} style={styles.row} disabled={!r.link || !onNavigate}
          accessibilityRole={r.link ? 'button' : undefined} onPress={() => r.link && onNavigate?.(r.link.screen, r.link.params)}>
          {r.avatarUrl ? <Avatar name={r.label} uri={r.avatarUrl} size={28} /> : null}
          <Text numberOfLines={1} style={[styles.label, { color: colors.text }]}>{r.label}</Text>
          <View style={[styles.track, { backgroundColor: colors.fieldBorder }]}><GrowBar pct={(Number(r.count || 0) / (r.goal || max)) * 100} color={r.goal ? colors.accent : colors.chartBar} /></View>
          <Text style={[styles.value, { color: colors.text }]}>{r.valueLabel ?? num(r.count)}</Text>
        </Pressable>
      ))}
    </ChartFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  label: { width: 112, fontSize: typeScale.bodySm.fontSize },
  track: { flex: 1, height: 8, borderRadius: radius.sm / 2, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.sm / 2 },
  value: { fontWeight: '700', fontSize: typeScale.bodySm.fontSize, fontVariant: ['tabular-nums'], minWidth: 28, textAlign: 'right' },
});

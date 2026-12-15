import React from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { AssistantCard } from '@wehdathub/shared';
import { spacing, typeScale, useTheme } from '../../theme';
import { AppText as Text } from '../AppText';
import { Avatar } from '../Avatar';
import { StageBars } from '../LeadStageBreakdown';
import { ChartFrame } from './ChartFrame';
import { useGrow } from './motion';

type Card = Extract<AssistantCard, { kind: 'bar_breakdown' }>;

export function GrowBar({ pct, color, isGoal, highlight }: { pct: number; color: string; isGoal?: boolean; highlight?: boolean }) {
  const { chart } = useTheme();
  const grow = useGrow();
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
  const fillTone = isGoal ? { backgroundColor: color } : highlight ? chart.barHorizontalHighlight : chart.barHorizontal;
  return <Animated.View style={[styles.fill, { width: `${Math.max(0, Math.min(100, pct))}%`, transformOrigin: I18nManager.isRTL ? 'right center' : 'left center' }, fillTone, style]} />;
}

/** Label, a track with a bar growing from 0, and the value at the end; an optional 28px avatar per row. */
export function BarBreakdown({ card, num, onNavigate }: { card: Card; num: (n: number) => string; onNavigate?: (s: string, p?: Record<string, unknown>) => void }) {
  const { colors, chart } = useTheme();
  const trackBg = chart.track;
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
      {rows.map((r) => {
        const highlight = !r.goal && rows.length > 1 && Number(r.count || 0) === max && max > 0;
        return (
        <Pressable key={r.key} testID={`bar-${r.key}`} style={r.valueLabel ? styles.rowStack : styles.row} disabled={!r.link || !onNavigate}
          accessibilityRole={r.link ? 'button' : undefined} onPress={() => r.link && onNavigate?.(r.link.screen, r.link.params)}>
          {r.valueLabel ? (
            <>
              <View style={styles.rowTop}>
                <Text style={[styles.labelFull, { color: colors.text }]}>{r.label}</Text>
                <Text style={[styles.value, { color: colors.primaryInk }]}>{r.valueLabel}</Text>
              </View>
              <View style={[styles.trackFull, { backgroundColor: trackBg }]}><GrowBar pct={(Number(r.count || 0) / (r.goal || max)) * 100} color={r.goal ? colors.accent : colors.chartBar} isGoal={Boolean(r.goal)} highlight={highlight} /></View>
            </>
          ) : (
            <>
              {r.avatarUrl !== undefined ? <Avatar name={r.label} uri={r.avatarUrl} size={28} hidden={r.avatarHidden} /> : null}
              <Text numberOfLines={1} style={[styles.label, { color: colors.text }]}>{r.label}</Text>
              <View style={[styles.track, { backgroundColor: trackBg }]}><GrowBar pct={(Number(r.count || 0) / (r.goal || max)) * 100} color={r.goal ? colors.accent : colors.chartBar} isGoal={Boolean(r.goal)} highlight={highlight} /></View>
              <Text style={[styles.value, { color: colors.text }]}>{num(r.count)}</Text>
            </>
          )}
        </Pressable>
        );
      })}
    </ChartFrame>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  rowStack: { gap: 4, paddingVertical: spacing.xs },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  label: { width: 112, fontSize: typeScale.bodySm.fontSize },
  labelFull: { flex: 1, fontSize: typeScale.bodySm.fontSize, fontWeight: '600' },
  track: { flex: 1, height: 12, borderRadius: 6, overflow: 'hidden' },
  trackFull: { height: 12, borderRadius: 6, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 6 },
  value: { fontWeight: '700', fontSize: typeScale.bodySm.fontSize, fontVariant: ['tabular-nums'], minWidth: 28, textAlign: 'right' },
});

import { AR_LOCALE } from '@wehdathub/shared';
import React, { useState } from 'react';
import { PressableScale } from './PressableScale';
import { I18nManager, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useGrow } from './charts/motion';
import type { HomeLeadStageCount, Lang, LeadStage, SearchHomeData } from '@wehdathub/shared';
import { stageLabel, t } from '../i18n';
import { toast } from './Toast';
import { spacing, stageColor, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { SegmentedControl } from './Charts';

/** Largest-remainder rounding so positive stage percentages always sum to 100 and zero-count rows stay 0. */
export function roundedShares(counts: number[]): number[] {
  const total = counts.reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
  if (total <= 0) return counts.map(() => 0);
  const raw = counts.map((n) => (n > 0 ? (n * 100) / total : 0));
  const whole = raw.map(Math.floor);
  const rem = 100 - whole.reduce((sum, n) => sum + n, 0);
  const order = counts
    .map((n, i) => ({ i, n, frac: raw[i] - whole[i] }))
    .filter((x) => x.n > 0)
    .sort((a, b) => (b.frac - a.frac) || (b.n - a.n) || (a.i - b.i));
  for (let k = 0; k < rem && k < order.length; k++) whole[order[k].i] += 1;
  return whole;
}

/** One stacked bar and a tappable line per part. `parts={false}` for counts that overlap: no bar, no percentages. */
export function StageBars({ rows, parts = true }: {
  rows: { key: string; label: string; count: number; onPress?: () => void }[];
  parts?: boolean;
}) {
  const { chart } = useTheme();
  // Lead stages take the web's stage colours; any other breakdown takes the series colours.
  const stageColors = rows.map((r) => stageColor(chart, r.key));
  const byStage = rows.length > 0 && stageColors.every(Boolean);
  const swatch = (index: number) => (byStage ? stageColors[index] as string : chart.series[index % chart.series.length]);
  const total = parts ? rows.reduce((sum, item) => sum + item.count, 0) : 0;
  const shares = parts ? roundedShares(rows.map((r) => r.count)) : [];
  // The same grow-in as the answer charts, from the reading side.
  const [grow, growRef] = useGrow();
  const growing = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
  return (
    <View ref={growRef} style={styles.body}>
      {total > 0 ? <Animated.View style={[styles.bar, { backgroundColor: chart.track, transformOrigin: I18nManager.isRTL ? 'right center' : 'left center' }, growing]}>
        {rows.map(({ key, label, count, onPress }, index) => count > 0 ? (
          <PressableScale soft key={key} accessibilityRole="button" accessibilityLabel={label + ' ' + count}
            onPress={onPress} style={[{ flex: count }, index === 0 && !byStage ? chart.segmentLead : { backgroundColor: swatch(index) }]} />
        ) : null)}
      </Animated.View> : null}
      {rows.map(({ key, label, count, onPress }, index) => (
        <PressableScale soft key={key} testID={`bar-${key}`} accessibilityRole="button" onPress={onPress} style={styles.header}>
          <View style={styles.legendLabel}>
            <View style={[styles.dot, { backgroundColor: swatch(index) }]} />
            <Text>{label}</Text>
          </View>
          <Text weight="bold">{count.toLocaleString('en-US')}{total ? ' (' + shares[index] + '%)' : ''}</Text>
        </PressableScale>
      ))}
    </View>
  );
}

export function LeadStageBreakdown({ lang, stages, open }: {
  lang: Lang;
  stages: NonNullable<SearchHomeData['leadStages']>;
  open: (stage: LeadStage, range?: { from: string; to: string }) => void;
}) {
  const { colors } = useTheme();
  const [mode, setMode] = useState<'pipeline' | 'cohort'>('pipeline');
  const title = t(lang, 'hxLeadsByStage');
  const rows: HomeLeadStageCount[] = stages[mode];
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const visibleRows = mode === 'pipeline' ? rows : rows.filter((r) => r.count > 0);
  const range = mode === 'cohort' ? { from: stages.from, to: stages.to } : undefined;
  const format = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  const dates = range ? [format.format(new Date(range.from)), format.format(new Date(range.to))].join(" – ") : undefined;
  const explanation = range
    ? t(lang, 'hxStagePeriod')
    : t(lang, 'hxStageNow');
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.legendLabel}>
          <Text weight="bold">{title}</Text>
          <Text testID="stage-total" weight="bold" style={{ color: colors.muted }}>{total.toLocaleString('en-US')}</Text>
        </View>
        <PressableScale soft accessibilityRole="button" accessibilityLabel={t(lang, 'hxAboutLeadsByStage')}
          hitSlop={10} onPress={() => toast([title, dates ? [explanation, dates].join('\n') : explanation].join('\n'))}>
          <Text weight="bold" style={{ color: colors.primaryText }}>ⓘ</Text>
        </PressableScale>
      </View>
      <SegmentedControl value={mode} onChange={setMode} options={[
        { value: 'pipeline', label: t(lang, 'hxOpenPipeline') },
        { value: 'cohort', label: t(lang, 'hxNewLeadsTab') },
      ]} />
      {dates ? <Text variant="caption" style={{ color: colors.muted }}>{dates}</Text> : null}
      <StageBars rows={visibleRows.map(({ stage, count }) => ({ key: stage, label: stageLabel(lang, stage), count, onPress: () => open(stage, range) }))} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, gap: spacing.sm },
  body: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  legendLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 },
});

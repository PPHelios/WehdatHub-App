import React, { useState } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useGrow } from './charts/motion';
import type { HomeLeadStageCount, Lang, LeadStage, SearchHomeData } from '@wehdathub/shared';
import { stageLabel, t } from '../i18n';
import { toast } from './Toast';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { SegmentedControl } from './Charts';

/** One stacked bar and a tappable line per part. `parts={false}` for counts that overlap: no bar, no percentages. */
export function StageBars({ rows, parts = true }: {
  rows: { key: string; label: string; count: number; onPress?: () => void }[];
  parts?: boolean;
}) {
  const { colors } = useTheme();
  // Series colours that stay visible on both the light and the dark card (the deep brand green does not in dark mode).
  const swatches = [colors.primaryText, colors.ok, colors.accentText, colors.warn, colors.inverse, colors.danger];
  const total = parts ? rows.reduce((sum, item) => sum + item.count, 0) : 0;
  // The same grow-in as the answer charts, from the reading side.
  const grow = useGrow();
  const growing = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
  return (
    <View style={styles.body}>
      {total > 0 ? <Animated.View style={[styles.bar, { transformOrigin: I18nManager.isRTL ? 'right center' : 'left center' }, growing]}>
        {rows.map(({ key, label, count, onPress }, index) => count > 0 ? (
          <Pressable key={key} accessibilityRole="button" accessibilityLabel={label + ' ' + count}
            onPress={onPress} style={{ flex: count, backgroundColor: swatches[index % swatches.length] }} />
        ) : null)}
      </Animated.View> : null}
      {rows.map(({ key, label, count, onPress }, index) => (
        <Pressable key={key} testID={`bar-${key}`} accessibilityRole="button" onPress={onPress} style={styles.header}>
          <View style={styles.legendLabel}>
            <View style={[styles.dot, { backgroundColor: swatches[index % swatches.length] }]} />
            <Text>{label}</Text>
          </View>
          <Text weight="bold">{count.toLocaleString('en-US')}{total ? ' (' + Math.round(count * 100 / total) + '%)' : ''}</Text>
        </Pressable>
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
  const range = mode === 'cohort' ? { from: stages.from, to: stages.to } : undefined;
  const format = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  const dates = range ? [format.format(new Date(range.from)), format.format(new Date(range.to))].join(" – ") : undefined;
  const explanation = range
    ? t(lang, 'hxStagePeriod')
    : t(lang, 'hxStageNow');
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text weight="bold">{title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t(lang, 'hxAboutLeadsByStage')}
          hitSlop={10} onPress={() => toast([title, dates ? [explanation, dates].join('\n') : explanation].join('\n'))}>
          <Text weight="bold" style={{ color: colors.primaryText }}>ⓘ</Text>
        </Pressable>
      </View>
      <SegmentedControl value={mode} onChange={setMode} options={[
        { value: 'pipeline', label: t(lang, 'hxOpenPipeline') },
        { value: 'cohort', label: t(lang, 'hxNewLeadsTab') },
      ]} />
      {dates ? <Text variant="caption" style={{ color: colors.muted }}>{dates}</Text> : null}
      <StageBars rows={rows.filter((r) => r.count > 0).map(({ stage, count }) => ({ key: stage, label: stageLabel(lang, stage), count, onPress: () => open(stage, range) }))} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, gap: spacing.sm },
  body: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  legendLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden' },
});

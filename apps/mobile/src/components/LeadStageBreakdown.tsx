import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { HomeLeadStageCount, Lang, LeadStage, SearchHomeData } from '@wehdathub/shared';
import { stageLabel, t } from '../i18n';
import { toast } from './Toast';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { SegmentedControl } from './Charts';

export function LeadStageBreakdown({ lang, stages, open }: {
  lang: Lang;
  stages: NonNullable<SearchHomeData['leadStages']>;
  open: (stage: LeadStage, range?: { from: string; to: string }) => void;
}) {
  const { colors } = useTheme();
  const swatches = [colors.primary, colors.ok, colors.primaryHi, colors.warn, colors.accent, colors.danger];
  const [mode, setMode] = useState<'pipeline' | 'cohort'>('pipeline');
  const title = t(lang, 'hxLeadsByStage');
  const rows: HomeLeadStageCount[] = stages[mode];
  const total = rows.reduce((sum, item) => sum + item.count, 0);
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
          <Text weight="bold" style={{ color: colors.primary }}>ⓘ</Text>
        </Pressable>
      </View>
      <SegmentedControl value={mode} onChange={setMode} options={[
        { value: 'pipeline', label: t(lang, 'hxOpenPipeline') },
        { value: 'cohort', label: t(lang, 'hxNewLeadsTab') },
      ]} />
      {dates ? <Text variant="caption" style={{ color: colors.muted }}>{dates}</Text> : null}
      {total > 0 ? <View style={styles.bar}>
        {rows.map(({ stage, count }, index) => count > 0 ? (
          <Pressable key={stage} accessibilityRole="button" accessibilityLabel={stageLabel(lang, stage) + ' ' + count}
            onPress={() => open(stage, range)} style={{ flex: count, backgroundColor: swatches[index % swatches.length] }} />
        ) : null)}
      </View> : null}
      {rows.map(({ stage, count }, index) => (
        <Pressable key={stage} accessibilityRole="button" onPress={() => open(stage, range)} style={styles.header}>
          <View style={styles.legendLabel}>
            <View style={[styles.dot, { backgroundColor: swatches[index % swatches.length] }]} />
            <Text>{stageLabel(lang, stage)}</Text>
          </View>
          <Text weight="bold">{count.toLocaleString('en-US')}{total ? ' (' + Math.round(count * 100 / total) + '%)' : ''}</Text>
        </Pressable>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  legendLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  bar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden' },
});

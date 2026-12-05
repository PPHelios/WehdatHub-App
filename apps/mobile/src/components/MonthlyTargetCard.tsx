import React from 'react';
import { Pressable, View, type DimensionValue } from 'react-native';
import type { Lang, SearchHomeData } from '@wehdathub/shared';
import { t } from '../i18n';
import { toast } from './Toast';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';

export function MonthlyTargetCard({ lang, target, open }: {
  lang: Lang;
  target: NonNullable<SearchHomeData['targetProgress']>;
  open: (kind: 'deals' | 'commission') => void;
}) {
  const { colors } = useTheme();
  const title = t(lang, 'hxMonthlyTarget');
  const month = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en', { month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date(target.from));
  const metrics = [
    { key: 'deals', label: t(lang, 'hxDeals'), actual: target.deals, goal: target.target_deals },
    { key: 'commission', label: t(lang, 'hxCommissionEgp'), actual: target.commission, goal: target.target_commission },
  ] as const;
  if (!metrics.some((m) => (m.goal ?? 0) > 0)) return null;
  return (
    <Card style={{ padding: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text weight="bold">{title} · {month}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t(lang, 'hxAboutTarget')} hitSlop={10}
          onPress={() => toast(title + '\n' + t(lang, 'hxTargetExplain'))}>
          <Text weight="bold" style={{ color: colors.primary }}>ⓘ</Text>
        </Pressable>
      </View>
      {metrics.map(({ key, label, actual, goal }) => goal != null && goal > 0 ? (
        <Pressable key={key} accessibilityRole="button" onPress={() => open(key)} style={{ gap: spacing.xs }}>
          <Text>{label} · {actual.toLocaleString('en-US')} / {goal.toLocaleString('en-US')} · {Math.round(actual * 100 / goal)}%</Text>
          <View style={{ height: 5, borderRadius: 4, backgroundColor: colors.border }}>
            <View style={{ width: (Math.min(100, Math.max(0, actual / goal * 100)) + '%') as DimensionValue, height: 5, borderRadius: 4, backgroundColor: colors.accent }} />
          </View>
        </Pressable>
      ) : null)}
    </Card>
  );
}

import React from 'react';
import { Alert, Pressable, View, type DimensionValue } from 'react-native';
import type { Lang, SearchHomeData } from '@wehdathub/shared';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';

export function MonthlyTargetCard({ lang, target, open }: {
  lang: Lang;
  target: NonNullable<SearchHomeData['targetProgress']>;
  open: (kind: 'deals' | 'commission') => void;
}) {
  const { colors } = useTheme();
  const ar = lang === 'ar';
  const title = ar ? 'هدف الشهر' : 'Monthly target';
  const month = new Intl.DateTimeFormat(ar ? 'ar-EG-u-nu-latn' : 'en', { month: 'long', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date(target.from));
  const metrics = [
    { key: 'deals', label: ar ? 'الصفقات' : 'Deals', actual: target.deals, goal: target.target_deals },
    { key: 'commission', label: ar ? 'العمولة بالجنيه' : 'Commission in EGP', actual: target.commission, goal: target.target_commission },
  ] as const;
  return (
    <Card style={{ padding: spacing.md, gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text weight="bold">{title} · {month}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={ar ? 'شرح هدف الشهر' : 'About monthly targets'} hitSlop={10}
          onPress={() => Alert.alert(title, ar
            ? 'التقدم من أول الشهر حسب الصفقات الموقعة والعمولة المحسوبة للهدف. الفلتر ما بيغيرش الشهر.'
            : 'Progress since the start of the calendar month. Commission uses the configured goal calculation. The period filter does not change this card.')}>
          <Text weight="bold" style={{ color: colors.primary }}>ⓘ</Text>
        </Pressable>
      </View>
      {metrics.map(({ key, label, actual, goal }) => goal != null && goal > 0 ? (
        <Pressable key={key} accessibilityRole="button" onPress={() => open(key)} style={{ gap: spacing.xs }}>
          <Text>{label} · {actual.toLocaleString('en-US')} / {goal.toLocaleString('en-US')} · {Math.round(actual * 100 / goal)}%</Text>
          <View style={{ height: 5, borderRadius: 4, backgroundColor: colors.border }}>
            <View style={{ width: (Math.min(100, Math.max(0, actual / goal * 100)) + '%') as DimensionValue, height: 5, borderRadius: 4, backgroundColor: '#C89B3C' }} />
          </View>
        </Pressable>
      ) : null)}
    </Card>
  );
}

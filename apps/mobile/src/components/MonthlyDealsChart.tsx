import React from 'react';
import { AR_LOCALE } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { VerticalBarChart } from './Charts';

/** Commission per month as bars, oldest first. The server sends at most six months, newest first. */
export function MonthlyDealsChart({ totals, lang }: { totals: Record<string, unknown>[]; lang: Lang }) {
  const { colors } = useTheme();
  const months = [...totals].reverse();
  const name = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { month: 'short', timeZone: 'UTC' });
  return (
    <Card variant="elevated">
      <Text weight="bold">{t(lang, 'dlMonthly')}</Text>
      <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'dlMonthlyUnit')}</Text>
      <VerticalBarChart
        labels={months.map((m) => `${name.format(new Date(`${String(m.month)}-01T12:00:00Z`))} (${Number(m.deals)})`)}
        values={months.map((m) => Math.round(Number(m.commission ?? m.mine ?? 0) / 1000))}
        barColor={colors.primaryInk} mutedColor={colors.muted} textColor={colors.text} highlightIndex={months.length - 1}
      />
    </Card>
  );
}

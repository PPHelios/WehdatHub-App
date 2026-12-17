import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { MinorByCurrency } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { formatMinor, payers } from './DealMoneySheet';
import { MoneyRow } from './MoneyParts';
import { KpiTile, SectionCard } from './SectionCard';
import { ErrorView, Loading } from './StateViews';

/** "50,000 EGP · 1,000 USD"; zero shows as "0 EGP". */
const amounts = (m: MinorByCurrency) => Object.entries(m).map(([currency, minor]) => formatMinor(minor, currency)).join(' · ') || formatMinor('0', 'EGP');

/** The Money tab on Commissions (the same figures as the website): owed to the office, collected in the period, owed to each broker, developer claims, and the deals still to collect. */
export function CommissionMoney({ onOpenDeal }: { onOpenDeal?: (ref: string) => void }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const [period, setPeriod] = useState<'week' | 'month' | 'all'>('month');
  const q = useQuery({ queryKey: ['commission-money', period], queryFn: () => api.commissionMoney(period) });
  if (q.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  if (q.isError || !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const d = q.data;
  /** The EGP estimate under a total kept in more than one currency. */
  const hint = (key: keyof MoneyTotals) => Object.keys(d.totals[key]).length > 1 && d.estimates[key] ? `≈ ${formatMinor(d.estimates[key] as string, 'EGP')}` : undefined;
  const payer = Object.fromEntries(payers((en, arText) => (lang === 'ar' ? arText : en)).map((p) => [p.value, p.label]));
  return (
    <View style={styles.wrap}>
      <Chips<'week' | 'month' | 'all'> testID="money-period" value={period} onChange={setPeriod}
        options={[{ value: 'week', label: t(lang, 'weekShort') }, { value: 'month', label: t(lang, 'monthShort') }, { value: 'all', label: t(lang, 'dlAll') }]} />
      <View style={styles.kpiGrid}>
        <KpiTile testID="money-owed" label={t(lang, 'mvOwed')} value={amounts(d.totals.owed)} hint={hint('owed')} tone="warn" />
        <KpiTile testID="money-collected" label={t(lang, 'mvCollected')} value={amounts(d.totals.collected)} hint={hint('collected')} tone="ok" />
        <KpiTile testID="money-brokers" label={t(lang, 'mvBrokers')} value={amounts(d.totals.brokers)} hint={hint('brokers')} />
        <KpiTile testID="money-developers" label={t(lang, 'mvDevelopers')} value={amounts(d.totals.developers)} hint={hint('developers')} />
      </View>
      {d.brokers.length ? (
        <SectionCard testID="money-per-broker" title={t(lang, 'mvPerBroker')}>
          {d.brokers.map((b) => <MoneyRow key={b.brokerId} label={b.name} value={amounts(b.owed)} tone="warn" />)}
        </SectionCard>
      ) : null}
      <SectionCard testID="money-outstanding" title={t(lang, 'mvOutstanding')}>
        {d.rows.length ? d.rows.map((r) => {
          const ref = `D-${String(r.ref).padStart(4, '0')}`;
          const who = [r.client, payer[r.payer] ?? r.payer].filter(Boolean).join(' · ');
          return <Button key={`${r.dealId}-${r.payer}-${r.currency}`} variant="secondary" disabled={!onOpenDeal}
            label={`${ref} · ${who} · ${formatMinor(r.outstanding_minor, r.currency)}${r.due_on ? ` · ${r.due_on}` : ''}`}
            onPress={() => onOpenDeal?.(ref)} />;
        }) : <Text style={{ color: colors.muted }}>{t(lang, 'mvNone')}</Text>}
        {d.more ? <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'mvMore')}</Text> : null}
      </SectionCard>
    </View>
  );
}

type MoneyTotals = { owed: MinorByCurrency; collected: MinorByCurrency; brokers: MinorByCurrency; developers: MinorByCurrency };

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

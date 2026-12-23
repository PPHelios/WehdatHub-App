import React from 'react';
import { PressableScale } from './PressableScale';
import { dayText } from '../dates';
import { StyleSheet, View } from 'react-native';
import type { Lang } from '@wehdathub/shared';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { Chevron } from './Icon';
import { AmountHero, MoneyRow, PersonRow } from './MoneyParts';
import { Pill } from './Pill';
import { StatusLine } from './SectionCard';

const num = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('en-US'));
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));

const STATUS: Record<string, [string, string]> = {
  expected: ['متوقعة', 'Expected'], claimable: ['جاهزة للمطالبة', 'Claimable'], claimed: ['اتطالب بيها', 'Claimed'],
  partly_paid: ['اتحصّل جزء', 'Partly paid'], paid: ['اتحصّلت', 'Collected'], cancelled: ['اتلغت', 'Cancelled'],
};

/** One commission: a resale/rent one (collected money) or a developer one. Tapping opens the deal's money. */
export function CommissionCard({ row, lang, index, onOpen, children }: {
  row: Record<string, unknown>; lang: Lang; index: number; onOpen?: () => void; children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const status = str(row.status);
  const label = STATUS[status]?.[lang === 'ar' ? 0 : 1] ?? status;
  const id = str(row.id ?? index);
  const amount = row.amount ?? row.commission_total ?? row.expected_amount ?? row.my_share ?? row.mine;
  const title = str(row.developer_name) || str(row.client_name) || str(row.unit_code);
  const sub = [row.developer_name ? str(row.client_name) : '', str(row.unit_code) !== title ? str(row.unit_code) : '', dayText(lang, str(row.counted_at ?? row.closed_at))].filter(Boolean).join(' · ');
  const ref = row.deal_ref ?? row.ref;
  // Developer commissions carry no deal_type: they are primary sales.
  const kind = t(lang, row.deal_type === 'rent' ? 'rent' : row.deal_type ? 'dlResale' : 'dlPrimaryMarket');
  const head = (
    <View style={styles.head}>
      <View style={styles.copy}>
        <Text variant="heading">{title}</Text>
        <Text variant="caption" style={{ color: colors.muted }}>{[ref ? `${t(lang, 'dlDeal')} ${str(ref)}` : '', sub].filter(Boolean).join(' · ')}</Text>
      </View>
      {label ? <StatusLine tone={status === 'paid' ? 'ok' : status === 'cancelled' ? 'neutral' : 'warn'} label={label} /> : null}
      {onOpen ? <Chevron rtl={lang === 'ar'} color={colors.muted} /> : null}
    </View>
  );
  return (
    <Card variant="elevated" testID={`comm-${id}`}>
      {onOpen ? <PressableScale soft testID={`comm-open-${id}`} accessibilityRole="button" onPress={onOpen}>{head}</PressableScale> : head}
      <View style={styles.kind}><Pill tone="primary" label={kind} /></View>
      <AmountHero label={t(lang, 'dlBookedCommission')} value={`${num(amount)} ${t(lang, 'egp')}`}>
        {row.price ? <MoneyRow label={t(lang, 'dlPropertyPrice')} value={`${num(row.price)} ${t(lang, 'egp')}`} /> : null}
      </AmountHero>
      {row.closing_broker_name ? <PersonRow label={t(lang, 'dlCloser')} name={str(row.closing_broker_name)} avatarUrl={str(row.closingBrokerAvatarUrl) || null} /> : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  copy: { flex: 1, gap: 2 },
  kind: { flexDirection: 'row' },
});

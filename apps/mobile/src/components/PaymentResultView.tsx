import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { currencyLabel, formatEgp, PAYMENT_DISCLAIMER, type Lang, type PaymentResult, type PaymentRow } from '@wehdathub/shared';
import { dayText } from '../dates';
import { missingText, pf, py, rowName } from '../paymentText';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { InfoRow } from './InfoRow';
import { Section } from './Section';
import { StatRow } from './StatRow';

export const money = (lang: Lang, amount: number, currency: string) => `${formatEgp(amount)} ${currencyLabel(currency, lang)}`;
/** "32 × 281,250 جنيه"; the digits keep their order in Arabic. */
export const installmentsLine = (lang: Lang, r: { installments: number; installment: number }, currency: string) =>
  `\u2066${r.installments} × ${formatEgp(r.installment)}\u2069 ${currencyLabel(currency, lang)}`;
export const first12Line = (lang: Lang, r: PaymentResult) =>
  r.first12.missing.length && !r.rows.some((row) => row.kind === 'cash') ? pf(lang, 'atLeast', { v: money(lang, r.first12.total, r.currency) }) : money(lang, r.first12.total, r.currency);

const when = (lang: Lang, row: PaymentRow) => (row.date ? dayText(lang, row.date) : py(lang)[row.kind === 'delivery' || row.kind === 'maintenance' ? 'atDeliveryUndated' : 'noDate']);

/** One option's figures: the summary, cost by year (every year, in order) and all the dates, folded. */
export function PaymentResultView({ result: r, lang, testID }: { result: PaymentResult; lang: Lang; testID?: string }) {
  const { colors } = useTheme();
  const s = py(lang);
  const [open, setOpen] = useState(false);
  const cash = r.rows.some((row) => row.kind === 'cash');
  const top = Math.max(1, ...r.by_year.map((y) => y.total));
  const line = (label: string, value: number | null) => (value ? <InfoRow label={label} value={money(lang, value, r.currency)} /> : null);
  return (
    <View testID={testID} style={styles.body}>
      {line(s.paid, r.current?.paid ?? null)}
      {line(s.remaining, r.current?.remaining ?? null)}
      {r.current?.end ? <InfoRow label={s.lastDate} value={dayText(lang, r.current.end)} /> : null}
      {r.discount ? line(s.netPrice, r.net) : null}
      <InfoRow label={cash ? s.cash : s.down} value={money(lang, r.down, r.currency)} />
      {r.installments ? <InfoRow label={s.installment} value={installmentsLine(lang, r, r.currency)} /> : null}
      {r.installments ? line(s.monthlyEq, r.monthly) : null}
      {line(s.milestones, r.milestones_total)}
      {line(s.atDelivery, r.at_delivery)}
      {line(s.maintenanceRow, r.maintenance)}
      {line(s.feesTotal, r.fees_total)}
      <InfoRow testID={testID ? `${testID}-first12` : undefined} label={s.first12} value={first12Line(lang, r)} />
      <InfoRow testID={testID ? `${testID}-total` : undefined} label={s.total} value={money(lang, r.grand_total, r.currency)} />
      {r.first12.missing.length ? <Text variant="caption" style={{ color: colors.warnInk }}>{pf(lang, 'notCounted', { s: missingText(lang, r.first12.missing) })}</Text> : null}
      {r.by_year.length > 1 ? (
        <View>
          <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{s.byYear}</Text>
          {r.by_year.map((y) => <StatRow key={y.year} label={pf(lang, 'year', { n: y.year })} value={money(lang, y.total, r.currency)} pct={(y.total / top) * 100} />)}
        </View>
      ) : null}
      <Section testID={testID ? `${testID}-dates` : undefined} title={s.schedule} open={open} onToggle={setOpen}>
        {/* Built only once opened: a long monthly plan has over a hundred rows. */}
        {open ? r.rows.map((row, i) => <InfoRow key={i} tight label={`${rowName(lang, row)} · ${when(lang, row)}`} value={money(lang, row.amount, r.currency)} />) : null}
      </Section>
    </View>
  );
}

export function PaymentDisclaimer({ lang }: { lang: Lang }) {
  const { colors } = useTheme();
  return <Text testID="payment-disclaimer" variant="bodySm" style={{ color: colors.muted }}>{PAYMENT_DISCLAIMER[lang]}</Text>;
}

const styles = StyleSheet.create({ body: { gap: spacing.sm } });

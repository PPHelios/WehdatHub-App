import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ltr } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { dealStatusLabel, t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Card } from './Card';
import { currencyLines, fmtHomeMoney } from './FinanceHighlights';
import { AmountHero, MoneyRow, PersonRow, type MoneyTone } from './MoneyParts';
import { Pill } from './Pill';
import { StatusLine } from './SectionCard';

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const num = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('en-US'));

const COLLECTIONS = [['collected', 'dlCashCollected', 'ok'], ['outstanding', 'dlCashOutstanding', 'warn'], ['untracked', 'dlCashUntracked', 'muted']] as const;

/** primary / resale / rent, in the person's words. */
const kindLabel = (x: Record<string, unknown>, lang: Lang) => t(lang, x.deal_type === 'rent' ? 'rent' : x.market === 'primary' ? 'dlPrimaryMarket' : x.market === 'resale' ? 'dlResale' : 'dlUnknownMarket');

/**
 * One deal: who and what, the commission with where its money stands, who closed it, then one main action.
 * `children` are the screen's edit controls (draft, correction, status).
 */
export function DealCard({ deal: x, lang, date, shareView, solo = false, onMoney, onLease, children }: {
  deal: any; lang: Lang; date: string; shareView: boolean; solo?: boolean; onMoney?: () => void; onLease?: () => void; children?: React.ReactNode; // eslint-disable-line @typescript-eslint/no-explicit-any -- the server row is untyped
}) {
  const { colors } = useTheme();
  const ar = lang === 'ar';
  const figure = x.commissionFigure;
  const collections = figure?.collections;
  const due = collections?.outstanding.original.length;
  const tone = due ? 'warn' : collections?.untracked.original.length ? 'neutral' : collections?.collected.original.length ? 'ok' : undefined;
  // Signed resale/rent not yet collected: the commission is expected, not received.
  const expectedOnly = x.status === 'signed' && !x.counted_at;
  const heroLabel = expectedOnly ? 'dlExpectedComm' : shareView ? 'dlBrokerShare' : x.status === 'pending' || x.status === 'cancelled' ? 'dlAgreedCommission' : 'dlBookedCommission';
  return (
    <Card tone={tone} style={styles.card} testID={`deal-${str(x.ref)}`}>
      <View style={styles.head}>
        <View style={styles.pills}>
          <Pill label={`${t(lang, 'dlDeal')} ${str(x.ref)}`} />
          <Pill tone="primary" label={kindLabel(x, lang)} />
        </View>
        {x.status === 'signed' && x.partly_collected
          ? <StatusLine testID="deal-partly" tone="warn" label={t(lang, 'dlPartly')} />
          : <StatusLine tone={x.status === 'paid' ? 'ok' : x.status === 'cancelled' ? 'neutral' : 'warn'} label={dealStatusLabel(str(x.status), ar, x.market !== 'primary')} />}
      </View>
      <View>
        {x.client_name ? <Text variant="heading">{str(x.client_name)}</Text> : null}
        {x.unit_code ? <Text variant="caption" style={{ color: colors.muted }}>{`${t(lang, 'dlUnit')} ${str(x.unit_code)}`}</Text> : null}
        {date ? <Text variant="caption" testID={`deal-date-${str(x.ref)}`} style={{ color: colors.muted }}>{date}</Text> : null}
      </View>
      {figure ? (
        <AmountHero label={t(lang, heroLabel)} muted={expectedOnly} value={figure.original.length ? figure.original.map(fmtHomeMoney).join('\n') : '—'}>
          {currencyLines(figure, lang).filter((_, index) => !figure.original[index]?.endsWith(' EGP')).map((line) => (
            <Text key={line} variant="bodySm" style={{ color: colors.muted }}>{ltr(line)}</Text>
          ))}
          {COLLECTIONS.map(([key, label, rowTone]) => collections?.[key].original.length
            ? <MoneyRow key={key} label={t(lang, label)} tone={rowTone as MoneyTone} value={collections[key].original.map(fmtHomeMoney).join('\n')} /> : null)}
        </AmountHero>
      ) : null}
      {str(x.price) ? <MoneyRow label={t(lang, 'dlPropertyPrice')} value={`${num(x.price)} ${t(lang, 'egp')}`} /> : null}
      {!solo && x.closing_broker_name ? <PersonRow label={t(lang, 'dlCloser')} name={str(x.closing_broker_name)} avatarUrl={str(x.closingBrokerAvatarUrl) || null} /> : null}
      {onMoney ? <Button label={t(lang, 'dealMoneyTitle')} onPress={onMoney} /> : null}
      {onLease ? <Button testID={`add-lease-${str(x.ref)}`} variant="secondary" label={t(lang, 'addLease')} onPress={onLease} /> : null}
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  pills: { flexDirection: 'row', gap: spacing.xs },
});

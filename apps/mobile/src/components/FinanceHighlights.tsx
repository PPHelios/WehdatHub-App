import React from 'react';
import { PressableScale } from './PressableScale';
import { currentLang } from '../auth';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { CommissionFigure, MoneyFigure, Lang, SearchHomeData } from '@wehdathub/shared';
import { AR_LOCALE, currencyLabel, ltr } from '@wehdathub/shared';
import type { RootStackParams } from '../navigation';
import { t } from '../i18n';
import { toast } from './Toast';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { HomeRow } from './HomeRow';

export function fmtHomeMoney(raw: string): string {
  return raw.replace(/(\d+(?:\.\d+)?)\s*([A-Z]{3})\b/g, (_, numStr, cur) => {
    const n = Number(numStr);
    if (!Number.isFinite(n)) return `${numStr} ${currencyLabel(cur, currentLang())}`;
    const formatted = Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${formatted} ${currencyLabel(cur, currentLang())}`;
  });
}

export function currencyLines(figure: MoneyFigure, lang: Lang) {
  const format = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  return figure.currencies?.map(({ amount, currency, rate, rateSavedAt, egp }) => {
    const original = fmtHomeMoney(`${amount} ${currency}`);
    if (currency === 'EGP') return original;
    if (!rate) return original + t(lang, 'hxRateNotSet');
    return [original + ' × ' + rate + ' = ' + fmtHomeMoney(`${egp} EGP`), rateSavedAt ? format.format(new Date(rateSavedAt)) : ''].filter(Boolean).join(' · ');
  }) ?? figure.original.map(fmtHomeMoney);
}

export function commissionDisplay(figure: MoneyFigure) {
  return figure.missing.length && figure.missing.length === figure.original.length ? '—' : fmtHomeMoney(figure.display);
}

export function FinanceAmountRow({ label, value, detail, color }: {
  label: string; value: string; detail?: string; color: string;
}) {
  return <View style={amountStyles.row}>
    <Text variant="bodySm" style={[amountStyles.label, { color }]}>{label}</Text>
    <View style={amountStyles.amount}>
      <Text variant="bodySm" weight="bold" style={[amountStyles.number, { color }]}>{ltr(value)}</Text>
      {detail ? <Text variant="caption" style={[amountStyles.number, { color }]}>{ltr(detail)}</Text> : null}
    </View>
  </View>;
}

export function CommissionCurrencies({ figure, lang, color }: { figure: MoneyFigure; lang: Lang; color: string }) {
  if (!figure.original.some((amount) => !amount.endsWith(' EGP'))) return null;
  return <View style={amountStyles.group}>
    <Text variant="caption" weight="bold" style={{ color }}>{t(lang, 'dlOriginalCurrencies')}</Text>
    {figure.original.map((amount, index) => {
      const currency = figure.currencies?.[index];
      return <FinanceAmountRow key={amount} label={currency?.currency ?? amount.split(' ').pop() ?? ''}
        value={fmtHomeMoney(amount)} color={color}
        detail={currency?.rate && currency.egp ? `× ${currency.rate} = ${fmtHomeMoney(currency.egp + ' EGP')}`
          : currency && currency.currency !== 'EGP' ? t(lang, 'dlRateUnavailable') : undefined} />;
    })}
  </View>;
}

export function CommissionCollections({ collections, lang, color, originalFirst = false }: {
  collections: CommissionFigure['collections']; lang: Lang; color: string; originalFirst?: boolean;
}) {
  if (!collections) return null;
  const labels = { collected: 'dlCashCollected', outstanding: 'dlCashOutstanding', untracked: 'dlCashUntracked' } as const;
  const rows = (['collected', 'outstanding', 'untracked'] as const).filter((key) => collections[key].original.length);
  if (!rows.length) return null;
  return <View style={amountStyles.group}>{rows.map((key) => {
    const figure = collections[key];
    const original = figure.original.map(fmtHomeMoney).join('\n');
    const estimate = commissionDisplay(figure);
    const detail = !originalFirst && original !== estimate
      ? [original, figure.missing.length ? t(lang, 'hxPartialFx') : ''].filter(Boolean).join('\n') : undefined;
    return <FinanceAmountRow key={key} label={t(lang, labels[key])} value={originalFirst ? original : estimate} detail={detail} color={color} />;
  })}</View>;
}

const amountStyles = StyleSheet.create({
  group: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
  label: { flex: 1 },
  amount: { alignItems: 'flex-end', maxWidth: '54%' },
  number: { fontVariant: ['tabular-nums'] },
});

export function FinanceHighlights({ lang, cash, developer, booked }: {
  lang: Lang;
  cash?: SearchHomeData['cash'];
  booked?: SearchHomeData['booked'];
  developer?: SearchHomeData['developer'];
}) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const { colors } = useTheme();
  const cards = cash ? (['received', 'paid'] as const).filter((metric) => cash[metric].original.length).map((metric) => {
    const figure = cash[metric];
    const title = metric === 'received' ? t(lang, 'hxMoneyReceived') : t(lang, 'hxMoneyPaid');
    const note = t(lang, 'hxDatedTxn');
    const partial = figure.missing.length ? t(lang, 'hxPartialFx') + ' · ' + figure.missing.join(', ') : '';
    const sameSingleEgp = figure.original.length === 1 && figure.original[0] === figure.display;
    return {
      key: String(metric), title, value: figure.missing.length && figure.missing.length === figure.original.length ? '—' : fmtHomeMoney(figure.display),
      detail: partial || (sameSingleEgp ? undefined : figure.original.map(fmtHomeMoney).join(' · ')),
      explain: [note, partial, ...currencyLines(figure, lang)].filter(Boolean).join('\n'),
      open: () => nav.navigate('CashActivity', { metric, from: figure.from, to: figure.to }),
    };
  }) : [];
  if (booked?.original.length) {
    const sameSingleEgp = booked.original.length === 1 && booked.original[0] === booked.display;
    cards.unshift({
      key: 'booked',
      title: t(lang, 'hxBookedTitle'),
      value: booked.missing.length && booked.missing.length === booked.original.length ? '—' : fmtHomeMoney(booked.display),
      detail: booked.missing.length ? t(lang, 'hxPartialFx') + ' · ' + booked.missing.join(', ') : (sameSingleEgp ? undefined : booked.original.map(fmtHomeMoney).join(' · ')),
      explain: [t(lang, 'hxBookedExplain'), ...currencyLines(booked, lang)].join('\n'),
      open: () => nav.navigate('Deals', { from: booked.from, to: booked.to, closedOnly: true, closingScope: 'agency', bookedOnly: true }),
    });
  }
  const commissionRows = developer ? [
    { key: 'expected', title: t(lang, 'hxDevExpectedTitle'),
      value: `${developer.expected.toLocaleString('en-US')} ${t(lang, 'egp')}`, show: developer.count,
      explain: t(lang, 'hxDevExpectedExplain'),
      open: () => nav.navigate('Commissions', { kind: 'developers', tracked: true, from: developer.from, to: developer.to }) },
    { key: 'claimable', title: t(lang, 'hxClaimableTitle'),
      value: String(developer.claimable), show: developer.claimable,
      explain: t(lang, 'hxClaimableExplain'),
      open: () => nav.navigate('Commissions', { kind: 'developers', tracked: true, claimable: true }) },
    { key: 'overdue', title: t(lang, 'hxOverdueTitle'),
      value: String(developer.overdue), show: developer.overdue,
      explain: t(lang, 'hxOverdueExplain'),
      open: () => nav.navigate('Commissions', { kind: 'developers', tracked: true, overdue: true }) },
  ].filter((row) => row.show) : [];
  return <>{[...cards, ...commissionRows].map((row) => (
    <View key={row.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View style={{ flex: 1 }}><HomeRow icon="money" title={row.title} value={row.value} detail={'detail' in row ? row.detail : undefined} onPress={row.open} /></View>
      <PressableScale soft accessibilityRole="button" accessibilityLabel={t(lang, 'hxAboutPrefix') + row.title} hitSlop={10}
        onPress={() => toast([row.title, row.explain].join('\n'))}>
        <Text style={{ color: colors.primaryText }}>ⓘ</Text>
      </PressableScale>
    </View>
  ))}</>;
}

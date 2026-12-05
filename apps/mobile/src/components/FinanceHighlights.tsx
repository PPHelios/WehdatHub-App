import React from 'react';
import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { HomeMoneyFigure, Lang, SearchHomeData } from '@wehdathub/shared';
import type { RootStackParams } from '../navigation';
import { t } from '../i18n';
import { toast } from './Toast';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { HomeRow } from './HomeRow';

export function fmtHomeMoney(raw: string): string {
  return raw.replace(/(\d+(?:\.\d+)?)\s*(EGP|USD|EUR)/g, (_, numStr, cur) => {
    const n = Number(numStr);
    if (!Number.isFinite(n)) return `${numStr} ${cur}`;
    const formatted = Number.isInteger(n) ? n.toLocaleString('en-US') : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${formatted} ${cur}`;
  });
}

export function currencyLines(figure: HomeMoneyFigure, lang: Lang) {
  const format = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  return figure.currencies?.map(({ amount, currency, rate, rateSavedAt, egp }) => {
    const original = fmtHomeMoney(`${amount} ${currency}`);
    if (currency === 'EGP') return original;
    if (!rate) return original + t(lang, 'hxRateNotSet');
    return [original + ' × ' + rate + ' = ' + fmtHomeMoney(`${egp} EGP`), rateSavedAt ? format.format(new Date(rateSavedAt)) : ''].filter(Boolean).join(' · ');
  }) ?? figure.original.map(fmtHomeMoney);
}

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
      value: developer.expected.toLocaleString('en-US') + ' EGP', show: developer.count,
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
      <Pressable accessibilityRole="button" accessibilityLabel={t(lang, 'hxAboutPrefix') + row.title} hitSlop={10}
        onPress={() => toast([row.title, row.explain].join('\n'))}>
        <Text style={{ color: colors.primary }}>ⓘ</Text>
      </Pressable>
    </View>
  ))}</>;
}

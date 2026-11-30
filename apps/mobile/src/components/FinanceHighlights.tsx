import React from 'react';
import { Alert, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { HomeMoneyFigure, Lang, SearchHomeData } from '@wehdathub/shared';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { HomeRow } from './HomeRow';

export function currencyLines(figure: HomeMoneyFigure, lang: Lang) {
  const ar = lang === 'ar';
  const format = new Intl.DateTimeFormat(ar ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  return figure.currencies?.map(({ amount, currency, rate, rateSavedAt, egp }) => {
    const original = amount + ' ' + currency;
    if (currency === 'EGP') return original;
    if (!rate) return original + (ar ? ' · مفيش سعر تحويل' : ' · Rate not set');
    return [original + ' × ' + rate + ' = ' + egp + ' EGP', rateSavedAt ? format.format(new Date(rateSavedAt)) : ''].filter(Boolean).join(' · ');
  }) ?? figure.original;
}

export function FinanceHighlights({ lang, cash, developer, booked }: {
  lang: Lang;
  cash?: SearchHomeData['cash'];
  booked?: SearchHomeData['booked'];
  developer?: SearchHomeData['developer'];
}) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const { colors } = useTheme();
  const ar = lang === 'ar';
  const cards = cash ? (['received', 'paid'] as const).map((metric) => {
    const figure = cash[metric];
    const title = metric === 'received' ? (ar ? 'فلوس اتحصلت' : 'Money received') : (ar ? 'فلوس اتدفعت' : 'Money paid');
    const note = ar ? 'حسب تاريخ الحركة. تحويل الجنيه تقديري بسعر الشركة.' : 'Dated by the transaction. The EGP estimate uses the agency rates.';
    const partial = figure.missing.length ? (ar ? 'تحويل ناقص' : 'Partial FX') + ' · ' + figure.missing.join(', ') : '';
    return {
      key: String(metric), title, value: figure.missing.length && figure.missing.length === figure.original.length ? "—" : figure.display, detail: partial || figure.original.join(' · '),
      explain: [note, partial, ...currencyLines(figure, lang)].filter(Boolean).join('\n'),
      open: () => nav.navigate('CashActivity', { metric, from: figure.from, to: figure.to }),
    };
  }) : [];
  if (booked) cards.unshift({
    key: 'booked',
    title: ar ? 'عمولة الريسيل والإيجارات' : 'Booked commission · Resale & leases',
    value: booked.missing.length && booked.missing.length === booked.original.length ? "—" : booked.display,
    detail: booked.missing.length ? (ar ? 'تحويل ناقص' : 'Partial FX') + ' · ' + booked.missing.join(', ') : booked.original.join(' · '),
    explain: [ar ? 'عمولة الريسيل والإيجارات بعد حصة الشريك الخارجي، حسب تاريخ الإغلاق.' : 'Resale and lease commission after the external share, dated by close. The EGP estimate uses the agency rates.', ...currencyLines(booked, lang)].join('\n'),
    open: () => nav.navigate('Deals', { from: booked.from, to: booked.to, closedOnly: true, closingScope: 'agency', bookedOnly: true }),
  });
  const commissionRows = developer ? [
    { key: 'expected', title: ar ? 'عمولة المطور المتوقعة' : 'Expected developer commission',
      value: developer.expected.toLocaleString('en-US') + ' EGP', show: developer.count,
      explain: ar ? 'العمولة المتوقعة على الصفقات اللي اتقفلت في الفترة.' : 'Expected commission on tracked developer deals closed in this period.',
      open: () => nav.navigate('Commissions', { kind: 'developers', tracked: true, from: developer.from, to: developer.to }) },
    { key: 'claimable', title: ar ? 'عمولات جاهزة للمطالبة' : 'Developer claims to submit',
      value: String(developer.claimable), show: developer.claimable,
      explain: ar ? 'مطالبات جاهزة دلوقتي، بغض النظر عن الفترة.' : 'Live count of tracked commissions ready to claim.',
      open: () => nav.navigate('Commissions', { kind: 'developers', tracked: true, claimable: true }) },
    { key: 'overdue', title: ar ? 'مدفوعات مطور متأخرة' : 'Overdue developer payments',
      value: String(developer.overdue), show: developer.overdue,
      explain: ar ? 'المطالبات اللي عدى ميعاد دفعها ولسه فيها مبلغ مستحق.' : 'Claimed or partly paid developer commissions past their recorded due date.',
      open: () => nav.navigate('Commissions', { kind: 'developers', tracked: true, overdue: true }) },
  ].filter((row) => row.show) : [];
  return <>{[...cards, ...commissionRows].map((row) => (
    <View key={row.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View style={{ flex: 1 }}><HomeRow icon="money" title={row.title} value={row.value} detail={'detail' in row ? row.detail : undefined} onPress={row.open} /></View>
      <Pressable accessibilityRole="button" accessibilityLabel={(ar ? 'شرح ' : 'About ') + row.title} hitSlop={10}
        onPress={() => Alert.alert(row.title, row.explain)}>
        <Text style={{ color: colors.primary }}>ⓘ</Text>
      </Pressable>
    </View>
  ))}</>;
}

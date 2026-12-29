import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BudgetFitCard, PaymentFrequency } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { InfoRow } from '../components/InfoRow';
import { installmentsLine, money } from '../components/PaymentResultView';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { typed } from '../paymentForm';
import { pf, py } from '../paymentText';
import { plain, readPrice, withCommas } from '../readback';
import { spacing, useTheme } from '../theme';
import { ALL_TYPES } from '../unitOptions';
import { useDebounced } from '../useDebounced';

const MAX_PICKS = 5;
/** The server's page size. */
const PAGE = 20;

/** Units that fit what the client can pay: within budget first, then close to it. Up to five go to a comparison link. */
export function BudgetFitScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = py(lang);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const params = useRoute<RouteProp<RootStackParams, 'BudgetFit'>>().params;
  const [down, setDown] = useState('');
  const [installment, setInstallment] = useState('');
  const [frequency, setFrequency] = useState<PaymentFrequency>('monthly');
  const [years, setYears] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [picks, setPicks] = useState<string[]>([]);
  const downValue = typed(down);
  const installmentValue = typed(installment);
  const ready = downValue != null && installmentValue != null;
  const asked = useDebounced(ready ? JSON.stringify({ down: downValue, installment: installmentValue, frequency, years: typed(years) ?? undefined, project: params?.project, type: type || undefined, lead: params?.lead, page }) : '', 500);
  const q = useQuery({ queryKey: ['budgetFit', asked], queryFn: ({ signal }) => api.budgetFit(JSON.parse(asked), signal), enabled: Boolean(asked), placeholderData: keepPreviousData });
  const data = ready && asked ? q.data : undefined;
  const again = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const hasLetter = (v: string) => /[a-z\u0621-\u064A]/i.test(v);
  const keepOrPlain = (v: string) => (hasLetter(v) ? v : plain(v));
  const showMoney = (v: string) => (hasLetter(v) ? v : withCommas(v));
  const toggle = (code: string) => setPicks((all) => (all.includes(code) ? all.filter((c) => c !== code) : all.length < MAX_PICKS ? [...all, code] : all));

  const card = (c: BudgetFitCard) => (
    <Card key={c.code} testID={`fit-${c.code}`}>
      <Text variant="body" weight="bold" style={{ color: colors.text }}>{c.title || c.code}</Text>
      <InfoRow label={s.price} value={money(lang, c.price, c.currency)} />
      <InfoRow label={s.down} value={money(lang, c.result.down, c.currency)} />
      {c.result.installments ? <InfoRow label={s.installment} value={installmentsLine(lang, c.result, c.currency)} /> : null}
      {c.result.monthly ? <InfoRow label={s.monthlyEq} value={money(lang, c.result.monthly, c.currency)} /> : null}
      {c.over?.down ? <Text variant="bodySm" style={{ color: colors.warnInk }}>{pf(lang, 'overDown', { v: money(lang, c.over.down, c.currency) })}</Text> : null}
      {c.over?.monthly ? <Text variant="bodySm" style={{ color: colors.warnInk }}>{pf(lang, 'overMonthly', { v: money(lang, c.over.monthly, c.currency) })}</Text> : null}
      <View style={styles.row}>
        <View style={styles.flex}><Button size="sm" testID={`fit-open-${c.code}`} label={s.calculator} variant="secondary" onPress={() => nav.navigate('PaymentCalculator', { unit: c.code, lead: params?.lead })} /></View>
        <View style={styles.flex}><Button size="sm" testID={`fit-pick-${c.code}`} label={picks.includes(c.code) ? s.picked : s.pick} variant={picks.includes(c.code) ? 'tonal' : 'quiet'} disabled={!picks.includes(c.code) && picks.length >= MAX_PICKS} onPress={() => toggle(c.code)} /></View>
      </View>
    </Card>
  );
  const group = (title: string, cards: BudgetFitCard[]) => (cards.length ? (
    <View style={styles.group}>
      <Text variant="heading" accessibilityRole="header" style={{ color: colors.text }}>{title}</Text>
      {cards.map(card)}
    </View>
  ) : null);
  const shown = data ? data.fits.length + data.near.length : 0;

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
        <Field testID="fit-down" label={s.fitDown} value={showMoney(down)} onChangeText={(v) => again(setDown)(keepOrPlain(v))} hint={readPrice(down, lang)} keyboardType="numbers-and-punctuation" invalid={downValue === null} />
        <Field testID="fit-installment" label={s.fitInstallment} value={showMoney(installment)} onChangeText={(v) => again(setInstallment)(keepOrPlain(v))} hint={readPrice(installment, lang)} keyboardType="numbers-and-punctuation" invalid={installmentValue === null} />
        <Chips<PaymentFrequency> testID="fit-frequency" value={frequency} onChange={again(setFrequency)} options={(['monthly', 'quarterly', 'semi_annual', 'annual'] as const).map((f) => ({ value: f, label: s[f] }))} />
        <Field testID="fit-years" label={s.fitYears} value={years} onChangeText={again(setYears)} keyboardType="numbers-and-punctuation" invalid={typed(years) === null} />
        <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{s.fitType}</Text>
        <Chips<string> testID="fit-type" value={type} onChange={again(setType)} options={[{ value: '', label: s.anyType }, ...ALL_TYPES.map((o) => ({ value: o.value, label: o[lang] }))]} />
        {!ready ? <Text style={{ color: colors.muted }}>{s.fitAsk}</Text> : null}
        {ready && q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} /> : null}
        {ready && !data && !q.isError ? <Loading kind="lines" label={t(lang, 'loading')} /> : null}
        {data && !shown ? <Text testID="fit-empty" style={{ color: colors.muted }}>{s.noFit}</Text> : null}
        {data ? group(s.fits, data.fits) : null}
        {data ? group(s.near, data.near) : null}
        {data && (page > 1 || data.total > PAGE) ? (
          <View style={styles.row}>
            {page > 1 ? <View style={styles.flex}><Button variant="quiet" label={t(lang, 'awayBack')} onPress={() => setPage(page - 1)} /></View> : null}
            {data.total > page * PAGE ? <View style={styles.flex}><Button variant="secondary" testID="fit-more" label={s.more} onPress={() => setPage(page + 1)} /></View> : null}
          </View>
        ) : null}
      </ScrollView>
      {picks.length ? (
        <View style={[styles.dock, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
          <Button testID="fit-compare" label={pf(lang, 'compare', { n: picks.length })} onPress={() => nav.navigate('Compare', { codes: picks, lead: params?.lead })} />
          {picks.length >= MAX_PICKS ? <Text variant="caption" style={{ color: colors.muted }}>{s.max5}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  group: { gap: spacing.sm },
  dock: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.xs },
});

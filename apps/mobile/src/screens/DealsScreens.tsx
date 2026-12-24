import { Screen } from '../components/Screen';
import { PressableScale } from '../components/PressableScale';
import { useConfirmWarning } from '../components/useConfirmWarning';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ltr } from '@wehdathub/shared';
import type { DealsFilterOpts, Lang } from '@wehdathub/shared';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { Chip } from '../components/Chip';
import { DealForm } from '../components/DealForm';
import { DealMoneySheet } from '../components/DealMoneySheet';
import { CommissionCollections, CommissionCurrencies, commissionDisplay, FinanceAmountRow, fmtHomeMoney } from '../components/FinanceHighlights';
import { BarBreakdown } from '../components/charts/BarBreakdown';
import { Field } from '../components/Field';
import { PhoneField } from '../components/PhoneField';
import { Section } from '../components/Section';
import { KpiTile, SectionCard, UrgencyBadge } from '../components/SectionCard';
import { ChoiceSheet, Sheet, type ChoiceAsk } from '../components/Sheet';
import { SkeletonRow } from '../components/Skeleton';
import { VoiceBar } from '../components/VoiceBar';
import { useRights } from '../rights';
import { teamOptions } from '../queries';
import { ErrorView, Loading } from '../components/StateViews';
import { dayText, rowDate } from '../dates';
import { errorText } from '../errors';
import { dealStatusLabel, t } from '../i18n';
import { sourceName } from '../sourceLabel';
import { monthPeriod, PeriodPicker, type PeriodChoice } from '../components/FilterPicker';
import { CommissionCard } from '../components/CommissionCard';
import { CommissionMoney } from '../components/CommissionMoney';
import { MonthlyDealsChart } from '../components/MonthlyDealsChart';
import { DealCard } from '../components/DealCard';
import { DeveloperCommissionActions } from '../components/DeveloperCommissionActions';
import { enter, layout } from '../motion';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import { toast, toastError } from '../components/Toast';

const num = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('en-US'));
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const EMPTY_ROUTE = { params: {} };
const useSafeRoute = typeof useRoute === 'function' ? useRoute : () => EMPTY_ROUTE;

function Gate<T>({ q, children }: { q: { isPending: boolean; isError: boolean; error: unknown; data?: T; refetch: () => Promise<unknown> }; children: (d: T) => React.ReactElement }) {
  const lang = currentLang();
  if (q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  return children(q.data);
}

/** A deal's status in the screen's language (the server sends the English key). */
export { dealStatusLabel };

const cairoFilterDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' });
function dealFilterDate(value?: string, end = false): string {
  if (!value || !value.includes('T')) return value ?? '';
  const instant = Date.parse(value);
  if (Number.isNaN(instant)) return value;
  return cairoFilterDate.format(new Date(end ? instant - 1 : instant));
}

/** Deals: the monthly totals and the list; whoever may edit a deal can change its status. */
export function DealsScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const ar = lang === 'ar';
  const qc = useQueryClient();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const route = useSafeRoute() as RouteProp<RootStackParams, 'Deals'>;
  const [showMoneyOverview, setShowMoneyOverview] = useState(Boolean(route.params?.showMoneyOverview));
  useEffect(() => {
    if (route.params?.showMoneyOverview) setShowMoneyOverview(true);
  }, [route.params?.showMoneyOverview]);
  const rights = useRights();
  const broker = useAuth(s => s.broker);
  const [fix, setFix] = useState<Record<string, string>>({});
  const [draftSold, setDraftSold] = useState<Record<string, string>>({});
  const [moneyRef, setMoneyRef] = useState<string | null>(null);
  useEffect(() => {
    if (route.params?.moneyRef) setMoneyRef(route.params.moneyRef);
  }, [route.params?.moneyRef]);
  const [status, setStatus] = useState('');
  const { from, to, brokerId, brokerRole, market, area, closedOnly, dealType, closingScope, bookedOnly, shareOnly, source } = route.params ?? {};
  const [filters, setFilters] = useState<DealsFilterOpts>(() => ({
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(brokerId ? { brokerId } : {}),
    ...(brokerRole ? { brokerRole } : {}),
    ...(market ? { market } : {}),
    ...(area ? { area } : {}),
    ...(source ? { source } : {}),
    ...(closedOnly ? { closedOnly } : {}),
    ...(dealType ? { dealType } : {}),
    ...(closingScope ? { closingScope } : {}),
    ...(bookedOnly ? { bookedOnly } : {}),
    ...(shareOnly ? { shareOnly } : {}),
  }));
  useEffect(() => {
    setFilters({
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
      ...(brokerId ? { brokerId } : {}),
      ...(brokerRole ? { brokerRole } : {}),
      ...(market ? { market } : {}),
      ...(area ? { area } : {}),
      ...(source ? { source } : {}),
    ...(closedOnly ? { closedOnly } : {}),
      ...(dealType ? { dealType } : {}),
      ...(closingScope ? { closingScope } : {}),
      ...(bookedOnly ? { bookedOnly } : {}),
      ...(shareOnly ? { shareOnly } : {}),
    });
    setStatus('');
  }, [from, to, brokerId, brokerRole, market, area, source, closedOnly, dealType, closingScope, bookedOnly, shareOnly]);
  const hasFilters = Boolean(filters.shareOnly || filters.bookedOnly || filters.closingScope || filters.dealType || filters.closedOnly || filters.from || filters.to || filters.brokerId || filters.market || filters.area || filters.source);
  const queryKey = hasFilters ? ['deals', status, filters] : ['deals', status];
  const q = useInfiniteQuery({
    queryKey,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => (hasFilters ? api.deals(status || undefined, pageParam, { ...filters, summary: true }) : api.deals(status || undefined, pageParam)),
    getNextPageParam: (lastPage, _pages, lastPageParam) => (lastPage.more ? lastPageParam + 1 : undefined),
  });
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  // The server reads D-0001, not the bare number the list carries.
  const dealRef = (r: unknown) => (str(r).startsWith('D-') ? str(r) : `D-${str(r).padStart(4, '0')}`);
  const { guard, sheet: warningSheet } = useConfirmWarning(lang);
  const setDeal = async (ref: string, next: string, version: unknown) => {
    try {
      await guard(dealRef(ref), dealStatusLabel(next, ar), async (yes) => {
      await api.dealStatus(dealRef(ref), next, Number(version), { confirm: true, ...yes });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['deals'] }),
        qc.invalidateQueries({ queryKey: ['today'] }),
        qc.invalidateQueries({ queryKey: ['leads'] }),
        qc.invalidateQueries({ queryKey: ['lead'] }),
        qc.invalidateQueries({ queryKey: ['units'] }),
        qc.invalidateQueries({ queryKey: ['unit'] }),
        qc.invalidateQueries({ queryKey: ['deal-money'] }),
        qc.invalidateQueries({ queryKey: ['deal-money-summary'] }),
        qc.invalidateQueries({ queryKey: ['commissions'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      });
    } catch (e) { toast(errorText(e, lang), true); }
  };
  // Cancelling and moving back are never one tap: the server also wants an explicit yes for a move back.
  const askMove = (x: Record<string, unknown>, next: string) => {
    const order = ['pending', 'signed', 'paid'];
    const back = order.includes(next) && order.includes(str(x.status)) && order.indexOf(next) < order.indexOf(str(x.status));
    if (next !== 'cancelled' && !back) { setDeal(str(x.ref), next, x.version); return; }
    setAsk({ title: t(lang, next === 'cancelled' ? 'dealCancelAsk' : 'dealMoveBackAsk'), actions: [{ label: dealStatusLabel(next, ar), variant: next === 'cancelled' ? 'danger' : 'primary', onPress: () => { setDeal(str(x.ref), next, x.version); } }] });
  };
  if (q.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  const firstPage = q.data?.pages[0];
  if (!firstPage) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const items = q.data!.pages.flatMap((p) => p.items);
  const dealSummary = firstPage.dealSummary;
  const commission = firstPage.commissionFigure;
  const commissionValue = commission && commissionDisplay(commission);
  const commissionLabel = filters.shareOnly || dealSummary?.commissionBasis === 'broker_share' ? 'dlBrokerShare'
    : commission ? 'dlBookedCommission' : 'dlRecorded';
  const recordedCommission = dealSummary?.commissionBasis === 'broker_share' && dealSummary.brokerShareTotal != null
    ? dealSummary.brokerShareTotal : dealSummary?.commissionTotal;
  return (
    <Screen>
      <FlashList
      testID="deals-list"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.listPad}
      keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
      data={items}
      keyExtractor={(x, i) => str(x.ref ?? i)}
      onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage(); }}
      onEndReachedThreshold={0.6}
      ListEmptyComponent={<Text testID="deals-empty" style={{ color: colors.muted, padding: spacing.lg }}>{t(lang, 'dlEmptyList')}</Text>}
      ListHeaderComponent={(
        <View style={styles.head}>
          <Section testID="sec-new-deal" title={t(lang, 'newDeal')}><DealForm /></Section>
          {showMoneyOverview ? <MoneyOverview /> : <Button variant="secondary" label={t(lang, 'moneyThisMonth')} onPress={() => setShowMoneyOverview(true)} />}
          {hasFilters ? (
            <View style={styles.wrapRow}>
              {(filters.from || filters.to) ? (
                <Chip appearance="filter" selected={false} testID="deals-filter-window" label={`${t(lang, 'dlWindow')}: ${dayText(lang, dealFilterDate(filters.from))} → ${dayText(lang, dealFilterDate(filters.to, true))} ×`} onPress={() => setFilters((f) => ({ ...f, from: undefined, to: undefined }))} />
              ) : null}
              {filters.market ? (
                <Chip appearance="filter" selected={false} testID="deals-filter-market" label={`${t(lang, 'dlMarket')}: ${t(lang, filters.market === 'primary' ? 'dlPrimaryMarket' : filters.market === 'resale' ? 'dlResale' : 'dlUnknownMarket')} ×`} onPress={() => setFilters((f) => ({ ...f, market: undefined }))} />
              ) : null}
              {filters.area ? (
                <Chip appearance="filter" selected={false} testID="deals-filter-area" label={`${t(lang, 'dlArea')}: ${filters.area} ×`} onPress={() => setFilters((f) => ({ ...f, area: undefined }))} />
              ) : null}
              {filters.source ? (
                <Chip appearance="filter" selected={false} testID="deals-filter-source" label={`${t(lang, 'filterSource')}: ${sourceName(filters.source, lang)} ×`} onPress={() => setFilters((f) => ({ ...f, source: undefined }))} />
              ) : null}
              {filters.closedOnly ? (
                <Chip appearance="filter" selected={false} testID="deals-filter-closed" label={`${t(lang, 'dlCountedOnly')} ×`} onPress={() => setFilters((f) => ({ ...f, closedOnly: undefined }))} />
              ) : null}
              {filters.brokerId ? (
                <Chip appearance="filter" selected={false} testID="deals-filter-broker" label={`${filters.brokerRole === 'participant' ? t(lang, 'dlInvolved') : t(lang, 'dlCloser')} ×`} onPress={() => setFilters((f) => ({ ...f, brokerId: undefined, brokerRole: undefined }))} />
              ) : null}
            </View>
          ) : null}
          {dealSummary ? (
            <Card style={styles.dealCard} testID="deals-summary-banner">
              <View style={styles.dealHeading}>
                <Text accessibilityRole="header" weight="bold" style={{ color: colors.text }}>{t(lang, commissionLabel)}</Text>
                <UrgencyBadge label={`${num(dealSummary.deals)} ${t(lang, 'dlDeals')}`} />
              </View>
              <Text variant="title" weight="bold" style={{ color: colors.text }}>
                {ltr(commissionValue ?? (recordedCommission == null ? '—' : `${num(recordedCommission)} EGP`))}
              </Text>
              {commission?.missing.length ? <Text variant="caption" style={{ color: colors.warnInk }}>{t(lang, 'hxPartialFx')}</Text> : null}
              {commission ? <CommissionCurrencies figure={commission} lang={lang} color={colors.muted} /> : null}
              {commission?.collections && Object.values(commission.collections).some((figure) => figure.original.length) ? (
                <View style={[styles.summaryBreakdown, { borderColor: colors.border }]}>
                  <CommissionCollections collections={commission.collections} lang={lang} color={colors.text} />
                </View>
              ) : null}
              {filters.brokerId || filters.shareOnly ? (
                <Text variant="caption" style={{ color: colors.muted }}>
                  {filters.shareOnly || dealSummary.brokerRole === 'participant' ? t(lang, 'dlCloserOrSplit') : t(lang, 'dlClosingOnly')}
                </Text>
              ) : null}
              {dealSummary.unknownMarketCount > 0 || dealSummary.unknownAreaCount > 0 ? (
                <Text variant="caption" style={{ color: colors.muted }}>
                  {[dealSummary.unknownMarketCount > 0 ? `${dealSummary.unknownMarketCount} ${t(lang, 'dlUnknownMarket')}` : '', dealSummary.unknownAreaCount > 0 ? `${dealSummary.unknownAreaCount} ${t(lang, 'dlUnknownArea')}` : ''].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
            </Card>
          ) : null}
          <View style={styles.statusFilters}>
            <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'dlFilterKind')}</Text>
            <Chips<string> testID="deal-kind" value={filters.dealType === 'rent' ? 'rent' : filters.market ?? ''}
              onChange={(kind) => setFilters((f) => ({ ...f, market: kind === 'primary' || kind === 'resale' ? kind : undefined, dealType: kind === 'rent' ? 'rent' : kind === 'resale' ? 'sale' : undefined }))}
              options={[{ value: '', label: t(lang, 'dlAll') }, { value: 'primary', label: t(lang, 'dlPrimaryMarket') }, { value: 'resale', label: t(lang, 'dlResale') }, { value: 'rent', label: t(lang, 'rent') }]} />
          </View>
          <View style={styles.statusFilters}>
            <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'dlFilterStatus')}</Text>
            <Chips animateFilter testID="deal-status" value={status} onChange={(value) => setStatus(status === value ? '' : value)}
              options={[{ value: '', label: t(lang, 'dlAnyStatus') }, ...firstPage.statuses
                .filter((s) => !filters.closedOnly || s === 'signed' || s === 'paid') // only these can be counted
                .map((value) => ({ value, label: dealStatusLabel(value, ar) }))]} />
          </View>
          {firstPage.totals.length ? <View style={styles.cardGap}><MonthlyDealsChart totals={firstPage.totals} lang={lang} /></View> : null}
        </View>
      )}
      renderItem={({ item: x }) => {
        const allowed = Array.isArray(x.allowed) ? x.allowed as string[] : [];
        return (
        <View style={styles.dealItem}>
          <DealCard deal={x} lang={lang} date={dayText(lang, str(filters.closedOnly ? x.counted_at : x.closed_at))}
            shareView={Boolean(filters.shareOnly) || !rights.manager && !rights.agencyOwner}
            onMoney={closingScope !== 'team' && !rights.dataEntry && ['signed', 'paid'].includes(str(x.status))
              ? () => setMoneyRef(`D-${String(x.ref).padStart(4, '0')}`) : undefined}
            onLease={closingScope !== 'team' && str(x.deal_type) === 'rent' && x.status !== 'cancelled' && (rights.manager || rights.agencyOwner || x.closing_broker_id === broker?.id) && x.unit_code && !x.has_active_lease
              ? () => nav.navigate('Unit', { code: str(x.unit_code), lease: { ...(x.id ? { dealId: str(x.id) } : {}), tenantName: x.lead_ref ? `L-${String(x.lead_ref).padStart(4, '0')}` : str(x.client_name), startDate: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(str(x.closed_at))), rent: x.price === null || x.price === undefined ? '' : String(Math.round(Number(x.price))) } })
              : undefined}>
              {x.finance_draft && str(x.status) === 'pending' ? (
                <Section title={t(lang, 'dealSaveDraft')}>
                  {x.commission_pending ? (
                    <Field label={t(lang, 'dealCommission')} value={fix[str(x.ref)] ?? ''} onChangeText={(value) => setFix({ ...fix, [str(x.ref)]: value })} />
                  ) : null}
                  {x.unit_code ? <Chips options={[
                    { value: '0', label: t(lang, 'dealKeepUnit') }, { value: '1', label: t(lang, x.deal_type === 'rent' ? 'dealMarkRented' : 'dealMarkSold') },
                  ]} value={draftSold[str(x.ref)] ?? '0'} onChange={(value) => setDraftSold({ ...draftSold, [str(x.ref)]: value })} /> : null}
                  <Button label={t(lang, 'dealConfirmSigned')} onPress={async () => {
                    try {
                      await guard([dealRef(x.ref), x.unit_code].filter(Boolean).join(' · '), t(lang, 'dealConfirmSigned'), async (yes) => {
                      await api.dealStatus(dealRef(x.ref), 'signed', Number(x.version), { commission: fix[str(x.ref)], markSold: draftSold[str(x.ref)] === '1', ...yes });
                      await Promise.all([
                        qc.invalidateQueries({ queryKey: ['deals'] }),
                        qc.invalidateQueries({ queryKey: ['today'] }),
                        qc.invalidateQueries({ queryKey: ['leads'] }),
                        qc.invalidateQueries({ queryKey: ['lead'] }),
                        qc.invalidateQueries({ queryKey: ['units'] }),
                        qc.invalidateQueries({ queryKey: ['unit'] }),
                        qc.invalidateQueries({ queryKey: ['deal-money'] }),
                        qc.invalidateQueries({ queryKey: ['deal-money-summary'] }),
                        qc.invalidateQueries({ queryKey: ['commissions'] }),
                        qc.invalidateQueries({ queryKey: ['dashboard'] }),
                      ]);
                      });
                    } catch (e) { toast(errorText(e, lang), true); }
                  }} />
                  <Button variant="quiet" label={t(lang, 'dealCancelBtn')} onPress={() => askMove(x, 'cancelled')} />
                </Section>
              ) : null}
              {!x.finance_draft && (rights.manager || rights.agencyOwner) ? (
                <Section testID={`sec-fix-${str(x.ref)}`} title={t(lang, 'correctDeal')}>
                  <Field label={t(lang, 'dealCommission')} value={fix[str(x.ref)] ?? ''} onChangeText={(v) => setFix({ ...fix, [str(x.ref)]: v })} />
                  <Field testID={`fix-buyer-${str(x.ref)}`} label={t(lang, 'dealBuyer')} value={fix[`${str(x.ref)}:buyer`] ?? ''} onChangeText={(v) => setFix({ ...fix, [`${str(x.ref)}:buyer`]: v })} />
                  <Field testID={`fix-seller-${str(x.ref)}`} label={t(lang, 'dealSeller')} value={fix[`${str(x.ref)}:seller`] ?? ''} onChangeText={(v) => setFix({ ...fix, [`${str(x.ref)}:seller`]: v })} />
                  <Button testID={`fix-${str(x.ref)}`} label={t(lang, 'save')} disabled={![str(x.ref), `${str(x.ref)}:buyer`, `${str(x.ref)}:seller`].some((k) => (fix[k] ?? '').trim())} onPress={async () => {
                    const buyer = (fix[`${str(x.ref)}:buyer`] ?? '').trim();
                    const seller = (fix[`${str(x.ref)}:seller`] ?? '').trim();
                    try {
                      await api.correctDeal(dealRef(x.ref), buyer || seller
                        ? { buyer_commission: buyer, seller_commission: seller, version: Number(x.version) }
                        : { commission: fix[str(x.ref)], version: Number(x.version) });
                      await Promise.all([qc.invalidateQueries({ queryKey: ['deals'] }), qc.invalidateQueries({ queryKey: ['deal-money'] }), qc.invalidateQueries({ queryKey: ['deal-money-summary'] })]);
                    } catch (e) { toast(errorText(e, lang), true); }
                  }} />
                </Section>
              ) : null}
              {!x.finance_draft && allowed.length ? <View style={styles.statusFilters}>
                <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{t(lang, 'dlChangeStatus')}</Text>
                <Chips value={str(x.status)} onChange={(s) => { askMove(x, s); }}
                  options={allowed.map((s) => ({ value: s, label: dealStatusLabel(s, ar, x.market !== 'primary') }))} />
              </View> : null}
          </DealCard>
        </View>
      ); }}
      ListFooterComponent={q.isFetchingNextPage ? <View style={styles.footer}><SkeletonRow /></View> : null}
    />
    {moneyRef ? <DealMoneySheet dealRef={moneyRef} onClose={() => { setMoneyRef(null); nav.setParams({ moneyRef: undefined } as never); }} onDeveloperCollections={() => {
      setMoneyRef(null);
      nav.navigate('Commissions', { kind: 'developers' });
    }} /> : null}
    <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="deal-status-sheet" />
      {warningSheet}
    </Screen>
  );
}

function MoneyOverview() {
  const lang = currentLang();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [own, setOwn] = useState<{ deals: string; commission: string } | null>(null);
  const [defaults, setDefaults] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState<'target' | 'defaults' | null>(null);
  const q = useQuery({ queryKey: ['deal-money-summary'], queryFn: () => api.dealMoneySummary() });
  const defaultsQuery = useQuery({ queryKey: ['deal-finance-defaults'], queryFn: () => api.dealFinanceDefaults() });
  if (q.isPending) return <Loading kind="lines" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} />;
  const { target, received, paid, scope, ownTarget, with_brokers } = q.data;
  const goal = (current: number, targetValue: number | null) => targetValue ? `${num(current)} / ${num(targetValue)}` : num(current);
  const label = scope === 'agency' ? t(lang, 'moneyAgencyPayouts') : t(lang, 'moneyPaidToYou');
  return (
    <SectionCard title={t(lang, 'moneyThisMonth')}>
      {Number(target.deals) || target.target_deals ? <Text>{t(lang, 'brokerMonthlyDeals')} · {goal(target.deals, target.target_deals)}</Text> : null}
      {Number(target.commission) || target.target_commission ? <Text>{t(lang, 'brokerMonthlyCredit')} · {goal(target.commission, target.target_commission)}</Text> : null}
      {own ? <>
        <Field label={t(lang, 'brokerMonthlyDeals')} value={own.deals} onChangeText={(deals) => setOwn({ ...own, deals })} keyboardType="number-pad" />
        <Field label={t(lang, 'brokerMonthlyCredit')} value={own.commission} onChangeText={(commission) => setOwn({ ...own, commission })} keyboardType="number-pad" />
        <Button label={t(lang, 'saveBrokerTarget')} loading={saving === 'target'} disabled={Boolean(saving)} onPress={async () => {
          setSaving('target');
          try {
            await api.setOwnMoneyTarget(own);
            setOwn(null);
            await Promise.all([q.refetch(), qc.invalidateQueries({ queryKey: ['today'] })]);
          } catch (error) { toast(errorText(error, lang), true); } finally { setSaving(null); }
        }} />
        <Button variant="quiet" label={t(lang, 'cancel')} disabled={Boolean(saving)} onPress={() => setOwn(null)} />
      </> : ownTarget ? <Button variant="secondary" label={t(lang, 'moneyPersonalTarget')} onPress={() => setOwn({
        deals: String(ownTarget.target_deals ?? ''), commission: String(ownTarget.target_commission ?? ''),
      })} /> : null}
      {defaults ? <>
        {([['resale', 'dlResale'], ['rental', 'rent'], ['developer', 'dlDeveloper'], ['defaultRate', 'brokerEarningsRate']] as const)
          .map(([field, label]) => <Field key={field} label={t(lang, label)} value={defaults[field] ?? ''}
            onChangeText={(value) => setDefaults({ ...defaults, [field]: value })} />)}
        <Button label={t(lang, 'save')} loading={saving === 'defaults'} disabled={Boolean(saving)} onPress={async () => {
          setSaving('defaults');
          try {
            await api.saveDealFinanceDefaults(defaults);
            setDefaults(null);
            await defaultsQuery.refetch();
          } catch (error) { toast(errorText(error, lang), true); } finally { setSaving(null); }
        }} />
        <Button variant="quiet" label={t(lang, 'cancel')} disabled={Boolean(saving)} onPress={() => setDefaults(null)} />
      </> : ownTarget && defaultsQuery.data ? <Button variant="secondary" label={t(lang, 'moneyCommissionDefaults')}
        onPress={() => setDefaults({ ...defaultsQuery.data.presets, defaultRate: defaultsQuery.data.defaultRate ?? '' })} /> : null}
      {([[received, t(lang, 'moneyAgencyCollections')], [paid, label],
        [with_brokers, t(lang, scope === 'agency' ? 'moneyHeldByBrokers' : 'moneyHeldByYou')]] as const).map(([figure, title]) => {
        if (!figure?.original.length) return null;
        const foreign = figure.original.some((amount) => !amount.endsWith(' EGP'));
        return (
          <View key={title} style={[styles.summaryBreakdown, styles.dealCard, { borderColor: colors.border }]}>
            <Text accessibilityRole="header" weight="bold">{title}</Text>
            {figure.original.map((amount) => {
              const currency = amount.split(' ').pop() ?? '';
              const rate = figure.egp.appliedRates?.[currency];
              const rows = figure.weekly.filter((row) => row.currency === currency);
              return <View key={currency} style={[styles.moneyBox, { backgroundColor: colors.cardSubtle }]}>
                <FinanceAmountRow label={currency} value={fmtHomeMoney(amount)} color={colors.text}
                  detail={rate && currency !== 'EGP' ? `1 ${currency} = ${rate} EGP`
                    : figure.egp.missing.includes(currency) ? t(lang, 'dlRateUnavailable') : undefined} />
                {rows.length ? <BarBreakdown num={num} card={{
                  kind: 'bar_breakdown', title: '',
                  rows: rows.map((row) => ({
                    key: String(row.week), label: `${t(lang, 'ixWeek')} ${row.week + 1}`,
                    count: Number(row.amount), valueLabel: lang === 'ar' ? fmtHomeMoney(`${row.amount} ${currency}`) : ltr(fmtHomeMoney(`${row.amount} ${currency}`)),
                  })),
                }} /> : null}
              </View>;
            })}
            {foreign ? <FinanceAmountRow
              label={t(lang, figure.egp.missing.length ? 'moneyEstimateIncomplete' : 'dlEgpEstimate')}
              value={figure.egp.missing.length === figure.original.length ? '—' : fmtHomeMoney(figure.egp.display)}
              color={colors.muted} /> : null}
          </View>
        );
      })}
    </SectionCard>
  );
}

/** Commissions: resale (from deals) or developer commissions with Claimable vs Overdue split and developer drill-through. */
export function CommissionsScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const rights = useRights();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const params = useRoute<RouteProp<RootStackParams, 'Commissions'>>().params;
  /** The money view is for the people who record money (the server checks again); it is where the page opens for them, as on the website. */
  const operator = Boolean(rights.recordMoney ?? (rights.manager || rights.agencyOwner));
  const [kind, setKind] = useState<'resale' | 'developers' | 'money'>(params?.kind ?? (operator ? 'money' : 'resale'));
  useEffect(() => {
    const title = operator ? t(lang, 'commissions') : rights.teamLead ? t(lang, 'teamCommissions') : t(lang, 'myCommissions');
    nav.setOptions?.({ title });
  }, [nav, lang, operator, rights.teamLead]);
  const [filter, setFilter] = useState<'all' | 'claimable' | 'overdue'>(params?.overdue ? 'overdue' : params?.claimable ? 'claimable' : 'all');
  const [developerId, setDeveloperId] = useState<string | undefined>(params?.developerId);
  const [developerName, setDeveloperName] = useState<string | undefined>(params?.developerName);
  const [period, setPeriod] = useState<'week' | 'month' | 'all'>('month');
  const [money, setMoney] = useState<{ ref: string; first?: Record<string, string> } | null>(null);
  const resaleOpts = period === 'month' ? undefined : { period };

  useEffect(() => {
    if (!params) return;
    if (params.kind) setKind(params.kind);
    if (params.overdue !== undefined || params.claimable !== undefined) setFilter(params.overdue ? 'overdue' : params.claimable ? 'claimable' : 'all');
    if (params.developerId !== undefined) setDeveloperId(params.developerId);
    if (params.developerName !== undefined) setDeveloperName(params.developerName);
  }, [params]);

  const statusArg = kind === 'developers' && filter === 'claimable' ? 'claimable' : undefined;
  const overdueArg = kind === 'developers' && filter === 'overdue';
  const devArg = kind === 'developers' ? developerId : undefined;
  const q = useInfiniteQuery({
    queryKey: ['commissions', kind, filter, devArg, params?.from, params?.to, params?.tracked, period], placeholderData: keepPreviousData,
    enabled: kind !== 'money',
    initialPageParam: 0,
    queryFn: ({ pageParam }) => kind === 'developers' || kind === 'money'
      ? api.commissions('developers', statusArg, pageParam, { developer: devArg, overdue: overdueArg, period: 'all', from: params?.from, to: params?.to, tracked: params?.tracked })
      : resaleOpts ? api.commissions('resale', statusArg, pageParam, resaleOpts) : api.commissions('resale', statusArg, pageParam),
    getNextPageParam: (lastPage, allPages, lastPageParam) => {
      const loaded = allPages.reduce((sum, p) => sum + p.items.length, 0);
      return lastPage.items.length > 0 && loaded < (lastPage.total ?? 0) ? lastPageParam + 1 : undefined;
    },
  });
  const kinds = (
    <Chips<'resale' | 'developers' | 'money'> testID="comm-kind" value={kind} onChange={(k) => { setKind(k); if (k !== 'developers') { setFilter('all'); setDeveloperId(undefined); setDeveloperName(undefined); } }}
      options={[...(operator ? [{ value: 'money' as const, label: t(lang, 'dlMoney') }] : []), { value: 'resale', label: t(lang, 'dlResale') }, { value: 'developers', label: t(lang, 'dlDevelopers') }]} />
  );
  if (kind === 'money') return (
    <>
      <ScrollView testID="commission-money" style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.listPad, styles.head]} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        {kinds}
        <CommissionMoney start={params} onMoney={rights.dataEntry ? undefined : (ref, first) => setMoney({ ref, first })}
          onUnit={(code) => nav.navigate('Unit', { code })} onDeveloper={() => setKind('developers')} />
      </ScrollView>
      {money ? <DealMoneySheet dealRef={money.ref} first={money.first} onClose={() => setMoney(null)} /> : null}
    </>
  );
  if (q.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  const d = q.data?.pages[0];
  if (!d) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const totals = d.totals;
  const devs = kind === 'developers' ? (d.byDeveloper ?? []) : [];
  const items = q.data!.pages.flatMap((p) => p.items);
  return (
    <>
    <FlashList
      testID="commissions-list"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.listPad}
      keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
      data={items}
      keyExtractor={(x, i) => str(x.id ?? i)}
      onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage(); }}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={(
        <View style={styles.head}>
          {kinds}
          {kind === 'developers' ? (
            <>
              <Chips<'all' | 'claimable' | 'overdue'> testID="comm-filter" value={filter} onChange={setFilter} options={[
                { value: 'all', label: t(lang, 'dlAll') },
                { value: 'claimable', label: t(lang, 'dlClaimable') },
                { value: 'overdue', label: t(lang, 'dlOverdue') },
              ]} />
              {totals ? (
                <SectionCard testID="comm-split-summary" title={t(lang, 'dlSplitTitle')}>
                  <View style={styles.kpiGrid}>
                    <KpiTile testID="comm-claimable" label={t(lang, 'dlClaimableNI')} value={`${num(totals.claimable ?? 0)} ${t(lang, 'egp')}`} hint={totals.claimableCount ? `${num(totals.claimableCount)} ${t(lang, 'dlDeals')}` : undefined} tone={Number(totals.claimable || 0) > 0 ? 'warn' : 'ok'} />
                    <KpiTile testID="comm-overdue" label={t(lang, 'dlOverdueAmt')} value={`${num(totals.overdueAmount ?? 0)} ${t(lang, 'egp')}`} hint={totals.overdue ? `${num(totals.overdue)} ${t(lang, 'dlOverdueCount')}` : undefined} tone={Number(totals.overdue || 0) > 0 ? 'critical' : 'ok'} />
                  </View>
                </SectionCard>
              ) : null}
              {developerId ? (
                <View style={styles.rowBetween}>
                  <UrgencyBadge testID="comm-active-dev" tone="neutral" label={`${t(lang, 'dlDeveloper')}: ${developerName || developerId.slice(0, 8)}`} />
                  <Button testID="comm-clear-dev" size="sm" variant="quiet" label={t(lang, 'dlAllDevs')} onPress={() => { setDeveloperId(undefined); setDeveloperName(undefined); }} />
                </View>
              ) : devs.length > 0 ? (
                <SectionCard testID="comm-by-developer" title={t(lang, 'dlByDev')}>
                  {devs.map((dev) => (
                    <PressableScale soft
                      key={dev.developerId}
                      testID={`comm-dev-${dev.developerId}`}
                      accessibilityRole="button"
                      onPress={() => { setDeveloperId(dev.developerId); setDeveloperName(dev.developerName); }}
                      style={[styles.devRow, { borderColor: colors.border }]}
                    >
                      <View style={styles.devCopy}>
                        <Text variant="body" weight="bold" style={{ color: colors.text }}>{dev.developerName}</Text>
                        <Text style={{ color: colors.muted }}>
                          {`${t(lang, 'dlClaimableShort')} ${num(dev.claimable)} · ${t(lang, 'dlOutstanding')} ${num(dev.outstanding)}`}
                        </Text>
                      </View>
                      <View style={styles.wrapRow}>
                        {dev.overdueCount > 0 ? <UrgencyBadge tone="critical" label={`${dev.overdueCount} ${t(lang, 'dlOverdueBadge')}`} /> : null}
                        {dev.claimable > 0 ? <UrgencyBadge tone="warn" label={t(lang, 'dlClaim')} /> : null}
                      </View>
                    </PressableScale>
                  ))}
                </SectionCard>
              ) : null}
            </>
          ) : null}
          {kind === 'resale' ? (
            <>
              <Chips<'week' | 'month' | 'all'> testID="comm-period" value={period} onChange={setPeriod}
                options={[{ value: 'week', label: t(lang, 'weekShort') }, { value: 'month', label: t(lang, 'monthShort') }, { value: 'all', label: t(lang, 'dlAll') }]} />
              {totals ? (
                <>
                  <View style={styles.kpiGrid}>
                    <KpiTile testID="comm-collected" label={t(lang, 'dlCashCollectedPeriod')} value={`${num(totals.collected ?? totals.amount ?? 0)} ${t(lang, 'egp')}`} tone="ok" />
                    <KpiTile testID="comm-expected" label={t(lang, 'dlCashOutstandingAll')} value={`${num(totals.outstandingAll ?? totals.expected ?? 0)} ${t(lang, 'egp')}`} tone="warn"
                      onPress={Number(totals.outstandingAll ?? totals.expected ?? 0) > 0 ? () => nav.navigate('Deals', {}) : undefined} />
                  </View>
                  {totals.appliedRates && Object.keys(totals.appliedRates).length > 0 ? (
                    <Text variant="caption" style={{ color: colors.muted }}>
                      {`${t(lang, 'dlEgpEstimate')} · ${Object.entries(totals.appliedRates).map(([cur, rate]) => `1 ${cur} = ${rate} EGP`).join(' · ')}`}
                    </Text>
                  ) : null}
                  {Number(totals.outstandingAll ?? totals.expected ?? 0) > 0 ? (
                    <Button variant="quiet" size="sm" label={t(lang, 'dlViewSigned')} onPress={() => nav.navigate('Deals', {})} />
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}
          <Text style={{ color: colors.muted }}>{`${d.total} ${t(lang, 'dlCommissionCount')}`}</Text>
        </View>
      )}
      renderItem={({ item: x, index: i }) => {
        const ref = x.deal_ref ?? x.ref;
        return (
          <Animated.View style={styles.item} entering={enter(Math.min(i, 8))} layout={layout}>
            <CommissionCard row={x} lang={lang} index={i} onOpen={ref && !rights.dataEntry ? () => setMoney({ ref: `D-${String(ref).padStart(4, '0')}` }) : undefined}>
              {kind === 'developers' && (rights.manager || rights.agencyOwner) && str(x.id) && x.version != null &&
                ['expected', 'claimable', 'claimed', 'partly_paid', 'paid'].includes(str(x.status)) ? (
                  <DeveloperCommissionActions status={str(x.status)} id={str(x.id)} version={Number(x.version)} expected={Number(x.expected_amount)} paid={Number(x.paid_amount ?? 0)} />
                ) : null}
            </CommissionCard>
          </Animated.View>
        );
      }}
      ListFooterComponent={q.isFetchingNextPage ? <View style={styles.footer}><SkeletonRow /></View> : null}
    />
    {money ? <DealMoneySheet dealRef={money.ref} onClose={() => setMoney(null)} /> : null}
    </>
  );
}

/** Lead sources for a month: leads, deals and commission per source. What was spent lives in Campaigns. */
export function SourcesScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  // An assistant answer opens the screen on the dates it counted.
  const params = useSafeRoute().params as { from?: string; to?: string } | undefined;
  const [period, setPeriod] = useState<PeriodChoice>(() => params?.from && params.to ? { days: 'custom', from: params.from, to: params.to } : monthPeriod(0));
  const q = useQuery({
    queryKey: ['sources', period], placeholderData: keepPreviousData,
    queryFn: () => api.sources(period),
  });
  return (
    <Gate q={q}>
      {(d) => {
        // The lists take the report's own instants, so they hold the same rows as the number tapped.
        const window = { from: d.since, to: d.until };
        return (
          <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}>
            <PeriodPicker testID="sources-period" value={period} onChange={setPeriod} />
            <Text testID="sources-cohort-note" style={{ color: colors.muted }}>
              {t(lang, 'dlNoteSigned')}
            </Text>
            {d.rows.filter((r) => r.leads || r.deals).map((r) => (
              <SectionCard key={r.source} testID={`source-${r.source}`} title={sourceName(r.source, lang)}>
                <View style={styles.kpiGrid}>
                  <KpiTile testID={`source-leads-${r.source}`} icon="leads" label={t(lang, 'dlSourceLeads')} value={num(r.leads)} keepZero
                    onPress={r.leads ? () => nav.navigate('LeadsList', { tab: 'all', source: r.source, period: { days: 'custom', ...window } }) : undefined} />
                  <KpiTile testID={`source-deals-${r.source}`} icon="deal" label={t(lang, 'dlSourceDeals')} value={num(r.deals)} keepZero
                    onPress={r.deals ? () => nav.navigate('Deals', { ...window, closedOnly: true, source: r.source }) : undefined} />
                </View>
                {r.deals ? <FinanceAmountRow label={t(lang, 'dlSourceCommission')} value={`${num(r.commission)} EGP`} color={colors.text} /> : null}
              </SectionCard>
            ))}
            {d.rows.some((r) => !r.leads && !r.deals) ? (
              <SectionCard testID="sources-empty" title={t(lang, 'dlSourceNone')}>
                <View style={styles.wrapRow}>
                  {d.rows.filter((r) => !r.leads && !r.deals).map((r) => <UrgencyBadge key={r.source} testID={`source-${r.source}`} label={sourceName(r.source, lang)} />)}
                </View>
              </SectionCard>
            ) : null}
          </ScrollView>
        );
      }}
    </Gate>
  );
}

/** Portal enquiries (Bayut, Dubizzle, Nawy): add the number to turn one into a lead. */
export function PortalScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['portal'], queryFn: () => api.portalEnquiries() });
  const team = useQuery(teamOptions());
  const [phones, setPhones] = useState<Record<string, string>>({});
  const [who, setWho] = useState<Record<string, string>>({});
  const brokers = [{ value: 'round_robin', label: t(lang, 'peRoundRobin') }, ...(team.data?.items ?? []).filter((m) => !m.away).map((m) => ({ value: m.id, label: m.me ? `${m.name} (${t(lang, 'me')})` : m.name }))];
  const assign = async (id: string) => {
    try {
      await api.assignEnquiry(id, { phone: phones[id] ?? '', ...(who[id] ? { brokerId: who[id] } : {}) });
      await Promise.all([qc.invalidateQueries({ queryKey: ['portal'] }), qc.invalidateQueries({ queryKey: ['leads'] })]);
    } catch (e) { toast(errorText(e, lang), true); }
  };
  return (
    <Gate q={q}>
      {(d) => (
        <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
          {d.items.length === 0 ? <Text style={{ color: colors.muted }}>{t(lang, 'dlNoEnquiries')}</Text> : null}
          {d.items.map((x) => (
            <Card variant="elevated" style={styles.cardGap} key={str(x.id)} testID={`enquiry-${str(x.id)}`}>
              <Text variant="body" weight="bold" style={{ color: colors.text }}>{str(x.name) || '—'} · {str(x.portal)}</Text>
              <Text style={{ color: colors.muted }}>{str(x.unit_code)} {str(x.status)}</Text>
              {str(x.status) === 'assigned' ? null : (
                <>
                  <PhoneField lang={lang} label={t(lang, 'pePhone')} required value={phones[str(x.id)] ?? ''} onChangeText={(v) => setPhones({ ...phones, [str(x.id)]: v })} testID={`enquiry-phone-${str(x.id)}`} />
                  <Text style={{ color: colors.muted }}>{t(lang, 'peBroker')}</Text>
                  <Chips<string> testID={`enquiry-broker-${str(x.id)}`} options={brokers} value={who[str(x.id)] ?? ''} onChange={(v) => setWho({ ...who, [str(x.id)]: v === who[str(x.id)] ? '' : v })} />
                  <Button testID={`enquiry-assign-${str(x.id)}`} variant="secondary" label={t(lang, 'dlMakeLead')} onPress={() => assign(str(x.id))} />
                </>
              )}
            </Card>
          ))}
        </ScrollView>
      )}
    </Gate>
  );
}

type LinkRowData = Record<string, unknown>;
const whenText = (v: unknown, lang: Lang) => (v ? rowDate(lang, String(v)) : '');

/** Every counted open of one link: date and time, device class, and which phone when more than one opened it. */
function LinkOpensSheet({ hash, title, lang, onClose }: { hash: string; title: string; lang: Lang; onClose: () => void }) {
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ['linkOpens', hash], queryFn: () => api.linkOpens(hash) });
  const opens = q.data?.opens ?? [];
  const many = new Set(opens.map((o) => o.visitor)).size > 1;
  return (
    <Sheet visible title={title} onClose={onClose} testID="link-opens">
      <Text weight="bold" style={{ color: colors.text }}>{t(lang, 'dlEveryOpen')}</Text>
      {q.isPending ? <SkeletonRow /> : null}
      {q.isError ? <Button variant="quiet" label={t(lang, 'retry')} onPress={() => q.refetch()} /> : null}
      {q.data && !opens.length ? <Text style={{ color: colors.muted }}>{t(lang, 'dlOpensNone')}</Text> : null}
      <ScrollView style={styles.opens}>
        {opens.map((o, i) => (
          <View key={`${o.at}-${i}`} testID="link-open" style={[styles.devRow, { borderColor: colors.border }]}>
            <Text style={{ color: colors.text }}>{rowDate(lang, o.at)}</Text>
            <Text style={{ color: colors.muted }}>{t(lang, `dev_${o.device}` as Parameters<typeof t>[1])}{many ? ` · ${t(lang, 'dlDeviceN').replace('{n}', String(o.visitor))}` : ''}</Text>
          </View>
        ))}
      </ScrollView>
      <Button variant="quiet" label={t(lang, 'closePanel')} onPress={onClose} />
    </Sheet>
  );
}

const LinkItem = memo(function LinkItemView({ x, lang, index }: { x: LinkRowData; lang: Lang; index: number }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const queries = useQueryClient();
  const stop = () => setAsk({ title: t(lang, 'dlStopAsk'), actions: [{ label: t(lang, 'dlStop'), variant: 'danger', testID: 'link-stop-confirm', onPress: () => { api.revokeLink(str(x.token_hash)).then(() => { toast(t(lang, 'dlStopped')); return queries.invalidateQueries({ queryKey: ['openedLinks'] }); }).catch((e) => toastError(errorText(e, lang))); } }] });
  const lead = x.lead as { name?: string | null; ref?: string | null; phone?: string | null } | null;
  const canOpen = Number(x.open_count) > 0 && Boolean(x.token_hash);
  return (
    <Animated.View style={styles.item} entering={enter(Math.min(index, 8))} layout={layout}>
      {open ? <LinkOpensSheet hash={str(x.token_hash)} title={str(x.unit_code)} lang={lang} onClose={() => setOpen(false)} /> : null}
      <PressableScale soft disabled={!canOpen} accessibilityRole={canOpen ? 'button' : undefined} accessibilityHint={canOpen ? t(lang, 'dlEveryOpen') : undefined} onPress={() => setOpen(true)}>
      <Card variant="elevated" style={styles.cardGap} testID="link-row">
        <View style={styles.rowBetween}>
          <Text weight="bold" style={[styles.flex1, { color: colors.primaryInk }]}>{str(x.unit_code)}{x.compound ? ` · ${str(x.compound)}` : ''}</Text>
          <Text weight="bold" style={{ color: Number(x.open_count) ? colors.accentInk : colors.muted }}>{Number(x.open_count) ? `${t(lang, 'dlOpens').replace('{n}', num(x.open_count))} · ${num(x.devices)} ${t(lang, 'dlDevices')}` : t(lang, 'dlNotOpened')}</Text>
        </View>
        <Text style={{ color: colors.text }}>{[lead?.name || lead?.ref, (str(x.recipient_phone) || lead?.phone) ? ltr(str(x.recipient_phone) || lead?.phone || '') : ''].filter(Boolean).join(' · ') || t(lang, 'dlNoClient')}</Text>
        <Text style={{ color: colors.muted }}>{t(lang, 'dlSent')} {whenText(x.created_at, lang)}{x.sent_by ? ` · ${str(x.sent_by)}` : ''}</Text>
        {x.last_opened_at ? <Text style={{ color: colors.muted }}>{t(lang, 'dlLastOpened')} {whenText(x.last_opened_at, lang)}</Text> : null}
        {canOpen ? <Text style={{ color: colors.primaryInk }}>{t(lang, 'dlEveryOpen')} ›</Text> : null}
      </Card>
      </PressableScale>
      {x.token_hash ? <Button testID="link-stop" variant="quiet" label={t(lang, 'dlStop')} onPress={stop} /> : null}
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="link-stop-sheet" />
    </Animated.View>
  );
});

/** Links sent to clients: when, to whom, by whom, how often opened. Last 7 days first; filters and "load more" keep it short as it grows. */
export function LinksScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const picked = useRoute<RouteProp<RootStackParams, 'Links'>>().params;
  const [days, setDays] = useState(picked?.days ? String(picked.days) : picked?.leadRef ? 'all' : '7');
  const [status, setStatus] = useState(picked?.opened ? 'opened' : 'all');
  const [text, setText] = useState(picked?.search ?? '');
  const [search, setSearch] = useState(picked?.search ?? '');
  const list = useInfiniteQuery({
    queryKey: ['openedLinks', days, status, search, picked?.leadRef],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.openedLinks(status === 'all' ? undefined : status, pageParam, search || undefined, days === 'all' ? undefined : Number(days), picked?.leadRef),
    getNextPageParam: (last) => (last.page + 1 < last.pages ? last.page + 1 : undefined),
    placeholderData: (prev) => prev,
  });
  const rows = useMemo(() => list.data?.pages.flatMap((p) => p.rows) ?? [], [list.data]);
  const total = list.data?.pages[0]?.total ?? 0;
  const renderItem = useCallback(({ item, index }: { item: LinkRowData; index: number }) => <LinkItem x={item} lang={lang} index={index} />, [lang]);
  return (
    <FlashList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.listPad}
      keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
      data={rows}
      keyExtractor={(x, i) => str(x.token_hash ?? i)}
      renderItem={renderItem}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={(
        <View style={styles.head}>
          {picked?.leadRef ? <Text style={{ color: colors.text }}>{[picked.leadLabel, picked.leadRef].filter(Boolean).join(' · ')}</Text> : null}
          <Chips animateFilter testID="links-days" value={days} options={[{ value: '7', label: t(lang, 'dlLast7') }, { value: '30', label: t(lang, 'dlLast30') }, { value: 'all', label: t(lang, 'dlAll') }]} onChange={setDays} />
          <Chips animateFilter testID="links-status" value={status} options={[{ value: 'all', label: t(lang, 'dlAnyStatus') }, { value: 'opened', label: t(lang, 'dlOpened') }, { value: 'never', label: t(lang, 'dlNever') }, { value: 'repeat', label: t(lang, 'dlRepeat') }]} onChange={setStatus} />
          <VoiceBar id="links-search" label={t(lang, 'dlSearchLabel')} placeholder={t(lang, 'dlSearchLabel')} value={text} onChangeText={(v) => { setText(v); if (!v.trim()) setSearch(''); }} onSubmit={() => setSearch(text.trim())} onError={toastError} busy={list.isFetching && !list.isFetchingNextPage && Boolean(search)} compact />
          {!list.isPending && !list.isError ? <Text style={{ color: colors.muted }}>{total} {t(lang, total === 1 ? 'dlLinkOne' : 'dlLinks')}</Text> : null}
        </View>
      )}
      ListEmptyComponent={list.isPending ? <Loading kind="rows" label={t(lang, 'loading')} /> : list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} /> : <Text style={{ color: colors.muted }}>{t(lang, 'dlNoLinks')}</Text>}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => { list.refetch().catch(() => {}); }}
      ListFooterComponent={list.isFetchingNextPage ? <View style={styles.footer}><SkeletonRow /></View> : list.isFetchNextPageError ? <View style={styles.footer}><Text style={{ color: colors.muted }}>{t(lang, 'dlLoadMoreFail')}</Text><Button testID="links-more-retry" variant="quiet" label={t(lang, 'retry')} onPress={() => { list.fetchNextPage().catch(() => {}); }} /></View> : null}
    />
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md },
  listPad: { padding: spacing.lg },
  item: { marginBottom: spacing.md },
  head: { gap: spacing.md, marginBottom: spacing.md },
  footer: { padding: spacing.lg },
  cardGap: { gap: spacing.xs },
  flex1: { flex: 1 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  statusFilters: { gap: spacing.xs },
  dealItem: { marginBottom: spacing.xl },
  dealCard: { gap: spacing.md },
  dealHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  moneyBox: { padding: spacing.md, borderRadius: 8, gap: spacing.xs },
  summaryBreakdown: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  devRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  devCopy: { flex: 1, gap: spacing.xs },
  opens: { maxHeight: 360 },
});

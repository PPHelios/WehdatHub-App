import { Screen } from '../components/Screen';
import { useConfirmWarning } from '../components/useConfirmWarning';
import React, { useEffect, useState } from 'react';
import { ltr } from '@wehdathub/shared';
import type { DealsFilterOpts } from '@wehdathub/shared';
import { ScrollView, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useNavigation, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { Chip } from '../components/Chip';
import { DealForm } from '../components/DealForm';
import { DealMoneySheet } from '../components/DealMoneySheet';
import { CommissionCollections, CommissionCurrencies, commissionDisplay, FinanceAmountRow } from '../components/FinanceHighlights';
import { Field } from '../components/Field';
import { PhoneField } from '../components/PhoneField';
import { Pill } from '../components/Pill';
import { Section } from '../components/Section';
import { KpiTile, SectionCard, UrgencyBadge } from '../components/SectionCard';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { SkeletonRow } from '../components/Skeleton';
import { isSoloWorkspace, useRights, useRightsState } from '../rights';
import { isSoloAccount } from '../soloAccount';
import { teamOptions } from '../queries';
import { ErrorView, Loading } from '../components/StateViews';
import { dayText } from '../dates';
import { errorText } from '../errors';
import { dealStatusLabel, t } from '../i18n';
import { sourceName } from '../sourceLabel';
import { monthPeriod, PeriodPicker, type PeriodChoice } from '../components/FilterPicker';
import { MonthlyDealsChart } from '../components/MonthlyDealsChart';
import { DealCard } from '../components/DealCard';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import { toast } from '../components/Toast';
import { num, str, useSafeRoute, Gate } from './Deals.shared';
import { MoneyOverview } from './CommissionsScreen';
import { styles } from './Deals.styles';

export { CommissionsScreen } from './CommissionsScreen';
export { LinksScreen } from './LinksScreen';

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
  const solo = isSoloAccount();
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
            solo={solo}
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
  const { workspace } = useRightsState();
  const isSolo = isSoloWorkspace(workspace);
  const q = useQuery({ queryKey: ['portal'], queryFn: () => api.portalEnquiries() });
  const team = useQuery({ ...teamOptions(), enabled: !isSolo });
  const [phones, setPhones] = useState<Record<string, string>>({});
  const [who, setWho] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'pending' | 'converted'>('pending');
  const brokers = [{ value: 'round_robin', label: t(lang, 'peRoundRobin') }, ...(team.data?.items ?? []).filter((m) => !m.away).map((m) => ({ value: m.id, label: m.me ? `${m.name} (${t(lang, 'me')})` : m.name }))];
  const assign = async (id: string) => {
    setSavingId(id);
    try {
      await api.assignEnquiry(id, { phone: phones[id] ?? '', ...(who[id] ? { brokerId: who[id] } : {}) });
      await Promise.all([qc.invalidateQueries({ queryKey: ['portal'] }), qc.invalidateQueries({ queryKey: ['leads'] })]);
      toast(t(lang, 'peSavedLead'));
    } catch (e) { toast(errorText(e, lang), true); }
    finally { setSavingId(null); }
  };
  return (
    <Gate q={q}>
      {(d) => {
        const pendingItems = d.items.filter((x) => str(x.status) !== 'assigned');
        const convertedItems = d.items.filter((x) => str(x.status) === 'assigned');
        const visibleItems = filter === 'pending' ? pendingItems : convertedItems;
        return (
        <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'portalIntro')}</Text>
          {d.items.length > 0 ? (
            <Chips<'pending' | 'converted'>
              testID="portal-filter"
              options={[
                { value: 'pending', label: `${t(lang, 'portalFilterPending')} (${pendingItems.length})` },
                { value: 'converted', label: `${t(lang, 'portalFilterConverted')} (${convertedItems.length})` },
              ]}
              value={filter}
              onChange={setFilter}
            />
          ) : null}
          {d.items.length === 0 ? <Text style={{ color: colors.muted }}>{t(lang, 'dlNoEnquiries')}</Text> : null}
          {d.items.length > 0 && visibleItems.length === 0 ? <Text style={{ color: colors.muted }}>{filter === 'pending' ? t(lang, 'portalEmptyPending') : t(lang, 'portalEmptyConverted')}</Text> : null}
          {visibleItems.map((x) => {
            const id = str(x.id);
            const clientName = str(x.client_name) || str(x.name);
            const portal = str(x.portal);
            const title = clientName ? `${clientName} · ${portal}` : portal || '—';
            const assigned = str(x.status) === 'assigned';
            const createdAt = str(x.created_at);
            const dateLabel = createdAt && !Number.isNaN(Date.parse(createdAt)) ? dayText(lang, createdAt) : '';
            const meta = [str(x.unit_code), dateLabel].filter(Boolean).join(' · ');
            const rawRef = x.lead_ref;
            const leadRef = typeof rawRef === 'number' ? `L-${String(rawRef).padStart(4, '0')}` : str(rawRef);
            const doneNote = [leadRef, !isSolo ? str(x.assignee_name) : '', x.merged ? t(lang, 'portalMergedNote') : ''].filter(Boolean).join(' · ');
            return (
              <Card variant="elevated" style={styles.cardGap} key={id} testID={`enquiry-${id}`}>
                <View style={styles.rowBetween}>
                  <Text variant="body" weight="bold" style={[styles.flex1, { color: colors.text }]}>{title}</Text>
                  <Pill tone={assigned ? 'ok' : 'warn'} label={assigned ? t(lang, 'portalStatusAssigned') : t(lang, 'portalStatusNew')} />
                </View>
                {meta ? <Text variant="caption" style={{ color: colors.muted }}>{meta}</Text> : null}
                {assigned ? (
                  doneNote ? <Text testID={`enquiry-done-${id}`} variant="caption" style={{ color: colors.muted }}>{doneNote}</Text> : null
                ) : (
                  <>
                    <PhoneField lang={lang} label={t(lang, 'pePhone')} required value={phones[id] ?? ''} onChangeText={(v) => setPhones({ ...phones, [id]: v })} testID={`enquiry-phone-${id}`} />
                    {!isSolo ? (
                      <>
                        <Text style={{ color: colors.muted }}>{t(lang, 'peBroker')}</Text>
                        <Chips<string> testID={`enquiry-broker-${id}`} options={brokers} value={who[id] ?? ''} onChange={(v) => setWho({ ...who, [id]: v === who[id] ? '' : v })} />
                      </>
                    ) : null}
                    <Button testID={`enquiry-assign-${id}`} variant="secondary" label={t(lang, 'dlMakeLead')} loading={savingId === id} disabled={savingId !== null} onPress={() => assign(id)} />
                  </>
                )}
              </Card>
            );
          })}
        </ScrollView>
        );
      }}
    </Gate>
  );
}

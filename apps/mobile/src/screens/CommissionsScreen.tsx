// Split out of DealsScreens: same code, smaller files.
import { PressableScale } from '../components/PressableScale';
import React, { useEffect, useState } from 'react';
import { ltr } from '@wehdathub/shared';
import { ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { DealMoneySheet } from '../components/DealMoneySheet';
import { FinanceAmountRow, fmtHomeMoney } from '../components/FinanceHighlights';
import { BarBreakdown } from '../components/charts/BarBreakdown';
import { Field } from '../components/Field';
import { KpiTile, SectionCard, UrgencyBadge } from '../components/SectionCard';
import { SkeletonRow } from '../components/Skeleton';
import { useRights } from '../rights';
import { isSoloAccount } from '../soloAccount';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import { CommissionCard } from '../components/CommissionCard';
import { CommissionMoney } from '../components/CommissionMoney';
import { DeveloperCommissionActions } from '../components/DeveloperCommissionActions';
import { enter, layout } from '../motion';
import { plain, readPrice, withCommas } from '../readback';
import type { RootStackParams } from '../navigation';
import { useTheme } from '../theme';
import { toast } from '../components/Toast';
import { num, str } from './Deals.shared';
import { styles } from './Deals.styles';

export function MoneyOverview() {
  const lang = currentLang();
  const solo = isSoloAccount();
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
        <Field label={t(lang, 'brokerMonthlyCredit')} value={withCommas(own.commission)} onChangeText={(commission) => setOwn({ ...own, commission: plain(commission) })} hint={readPrice(own.commission, lang)} keyboardType="number-pad" />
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
        {([['resale', 'dlResale'], ['rental', 'rent'], ['developer', 'dlDeveloper'], ...(solo ? [] : [['defaultRate', 'brokerEarningsRate'] as const])] as const)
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
        ...(solo ? [] : [[with_brokers, t(lang, scope === 'agency' ? 'moneyHeldByBrokers' : 'moneyHeldByYou')] as const])] as const).map(([figure, title]) => {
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

import React, { useEffect, useRef, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText as Text } from '../components/AppText';
import NetInfo from '@react-native-community/netinfo';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { formatEgp, ltr, type CommissionView, type Lang } from '@wehdathub/shared';
import type { RootStackParams } from '../navigation';
import { api } from '../api';
import { currentLang } from '../auth';
import { isSoloAccount } from '../soloAccount';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { HeroMetricCard, VerticalBarChart } from '../components/Charts';
import { SmartAttentionCard } from '../components/SmartAttentionCard';
import { ColdCallOutputCards } from '../components/ColdCallOutputs';
import { FinanceHighlights } from '../components/FinanceHighlights';
import { AdsCard, MonthsCard, TeamsCard } from '../components/CommissionGrowth';
import { CommissionNumbers, noRateText } from '../components/CommissionNumbers';
import { StatusBanner } from '../components/StatusBanner';
import { PerformanceGrid } from '../components/PerformanceGrid';
import { MonthlyTargetCard } from '../components/MonthlyTargetCard';
import { LeadStageBreakdown } from '../components/LeadStageBreakdown';
import { Chips } from '../components/Chips';
import { CopyButton } from '../components/CopyButton';
import { Field } from '../components/Field';
import { HubTabs, type HubTabItem } from '../components/HubTabs';
import { FilterPicker, PeriodPicker, type PeriodChoice } from '../components/FilterPicker';
import { Icon } from '../components/Icon';
import { ScreenHeader } from '../components/ScreenHeader';
import { KpiTile, Legend, MetricStrip, SectionCard, StatusLine, UrgencyBadge } from '../components/SectionCard';
import { StatRow } from '../components/StatRow';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { stageLabel, t } from '../i18n';
import { APP_BUILD, APP_VERSION } from '../config';
import { usageTrail } from '../usage';
import { sourceLabel } from '../sourceLabel';
import { spacing, useTheme } from '../theme';
import { toastError } from '../components/Toast';

const num = (n: number) => Number(n).toLocaleString('en-US');
/** Big money fits a tile: 1,077,500 -> "1.08M" / "1.08 مليون". Under a million stays exact. */
const shortNum = (n: number, lang: Lang) => Math.abs(n) < 1e6 ? num(n) : `${+(n / 1e6).toFixed(2)}${lang === 'ar' ? ' ' : ''}${t(lang, 'ixMillion')}`;
const cairoYmd = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

function formatMinutes(m: number | null | undefined, lang: Lang): string {
  if (m === null || m === undefined) return '—';
  if (m < 60) return `${num(m)} ${t(lang, 'ixMin')}`;
  if (m < 48 * 60) return `${num(Math.round(m / 60))} ${t(lang, 'ixHour')}`;
  return `${num(Math.round(m / 1440))} ${t(lang, 'ixDay')}`;
}

const REASON_KEYS = { price: 'wlrPrice', location: 'wlrLocation', elsewhere: 'wlrElsewhere', financing: 'wlrFinancing', not_serious: 'wlrNotSerious', no_answer: 'wlrNoAnswer', other: 'wlrOther' } as const;
/** The server sends a code ("not_serious"); show its words, or the code itself when it is a new one. */
export const reasonLabel = (lang: Lang, key: string) => (key in REASON_KEYS ? t(lang, REASON_KEYS[key as keyof typeof REASON_KEYS]) : key.replace(/_/g, ' '));

export type DashboardTab = 'overview' | 'pipeline' | 'team' | 'money';

/** The agency dashboard for managers, in three tabs: overview (now and this period), pipeline (stages, money, weekly), team (discipline and leaderboard). */
export function DashboardScreen({ embedded = false, ranking = false }: { embedded?: boolean; ranking?: boolean } = {}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const initialRange = useRoute().params as RootStackParams['Dashboard'];
  const [period, setPeriod] = useState<PeriodChoice>(initialRange?.from && initialRange.to ? { days: 'custom', from: initialRange.from, to: initialRange.to } : { days: '30' });
  const [tab, setTab] = useState<DashboardTab>(initialRange?.tab ?? 'overview');
  const [metric, setMetric] = useState<'deals' | 'commission' | 'leads' | 'responseMin' | 'updates'>('deals');
  const [scope, setScope] = useState(initialRange?.scope ?? '');
  const { from: linkedFrom, to: linkedTo, tab: linkedTab, scope: linkedScope } = initialRange ?? {};
  useEffect(() => {
    if (linkedFrom && linkedTo) setPeriod({ days: 'custom', from: linkedFrom, to: linkedTo });
    if (linkedTab) setTab(linkedTab);
    setScope(linkedScope ?? '');
  }, [linkedFrom, linkedTo, linkedTab, linkedScope]);
  // Leaderboard filter: a discipline status or 'telegram-off' (set from the update-discipline tiles too).
  const [show, setShow] = useState('');
  const scroller = useRef<ScrollViewInstance>(null);
  const boardY = useRef(0);
  const pendingBoardScroll = useRef(false);
  // A discipline tile opens the team tab; the scroll to the leaderboard waits for its layout when the tab was not open.
  const showOnBoard = (value: string) => {
    setShow(value);
    if (tab === 'team') { scroller.current?.scrollTo({ y: boardY.current, animated: true }); return; }
    pendingBoardScroll.current = true;
    setTab('team');
  };
  const [kind, id] = scope.split(':');
  const rangeParams = period.days === 'custom' && period.from && period.to ? { from: period.from, to: period.to } : undefined;
  const daysNum = period.days === 'custom' ? 30 : Number(period.days);
  const filter = (kind === 'broker' || kind === 'team' || rangeParams)
    ? { ...(kind === 'broker' ? { broker: id } : kind === 'team' ? { team: id } : {}), ...(rangeParams ?? {}) }
    : undefined;
  const scopeNav = kind === 'broker' ? { broker: id } : kind === 'team' ? { team: id } : {};
  // A tap on a period number opens the list for the same period (the server reads the same window).
  const fallbackWindow = rangeParams ?? (period.days === '1'
    ? { from: cairoYmd(new Date()) }
    : { from: new Date(Date.now() - daysNum * 86_400_000).toISOString(), to: new Date().toISOString() });
  const q = useQuery({
    queryKey: ['dashboard', period.days, period.from ?? '', period.to ?? '', scope],
    refetchInterval: 60_000, refetchOnMount: 'always',
    queryFn: () => filter ? api.dashboard(daysNum, filter) : api.dashboard(daysNum),
  });
  if (q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} altLabel={scope ? t(lang, 'clear') : undefined} onAlt={scope ? () => setScope('') : undefined} />;
  const d = q.data;
  const dealsWindow = d.window ?? fallbackWindow;
  const leadsPeriod: PeriodChoice = d.window ? { days: 'custom', ...d.window } : period;
  const openDeals = kind === 'team' ? undefined : () => nav.navigate('Deals', kind === 'broker' ? { ...dealsWindow, closedOnly: true, brokerId: id, brokerRole: 'closer' } : { ...dealsWindow, closedOnly: true });
  // Collected and kept are for the picked period, so they open the same days; the rest is as of today.
  const openMoney = (view: CommissionView, scoped: { broker?: string; team?: string } = scopeNav) => nav.navigate('Commissions', {
    kind: 'money', view, period: 'all', ...scoped,
    ...((view === 'collected' || view === 'office') && d.window ? { from: cairoYmd(new Date(d.window.from)), to: cairoYmd(new Date(Date.parse(d.window.to) - 1)) } : {}),
  });
  const ar = lang === 'ar';
  const personal = d.mode === 'solo';
  // "↑ 12% vs the previous 30 days", as on the website: the period of the same length just before; nothing when it had none.
  const vsText = rangeParams ? t(lang, 'ixVsBefore') : daysNum === 1 ? t(lang, 'ixVsYesterday') : t(lang, 'ixVsDays').replace('{n}', String(daysNum));
  const change = (now: number, before: number | undefined) => {
    if (before === undefined || before === null) return null;
    if (!before) return now > 0 ? { pct: null, text: t(lang, 'ixNewActivity') } : null;
    return { pct: Math.round(((now - before) / before) * 100), text: vsText };
  };
  const metricVal = (row: (typeof d.board)[number]): number | null =>
    metric === 'updates' ? (row.updates ?? null) : (row[metric] ?? null);
  const ranked = d.board
    .filter((row) => metricVal(row) != null)
    .sort((a, b) => metric === 'responseMin'
      ? Number(metricVal(a)) - Number(metricVal(b))
      : metric === 'updates'
        ? Number(metricVal(a)) - Number(metricVal(b)) || (b.noNextStep ?? 0) - (a.noNextStep ?? 0)
        : Number(metricVal(b)) - Number(metricVal(a)));
  // 'deals' keeps the server's order (deals, then commission, then moves); the others sort here, missing values last.
  const boardRows = (metric === 'deals' ? [...d.board] : [...d.board].sort((a, b) => {
    const x = metricVal(a), y = metricVal(b);
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return metric === 'commission' || metric === 'leads' ? y - x : x - y || (b.noNextStep ?? 0) - (a.noNextStep ?? 0);
  })).filter((b) => !show || (show === 'telegram-off' ? b.telegramLinked === false : b.discipline === show));
  const maximum = Math.max(1, ...ranked.map((row) => Number(metricVal(row) ?? 0)));
  const title = ranking ? t(lang, 'ixRank') : personal ? t(lang, 'ixMine') : d.mode === 'team' ? t(lang, 'ixTeamDash') : t(lang, 'ixAgencyDash');
  const tabItems: HubTabItem<DashboardTab>[] = personal ? [
    { id: 'overview', label: t(lang, 'dashTabMyOverview'), testID: 'dash-tab-overview' },
    { id: 'pipeline', label: t(lang, 'dashTabMyClients'), testID: 'dash-tab-pipeline' },
    { id: 'money', label: t(lang, 'dashTabMyEarnings'), testID: 'dash-tab-money' },
  ] : [
    { id: 'overview', label: t(lang, 'dashTabOverview'), testID: 'dash-tab-overview' },
    { id: 'pipeline', label: t(lang, 'dashTabSales'), testID: 'dash-tab-pipeline' },
    { id: 'team', label: t(lang, 'dashTabTeam'), testID: 'dash-tab-team' },
    { id: 'money', label: t(lang, 'dashTabMoney'), testID: 'dash-tab-money' },
  ];
  // A personal (solo) dashboard has no team tab, so a team link lands on the overview.
  const shown: DashboardTab = tabItems.some((x) => x.id === tab) ? tab : 'overview';
  return (
    <ScrollView ref={scroller} style={{ backgroundColor: colors.bg }} contentContainerStyle={[styles.pad, embedded && styles.embeddedPad]}>
      <View style={styles.headerBlock}>
        <ScreenHeader title={title} />
      </View>
      <View style={styles.filterBar}>
        <PeriodPicker testID="dash-days" value={period} onChange={setPeriod} />
        {d.team?.length || d.teamLeads?.length ? (
          <FilterPicker
            testID="dash-scope"
            label={t(lang, 'ixScope')}
            value={scope || 'all'}
            onChange={(value) => setScope(value === 'all' ? '' : value)}
            options={[
              { value: 'all', label: t(lang, 'ixAllAgency') },
              ...(d.teamLeads ?? []).map((team) => ({ value: 'team:' + team.id, label: ar ? t(lang, 'ixTeamWord') + ' ' + team.name : team.name + ' ' + t(lang, 'ixTeamWord'), hint: t(lang, 'ixTeamHint') })),
              ...(d.team ?? []).map((broker) => ({ value: 'broker:' + broker.id, label: broker.name })),
            ]}
          />
        ) : null}
        {q.isFetching ? <ActivityIndicator size="small" color={colors.primaryInk} /> : null}
      </View>
      {ranking ? null : <HubTabs tabs={tabItems} active={shown} onSelect={setTab} testID="dash-tabs" />}
      {ranking ? <SectionCard title={t(lang, 'ixRankBy')}>
        <Chips animateFilter value={metric} onChange={setMetric} options={[
          { value: 'deals', label: t(lang, 'ixDealsClosed') },
          { value: 'commission', label: t(lang, 'ixCommission') },
          { value: 'responseMin', label: t(lang, 'ixMedianResp') },
          { value: 'updates', label: t(lang, 'ixFewestUpdates') },
        ]} />
        {!ranked.length ? <Text style={{ color: colors.muted }}>{t(lang, 'ixNoData')}</Text> : null}
        {ranked.map((row) => {
          const val = Number(metricVal(row) ?? 0);
          return (
            <StatRow key={row.id} label={row.name}
              value={metric === 'responseMin' ? formatMinutes(val, lang)
                : metric === 'deals' ? `${ltr(num(val))} · ${ltr(formatEgp(row.value ?? 0))} ${t(lang, 'egp')}`
                : num(val) + (metric === 'commission' ? ' ' + t(lang, 'egp') : '')}
              pct={metric === 'responseMin' ? undefined : val / maximum * 100} />
          );
        })}
      </SectionCard> : <>
      {shown === 'overview' ? <>
      <HeroMetricCard
        testID="dash-hero"
        mint
        title={t(lang, d.deals.commission ? 'ixRecordedComm' : 'ixNewLeads')}
        value={d.deals.commission ? `${num(d.deals.commission)} ${t(lang, 'egp')}` : num(d.leads)}
        subtitle={[d.deals.expected ? `${t(lang, 'cmOwedNow')} ${num(d.deals.expected)} ${t(lang, 'egp')}` : '', d.deals.n ? `${ltr(num(d.deals.n))} ${t(lang, 'ixSDeals')}` : '', d.deals.commission && d.leads ? `${ltr(num(d.leads))} ${t(lang, 'ixSLeads')}` : ''].filter(Boolean).join(' · ')}
        chartLabel={t(lang, 'ixWeekly')}
        values={d.deals.commission ? (d.trends?.commission ? [...d.trends.commission].reverse() : []) : [...d.weekly].reverse()}
        onPress={d.deals.commission ? openDeals : () => nav.navigate('LeadsList', { tab: 'all', ...scopeNav, period: leadsPeriod })}
      />
      <SmartAttentionCard data={d.smartAttention} lang={lang} onDashboardTab={setTab} />
      <SectionCard title={t(lang, 'ixNow')}>
        <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'ixLiveWorkload')}</Text>
        <View style={styles.kpiGrid}>
          {!personal && !scope ? (
            <KpiTile
              testID="kpi-unassigned"
              icon="user-plus"
              label={t(lang, 'ixUnassignedLeads')}
              value={num(d.unassigned)}
              tone={d.unassigned ? 'warn' : 'neutral'}
              onPress={() => nav.navigate('LeadsList', { queue: 'unassigned' })}
            />
          ) : null}
          {!personal && typeof d.waitingOver1h === 'number' ? (
            <KpiTile
              testID="kpi-waiting-over-1h"
              icon="calendar"
              label={t(lang, 'ixWaiting')}
              value={num(d.waitingOver1h)}
              tone={d.waitingOver1h ? 'critical' : 'ok'}
              onPress={() => nav.navigate('LeadsList', { queue: 'waiting-over-1h', ...scopeNav })}
            />
          ) : null}
          <KpiTile
            testID="kpi-uncontacted"
            icon="phone"
            label={t(lang, 'ixNotContacted')}
            value={num(d.uncontacted)}
            tone={d.uncontacted ? 'warn' : 'neutral'}
            onPress={() => nav.navigate('LeadsList', { queue: 'uncontacted', ...scopeNav })}
          />
          <KpiTile
            testID="kpi-overdue"
            icon="alert"
            label={t(lang, 'ixOverdueFu')}
            value={num(d.overdue)}
            tone={d.overdue ? 'critical' : 'ok'}
            onPress={() => nav.navigate('LeadsList', { tab: 'overdue_calls', ...scopeNav })}
          />
          <KpiTile
            testID="kpi-overdue-viewings"
            icon="bell"
            label={t(lang, 'ixOverdueViewings')}
            value={num(d.overdueViewings ?? 0)}
            tone={d.overdueViewings ? 'critical' : 'ok'}
            onPress={() => nav.navigate('LeadsList', { tab: 'overdue_viewings', ...scopeNav })}
          />
          {typeof d.disciplineSummary?.totalNoNextStep === 'number' ? (
            <KpiTile
              testID="kpi-no-next-step"
              icon="leads"
              label={t(lang, 'ixNoNext')}
              value={num(d.disciplineSummary.totalNoNextStep)}
              tone={d.disciplineSummary.totalNoNextStep ? 'warn' : 'ok'}
              onPress={() => nav.navigate('LeadsList', { tab: 'no_next_step', ...scopeNav })}
            />
          ) : null}
          <KpiTile testID="kpi-units" icon="units" label={t(lang, 'ixActiveUnits')} note={t(lang, 'ixUnitsHint')} value={num(d.units.active)} hint={d.units.stale ? `${t(lang, 'ixStale')} ${num(d.units.stale)}` : undefined} tone={d.units.stale ? 'warn' : 'neutral'} onPress={scope ? undefined : () => nav.navigate('UnitsList', {})} />
        </View>
      </SectionCard>
      <SectionCard title={t(lang, 'ixThisPeriod')}>
        <View style={styles.kpiGrid}>
          <KpiTile testID="kpi-leads" icon="leads" label={t(lang, 'ixNewLeads')} value={num(d.leads)} change={change(d.leads, d.previous?.leads)} onPress={() => nav.navigate('LeadsList', { tab: 'all', ...scopeNav, period: leadsPeriod })} />
          <KpiTile testID="kpi-deals" icon="deal" label={t(lang, 'ixDealsCap')} value={num(d.deals.n)} change={change(d.deals.n, d.previous?.deals)} fullValue={num(d.deals.n)} hint={`${shortNum(d.deals.value, lang)} ${t(lang, 'egp')}`} tone={d.deals.n ? 'ok' : 'neutral'} onPress={openDeals} />
          <KpiTile testID="kpi-commission" icon="chart" label={t(lang, 'ixRecordedComm')} note={t(lang, 'ixCommHint')} change={change(d.deals.commission, d.previous?.commission)} value={d.deals.commission >= 1e6 ? shortNum(d.deals.commission, lang) : `${num(d.deals.commission)} ${t(lang, 'egp')}`} fullValue={`${num(d.deals.commission)} ${t(lang, 'egp')}`} hint={d.deals.expected ? `${t(lang, 'cmOwedNow')} ${shortNum(d.deals.expected, lang)} ${t(lang, 'egp')}` : undefined} onPress={openDeals} />
        </View>
        {d.reports?.sources !== false && d.sources.length ? (() => {
          const top = Math.max(1, ...d.sources.map((x) => x.n));
          return (
            <View testID="top-sources">
              <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'ixTopSources')}</Text>
              {d.sources.map((x) => <StatRow key={x.source} label={x.source === '-' ? t(lang, 'ixNoSource') : sourceLabel(x.source, lang)} value={num(x.n)} pct={(x.n / top) * 100} />)}
            </View>
          );
        })() : null}
      </SectionCard>
      </> : null}
      {shown === 'pipeline' ? <>
      <SectionCard title={t(lang, 'ixPipeline')}>
        {d.conversion && d.conversion.total > 0 ? (
          <View style={styles.kpiGrid}>
            <KpiTile
              testID="kpi-conversion"
              icon="chart"
              label={t(lang, 'ixConversionRate')}
              value={`${d.conversion.rate ?? 0}%`}
              hint={`${num(d.conversion.won)} / ${num(d.conversion.total)}`}
              note={t(lang, 'ixConversionNote')}
              tone={d.conversion.won > 0 ? 'ok' : 'neutral'}
            />
          </View>
        ) : null}
        {d.closings && d.leadStages ? (() => {
          const { from, to, cohort } = d.leadStages;
          const keys = ['primary', 'resale', 'leases'] as const;
          const names = ar ? ['مبيعات برايمري', 'مبيعات ريسيل', 'عقود إيجار'] : ['Primary sales', 'Resale sales', 'Leases signed'];
          return <PerformanceGrid lang={lang} cards={[
            { key: 'leads', title: t(lang, 'newLeadsChart'), total: cohort.reduce((sum, row) => sum + row.count, 0),
              explanation: t(lang, 'hxAgencyLeadsExplain'),
              open: () => nav.navigate('LeadsList', { tab: 'all', period: { days: 'custom', from, to } }) },
            ...keys.map((key, index) => ({
              key, title: names[index], ...d.closings![key],
              explanation: t(lang, 'hxAgencyDealsExplain'),
              open: () => nav.navigate('Deals', { from, to, closedOnly: true, closingScope: 'agency',
                dealType: key === 'leases' ? 'rent' : 'sale', market: key === 'leases' ? undefined : key }),
            })),
          ]} />;
        })() : null}
        <ColdCallOutputCards data={d.coldOutputs} lang={lang} />
        {d.leadStages ? <LeadStageBreakdown
          lang={lang}
          stages={d.leadStages}
          open={(stage, range) => nav.navigate('LeadsList', { tab: stage, ...scopeNav, period: range ? { days: 'custom', ...range } : undefined })}
        /> : null}
        {/* The stage card above already lists these; the plain list is only for a server that sends no stage card. */}
        {Object.entries(d.leadStages ? {} : d.pipeline).map(([k, v]) => (
          <PressableScale soft key={k} accessibilityRole="button" onPress={() => nav.navigate('LeadsList', { tab: k as never, ...scopeNav })} style={{ borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
            <StatRow label={stageLabel(lang, k)} value={String(v)} pct={(Number(v) / Math.max(1, ...Object.values(d.pipeline).map(Number))) * 100} />
          </PressableScale>
        ))}
      </SectionCard>
      {d.weekly.length ? (
        <SectionCard testID="dash-weekly" title={t(lang, 'ixWeekly')}>
          <VerticalBarChart
            labels={[...d.weekly].reverse().map((_, i) => {
              const idx = d.weekly.length - 1 - i;
              const range = d.weeklyRanges?.[idx];
              const base = range?.label ?? `${t(lang, 'ixWeek')} ${idx + 1}`;
              return range?.partial ? `${base}*` : base;
            })}
            values={[...d.weekly].reverse()}
            barColor={colors.chartBar}
            mutedColor={colors.muted}
            textColor={colors.text}
            highlightIndex={0}
          />
        </SectionCard>
      ) : null}
      </> : null}
      {shown === 'money' ? <>
      <SectionCard testID="dash-money" title={t(lang, personal ? 'dashTabMyEarnings' : 'dashTabMoney')} subtitle={d.commission ? t(lang, 'cmPeriodHint') : undefined}>
        {d.commission ? <>
          <CommissionNumbers data={d.commission} lang={lang} solo={personal} onPick={openMoney} />
          {!personal && noRateText(d.commission, lang) ? <StatusBanner testID="cm-no-rate" tone="warn" message={noRateText(d.commission, lang)} /> : null}
          {openDeals ? <Button testID="money-counted" size="sm" variant="quiet" label={t(lang, 'cmCounted').replace('{n}', num(d.deals.n))} onPress={openDeals} /> : null}
        </> : null}
        {d.personalCommission?.original?.length ? (
          <Text variant="bodySm" style={{ color: colors.muted }}>
            {t(lang, 'ixMyCommShare')}{d.personalCommission.display}
          </Text>
        ) : null}
        <FinanceHighlights lang={lang} cash={d.cash} developer={d.developer} booked={d.booked} />
        {d.targetProgress ? <MonthlyTargetCard lang={lang} target={d.targetProgress} open={(metricKind) => {
          const target = d.targetProgress;
          if (target) nav.navigate('Deals', { from: target.from, to: target.to, closedOnly: true, brokerRole: metricKind === 'commission' ? 'participant' : 'closer' });
        }} /> : null}
      </SectionCard>
      {d.commission ? <MonthsCard months={d.commission.months} lang={lang}
        onMonth={kind === 'team' ? undefined : (range) => nav.navigate('Deals', { ...range, closedOnly: true, ...(kind === 'broker' ? { brokerId: id, brokerRole: 'closer' } : {}) })} /> : null}
      {d.commission?.ads ? <AdsCard ads={d.commission.ads} lang={lang} onCampaign={(campaign) => nav.navigate('CampaignDetail', { id: campaign })} onAll={() => nav.navigate('Campaigns')} /> : null}
      </> : null}
      {shown === 'team' && d.commission ? <TeamsCard teams={d.commission.teams} lang={lang} minutes={(m) => formatMinutes(m, lang)}
        onTeam={(team) => setScope(`team:${team}`)} onLate={(team) => openMoney('late', { team })} /> : null}
      {shown === 'team' && d.disciplineSummary ? (
        <SectionCard testID="dash-discipline-summary" title={t(lang, 'ixDiscipline')}>
          <View style={styles.kpiGrid}>
            <KpiTile testID="disc-consistent" icon="check" label={t(lang, 'ixConsistent')} value={num(d.disciplineSummary.consistent)} tone="ok" onPress={() => showOnBoard('consistent')} />
            <KpiTile testID="disc-lagging" icon="calendar" label={t(lang, 'ixLagging')} value={num(d.disciplineSummary.lagging)} tone={d.disciplineSummary.lagging ? 'warn' : 'neutral'} onPress={() => showOnBoard('lagging')} />
            <KpiTile testID="disc-silent" icon="alert" label={t(lang, 'ixSilent48')} value={num(d.disciplineSummary.silent)} tone={d.disciplineSummary.silent ? 'critical' : 'ok'} onPress={() => showOnBoard('silent')} />
            <KpiTile testID="disc-no-next" icon="leads" label={t(lang, 'ixNoNext')} value={num(d.disciplineSummary.totalNoNextStep)} tone={d.disciplineSummary.totalNoNextStep ? 'warn' : 'ok'} onPress={() => nav.navigate('LeadsList', { tab: 'no_next_step', ...scopeNav })} />
          </View>
        </SectionCard>
      ) : null}
      {shown === 'team' && !personal ? <View onLayout={(e) => {
        boardY.current = e.nativeEvent.layout.y;
        if (pendingBoardScroll.current) { pendingBoardScroll.current = false; scroller.current?.scrollTo({ y: boardY.current, animated: true }); }
      }}><SectionCard testID="dash-board" title={d.mode === 'team' ? t(lang, 'ixTeamWorkload') : t(lang, 'ixLeaderboard')}>
        <View style={styles.filterBar}>
          <FilterPicker testID="board-sort" label={t(lang, 'ixRankBy')} value={metric} onChange={setMetric} options={[
            { value: 'deals', label: t(lang, 'ixDealsClosed'), hint: t(lang, 'ixSortDealsHint') },
            { value: 'commission', label: t(lang, 'ixCommission') },
            { value: 'leads', label: t(lang, 'ixSLeads') },
            { value: 'responseMin', label: t(lang, 'ixMedianResp'), hint: t(lang, 'ixSortFastestHint') },
            { value: 'updates', label: t(lang, 'ixFewestUpdates'), hint: t(lang, 'ixSortUpdatesHint') },
          ]} />
          <FilterPicker testID="board-show" label={t(lang, 'ixShow')} value={show || 'all'} onChange={(v) => setShow(v === 'all' ? '' : v)} options={[
            { value: 'all', label: t(lang, 'ixShowAll') },
            { value: 'consistent', label: t(lang, 'ixConsistent') },
            { value: 'lagging', label: t(lang, 'ixLagging') },
            { value: 'silent', label: t(lang, 'ixSilentBadge') },
            { value: 'telegram-off', label: t(lang, 'ixTelegramOff') },
          ]} />
        </View>
        {boardRows.length ? boardRows.map((b, i) => {
          const badge = b.discipline === 'consistent'
            ? { tone: 'ok' as const, label: t(lang, 'ixConsistent') }
            : b.discipline === 'lagging'
              ? { tone: 'warn' as const, label: t(lang, 'ixLagging') }
              : b.discipline === 'silent'
                ? { tone: 'critical' as const, label: t(lang, 'ixSilentBadge') }
                : null;
          const last = i === boardRows.length - 1;
          return (
            <View key={b.id} testID={`board-${b.id}`} style={[styles.boardRow, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
              <View style={styles.boardHead}>
                <View style={styles.boardWho}>
                  <Avatar name={b.name} size={28} />
                  <Text variant="body" weight="bold" numberOfLines={1} style={[styles.flex1, { color: colors.text }]}>{b.name}</Text>
                </View>
                {b.commission > 0 ? <UrgencyBadge tone="ok" label={`${num(b.commission)} ${t(lang, 'egp')}`} /> : null}
              </View>
              {badge || b.telegramLinked === false ? (
                <View style={styles.badgeRow}>
                  {badge ? <StatusLine testID={`discipline-badge-${b.id}`} tone={badge.tone} label={badge.label} /> : null}
                  {b.telegramLinked === false ? <StatusLine testID={`telegram-off-${b.id}`} tone="warn" icon="send" label={t(lang, 'ixTelegramOff')} /> : null}
                </View>
              ) : null}
              <MetricStrip items={[
                { label: t(lang, 'ixSDeals'), value: num(b.deals) },
                { label: t(lang, 'ixSLeads'), value: num(b.leads) },
                { label: t(lang, 'ixSOpen'), value: b.open != null ? num(b.open) : '—' },
                { label: t(lang, 'ixSResp'), value: b.responseMin != null ? formatMinutes(b.responseMin, lang) : '—' },
              ]} />
              {b.late ? <Button testID={`board-late-${b.id}`} size="sm" variant="critical" label={`${t(lang, 'cmLateCollections')}: ${num(b.late)} ${t(lang, 'egp')}`} onPress={() => openMoney('late', { broker: b.id })} /> : null}
            </View>
          );
        }) : <Text style={{ color: colors.muted }}>{t(lang, 'ixNoActivity')}</Text>}
        {d.board.length ? <Text variant="caption" testID="board-rank-note" style={{ color: colors.muted }}>{t(lang, 'ixBoardRankNote')}</Text> : null}
        {d.board.length ? <Legend testID="board-legend" title={t(lang, 'ixLegend')} items={[
          { label: t(lang, 'ixConsistent'), tone: 'ok', meaning: t(lang, 'ixLgConsistent') },
          { label: t(lang, 'ixLagging'), tone: 'warn', meaning: t(lang, 'ixLgLagging') },
          { label: t(lang, 'ixSilentBadge'), tone: 'critical', meaning: t(lang, 'ixLgSilent') },
          { label: t(lang, 'ixTelegramOff'), tone: 'warn', icon: 'send', meaning: t(lang, 'ixLgTelegram') },
        ]} /> : null}
      </SectionCard></View> : null}
      </>}
    </ScrollView>
  );
}

/** Price per m² by compound or area, from the agency's own active units. */
export function PricesScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const q = useQuery({ queryKey: ['prices'], queryFn: () => api.pricePerM2() });
  if (q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const kinds: ('sale' | 'rent')[] = ['sale', 'rent'];
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}>
      <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'ixPricesHint').replace('{n}', String(q.data.minUnits))}</Text>
      {kinds.map((k) => {
        const rows = q.data.items.filter((r) => r.listing_type === k);
        return (
          <SectionCard key={k} title={k === 'sale' ? t(lang, 'ixSale') : t(lang, 'ixRent')} action={<Icon name={k === 'sale' ? 'tag' : 'key'} color={colors.muted} size={20} />}>
            {rows.length ? rows.map((r, idx) => (
              <View key={r.place} testID={`price-${k}-${r.place}`} style={[styles.priceRow, idx < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
                <View style={styles.priceTop}>
                  <Text variant="body" weight="bold" style={[styles.pricePlace, { color: colors.text }]}>{r.place}</Text>
                  <Text variant="body" weight="bold" style={[styles.priceNum, { color: colors.primaryInk }]}>{num(r.median)}</Text>
                </View>
                <View style={styles.priceTop}>
                  <Text variant="caption" style={[styles.priceNum, { color: colors.muted }]}>{ltr(`${num(r.low)} – ${num(r.high)}`)}</Text>
                  <Text variant="caption" style={[styles.priceNum, { color: colors.muted }]}>{ltr(num(r.units))} {lang === 'ar' ? 'وحدة' : 'units'}</Text>
                </View>
              </View>
            )) : <Text style={{ color: colors.muted }}>{t(lang, 'ixNone')}</Text>}
          </SectionCard>
        );
      })}
    </ScrollView>
  );
}

/** Win and loss for managers: won, lost, why, and per broker and source. */
export function WinLossScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  // An assistant answer opens the screen on the dates it counted.
  const params = useRoute().params as { from?: string; to?: string } | undefined;
  const [period, setPeriod] = useState<PeriodChoice>(() => params?.from && params.to ? { days: 'custom', from: params.from, to: params.to } : { days: '30' });
  const rangeParams = period.days === 'custom' && period.from && period.to ? { from: period.from, to: period.to } : undefined;
  const daysNum = period.days === 'custom' ? 30 : Number(period.days);
  const q = useQuery({
    queryKey: ['winloss', period.days, period.from ?? '', period.to ?? ''], placeholderData: keepPreviousData,
    queryFn: () => api.winLoss(daysNum, rangeParams),
  });
  if (q.isPending) return <Loading kind="cards" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const d = q.data;
  const rate = (r: number | null) => (r === null ? '—' : ltr(`${r}%`));
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}>
      <View style={styles.filterBar}>
        <PeriodPicker testID="wl-days" value={period} onChange={setPeriod} />
      </View>
      <SectionCard title={t(lang, 'ixSummary')}>
        <View style={styles.kpiGrid}>
          <KpiTile testID="wl-won" label={t(lang, 'ixWon')} value={num(d.won)} tone="ok" />
          <KpiTile testID="wl-lost" label={t(lang, 'ixLost')} value={num(d.lost)} tone={d.lost ? 'warn' : 'neutral'} />
          <KpiTile testID="wl-rate" label={t(lang, 'ixWinRate')} value={rate(d.rate)} tone="neutral" />
        </View>
        <Text variant="bodySm" testID="wl-summary" style={{ color: colors.muted }}>{t(lang, 'ixWon')} {d.won} · {t(lang, 'ixLost')} {d.lost} · {rate(d.rate)}</Text>
      </SectionCard>
      {d.showings?.length ? <SectionCard title={t(lang, 'srAfter')}>
        {d.showings.map((r) => <StatRow key={r.key} label={t(lang, `sr_${r.key}`)} value={ltr(`${r.n}`)} pct={Math.round((r.n / d.showings!.reduce((sum, x) => sum + x.n, 0)) * 100)} />)}
      </SectionCard> : null}
      <SectionCard title={t(lang, 'ixWhyLost')}>
        {d.reasons.length ? d.reasons.map((r) => <StatRow key={r.key} label={reasonLabel(lang, r.key)} value={ltr(`${r.n} (${r.pct}%)`)} pct={r.pct} />) : <Text style={{ color: colors.muted }}>{t(lang, 'ixNoneShort')}</Text>}
      </SectionCard>
      {!isSoloAccount() ? (
        <SectionCard title={t(lang, 'ixPerBroker')}>
          {d.brokers.map((g) => <StatRow key={g.key} label={g.name || '—'} value={`${ltr(`${g.won}/${g.lost}`)} · ${rate(g.rate)}`} pct={g.rate ?? 0} />)}
        </SectionCard>
      ) : null}
      <SectionCard title={t(lang, 'ixPerSource')}>
        {d.sources.map((g) => <StatRow key={g.key} label={sourceLabel(g.key, lang)} value={`${ltr(`${g.won}/${g.lost}`)} · ${rate(g.rate)}`} pct={g.rate ?? 0} />)}
      </SectionCard>
    </ScrollView>
  );
}

/** Contact us: a problem, a suggestion or a request to the team. The app version, phone type, screen and last actions go with it. */
export function ReportScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation();
  const [text, setText] = useState('');
  const [type, setType] = useState<'bug' | 'suggestion' | 'request'>('bug');
  const [msg, setMsg] = useState<string | null>(null);
  const send = async () => {
    setMsg(null);
    if (text.trim().length < 3) return;
    try {
      const routes = nav.getState?.()?.routes ?? [];
      const net = await Promise.resolve().then(() => NetInfo.fetch()).catch(() => null);
      const device = {
        appVersion: `${APP_VERSION} (${APP_BUILD})`,
        platform: Platform.OS,
        osVersion: String(Platform.Version),
        model: String((Platform.constants as { Model?: string })?.Model ?? ''),
        screen: String(routes.length > 1 ? routes[routes.length - 2].name : ''),
        network: net ? `${net.type}${net.isConnected ? '' : ' offline'}` : '',
        locale: lang,
        trail: usageTrail(),
      };
      const r = await api.report(text.trim(), { type, device });
      setMsg(`${t(lang, 'ixSentMsg')} #R${r.id}`);
      setText('');
      setTimeout(() => nav.goBack(), 1200);
    } catch (e) {
      setMsg(toastError(errorText(e, lang)));
    }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.muted }}>{t(lang, 'contactHint')}</Text>
      <Text weight="bold" style={{ color: colors.text }}>{t(lang, 'contactType')}</Text>
      <Chips testID="report-type" value={type} options={[{ value: 'bug' as const, label: t(lang, 'typeBug') }, { value: 'suggestion' as const, label: t(lang, 'typeSuggestion') }, { value: 'request' as const, label: t(lang, 'typeRequest') }]} onChange={setType} />
      <Field label={t(lang, 'ixWriteHere')} value={text} onChangeText={setText} multiline testID="report-text" />
      {msg ? <Text testID="report-msg" style={{ color: colors.text }}>{msg}</Text> : null}
      <Button testID="report-send" label={t(lang, 'ixSend')} onPress={send} />
      <View style={styles.boardHead}>
        <Text selectable style={[styles.flex1, { color: colors.muted }]}>{t(lang, 'contactEmail')} {ltr('support@wehdathub.com')}</Text>
        <CopyButton testID="support-email-copy" text="support@wehdathub.com" kind="support_email" />
      </View>
      <Text style={{ color: colors.muted }}>{t(lang, 'appVersionLabel')}: {APP_VERSION} ({APP_BUILD})</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md },
  priceRow: { paddingVertical: spacing.sm, gap: 4 },
  priceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  pricePlace: { flex: 1 },
  priceNum: { fontVariant: ['tabular-nums'] },
  embeddedPad: { paddingBottom: 90 },
  // ScreenHeader brings its own side padding; cancel the page's.
  headerBlock: { marginHorizontal: -spacing.lg },
  filterBar: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  flex1: { flex: 1 },
  boardRow: { paddingVertical: spacing.sm, gap: spacing.xs },
  boardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  boardWho: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minWidth: 0 },
});

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { DURATION } from '../motion';
import { failedIntakeChannels, intakeChannels, intakeReason, intakeTitle } from '../assistant/intakeCopy';
import { homeTileCopy } from '../assistant/homeCopy';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE, ApiClientError, type Lang, type LeadQueue, type LeadTab, type HomeAssistantContext, type HomeScope, type HomeWindow, type SearchHomeData, type SearchHomePriority } from '@wehdathub/shared';
import { api } from '../api';
import { usageOptions } from '../queries';
import { isEmptyDraft, loadDraft } from '../draft';
import { useAuth } from '../auth';
import { t } from '../i18n';
import { toast } from './Toast';
import { usage } from '../usage';
import type { RootStackParams } from '../navigation';
import { useRightsState } from '../rights';
import { useWide } from '../layout';
import { radius, spacing, useTheme } from '../theme';
import { HeaderWash, HomeHeaderWash, WashBlob, WashFade } from './HeaderWash';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chevron, Icon } from './Icon';
import { Card } from './Card';
import { ColdCallCard } from './ColdCallCard';
import { PerformanceGrid } from './PerformanceGrid';
import { MonthlyTargetCard } from './MonthlyTargetCard';
import { HeroMetricCard, SegmentedControl } from './Charts';
import { ShowingResultsPanel } from './ShowingResultsPanel';
import { PressableScale } from './PressableScale';
import { HomeRow } from './HomeRow';
import { LiveLeadsCard } from './LiveLeadsCard';
import { KpiTile, UrgencyBadge } from './SectionCard';
import { ChoiceSheet, Sheet, type ChoiceAsk } from './Sheet';
import { ChoiceButton } from './AssistantCards';
import { OldUnitActions } from './TodayCards';
import { StarterCard, useStarterDismissed } from './StarterCard';
import { HomeLeadActions, hasLeadActions } from './HomeLeadActions';
import { allClearLine, formatPriority, nextStepForRole, type PriorityView } from '../assistant/priorityCopy';
import { TodayDetails } from './TodayDetails';
import { RequestsPanel, ageLabel, type RequestKind } from './RequestsPanel';
import { arrange, hiddenSlot, slotOf, type HomeColumn } from '../homeOrder';

type SectionId = 'today' | 'urgent' | 'rest' | 'perf';
const BAR_HEIGHT = 56;
// The bar takes a section's name only once that section's own title is under it, so the name never shows twice.
const TITLE_HEIGHT = 32;
type Decision = { p: SearchHomePriority; v: PriorityView };
type HomeTile = {
  slot: string; aged?: boolean; urgent?: boolean; dayLate?: boolean; d?: Decision;
  m?: { key: string; label: string; hint?: string; value: number; open?: () => void; oldestAt?: string };
};

/** Whose numbers Home starts with: owner/manager Agency, team lead Team, broker Me (the server clamps to what the role may see). */
export const defaultHomeScope = (role?: string): HomeScope => (role === 'team_lead' ? 'team' : ['owner', 'manager', 'admin'].includes(role ?? '') ? 'agency' : 'me');

export function SearchHome({ openQueue, onTryPrompt, invitation, children, onHomeContext, leadWindow, setLeadWindow, scope, setScope, scrollRef, onViewportHeight, onScrollY }: {
  // Held by the parent: Home is unmounted while a chat shows and must come back with the same window and scope.
  leadWindow: HomeWindow; setLeadWindow: (value: HomeWindow) => void;
  scope: HomeScope; setScope: (value: HomeScope) => void;
  onHomeContext?: (context: HomeAssistantContext) => void;
  openQueue: (queue: LeadQueue) => void;
  onTryPrompt?: (prompt: string) => void;
  invitation?: React.ReactNode;
  children?: React.ReactNode;
  scrollRef?: React.RefObject<React.ComponentRef<typeof ScrollView> | null>;
  onViewportHeight?: (height: number) => void;
  // The floating search box hides on the way down, like in a chat.
  onScrollY?: (y: number) => void;
}) {
  const { colors } = useTheme();
  const broker = useAuth((s) => s.broker);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const focused = useIsFocused();
  const lang: Lang = broker?.lang === 'en' ? 'en' : 'ar';
  const locale = lang === 'ar' ? AR_LOCALE : 'en-GB';
  const n = (value: number) => value.toLocaleString(locale);
  const [all, setAll] = useState(false);
  // `all`: opened from a tile, whose whole list stays one tap away.
  const [breakdown, setBreakdown] = useState<{ p: SearchHomePriority; v: PriorityView; all?: () => void } | null>(null);
  const [tileSheet, setTileSheet] = useState<{ title: string; hint?: string; d?: Decision; request?: RequestKind; leaseReport?: boolean } | null>(null);
  const reducedMotion = useReducedMotion();
  const [pulling, setPulling] = useState(false);
  // The bar that stays on top names the section under it.
  const sectionY = useRef<Partial<Record<SectionId, number>>>({});
  const barY = useRef(0);
  const [stuck, setStuck] = useState(false);
  const [passed, setPassed] = useState<SectionId | null>(null);
  const [todayShown, setTodayShown] = useState(false);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    onScrollY?.(y);
    setStuck(y > 0 && y >= barY.current);
    const under = (Object.entries(sectionY.current) as [SectionId, number][]).filter(([, top]) => top <= y + BAR_HEIGHT - TITLE_HEIGHT).sort((a, b) => b[1] - a[1]);
    setPassed(under[0]?.[0] ?? null);
  };
  const mark = (id: SectionId) => (e: LayoutChangeEvent) => { sectionY.current[id] = e.nativeEvent.layout.y; };
  const queries = useQueryClient();
  const wide = useWide();

  // How far the page starts below the window top: where the header's circle continues.
  const pageRef = useRef<React.ComponentRef<typeof View>>(null);
  const [pageY, setPageY] = useState(0);
  useEffect(() => {
    const header = (flat: boolean) => nav.setOptions?.({
      headerBackground: () => (flat ? <HomeHeaderWash rtl={lang === 'ar'} /> : <HeaderWash rtl={lang === 'ar'} />),
      headerStyle: { backgroundColor: colors.bg, borderBottomWidth: flat ? 0 : StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    } as object);
    header(true);
    return () => header(false);
  }, [nav, colors, lang]);

  // One window for the three tiles and the chart: a tap on a tile opens the list with this same window.
  const home = useQuery({
    queryKey: ['today', 'home', broker?.id, lang, leadWindow, scope],
    queryFn: async (): Promise<Partial<SearchHomeData> & { legacy?: true }> => {
      try {
        return await api.searchHome(leadWindow, scope);
      } catch (error) {
        if (!(error instanceof ApiClientError) || error.status !== 404) throw error;
        // Older servers expose the scoped Today data without the dedicated brief.
        const today = await queries.fetchQuery({ queryKey: ['today'], queryFn: () => api.today(), staleTime: 30_000 });
        const now = Date.now();
        return {
          legacy: true,
          units: today.cards?.oldUnits,
          ops: today.cards?.ops,
          overdue: today.moreTasks === 0 ? today.tasks.filter((task) => task.kind === 'late').length : undefined,
          calls: today.counts.followUpsToday - today.counts.viewings,
          newLeads: today.counts.newLeads,
          nextViewing: today.tasks.find((task) => task.kind === 'viewing' && task.at && Date.parse(task.at) >= now),
        };
      }
    },
    // Avoid background reordering while reading lower sections or using an action sheet.
    enabled: focused && Boolean(broker?.id), refetchInterval: (stuck && passed && passed !== 'today') || tileSheet || breakdown ? false : 60_000, staleTime: 15_000,
  });
  const overdue = useInfiniteQuery({
    queryKey: ['today', 'overdue-units', broker?.id, lang], queryFn: ({ pageParam }) => api.overdueUnits(pageParam),
    enabled: all && focused, initialPageParam: 0, staleTime: 0,
    getNextPageParam: (page, pages) => {
      const loaded = pages.reduce((total, item) => total + item.items.length, 0);
      return page.items.length && loaded < page.total ? loaded : undefined;
    },
  });

  const data = home.data;
  const hour = data?.hour ?? Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  const evening = hour >= 17;
  const morning = hour < 12;
  const greeting = t(lang, evening ? 'sh_greetEve' : morning ? 'sh_greetMorn' : 'sh_greetDay');
  const name = broker?.name?.trim().split(/\s+/).slice(0, 2).join(' ');
  const date = new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Cairo', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const entry = broker?.role === 'data_entry';
  const localDraft = useQuery({
    queryKey: ['local-unit-draft', broker?.id, focused],
    queryFn: async () => {
      const draft = await loadDraft();
      return Boolean(draft && !isEmptyDraft(draft));
    },
    enabled: entry && focused,
    staleTime: 0,
    gcTime: 0,
  });
  const manager = ['owner', 'manager', 'admin'].includes(broker?.role ?? '');
  const teamLead = broker?.role === 'team_lead';
  const { rights, workspace } = useRightsState();
  const isSolo = Boolean(workspace?.solo || workspace?.mode === 'solo');
  const total = all ? overdue.data?.pages[0]?.total ?? data?.units?.total ?? 0 : data?.units?.total ?? 0;

  const row = (key: string, title: string, onPress: () => void) => (
    <HomeRow key={key} testID={key} title={title} onPress={onPress} />
  );

  /** Lead-queue cards with a per-broker count open the breakdown; the broker's list then shows only their leads. */
  const openPriorityAction = (p: SearchHomePriority, v: PriorityView) => {
    const title = homeTileCopy(p.id, lang).title ?? v.title;
    usage('home_priority_tapped', true, undefined, { screen: p.id });
    if (p.byBroker?.length && !isSolo) {
      setBreakdown({ p, v });
      return;
    }
    // The viewer's own item: its list shows only their leads.
    if ((p.action.kind === 'queue' || p.action.kind === 'leads_tab') && p.action.mine && broker?.id) {
      openBrokerLeads(p, broker.id, title);
      return;
    }
    const a = p.action;
    if (p.id === 'intake' || p.id === 'intake-failed') {
      setTileSheet({ title: intakeTitle(lang, p.id === 'intake-failed'), d: { p, v } });
      return;
    }
    // A team card counts the members' leads: open that list, not the assistant (which counts the whole agency).
    if ((a.kind === 'queue' || a.kind === 'leads_tab') && a.team) {
      nav.navigate('LeadsList', a.kind === 'queue' ? { queue: a.queue, team: a.team, label: title } : { tab: a.tab, team: a.team, label: title });
      return;
    }
    if (onTryPrompt && v.chatFirst && v.prompt) {
      onTryPrompt(v.prompt);
      return;
    }
    if (a.kind === 'queue') openQueue(a.queue);
    else if (a.kind === 'leads_tab') nav.navigate('LeadsList', { tab: a.tab, label: title });
    else if (a.kind === 'screen') {
      if (a.screen === 'Commissions') nav.navigate('Commissions', { kind: 'developers', overdue: Number(p.extra?.overdue || 0) > 0 });
      else if (a.screen === 'Leases') nav.navigate('Leases', { soon: a.soon });
      else nav.navigate(a.screen);
    }
    else if (a.kind === 'lead') nav.navigate('Lead', { ref: a.ref });
    else if (a.kind === 'units_missing_photos') nav.navigate('UnitsList', { missingPhotos: true });
    else if (a.kind === 'units_old') nav.navigate('UnitsList', { old: true });
  };

  const openBrokerLeads = (p: SearchHomePriority, brokerId: string, label?: string) => {
    const a = p.action;
    if (a.kind === 'queue') nav.navigate('LeadsList', { queue: a.queue, broker: brokerId, label });
    else if (a.kind === 'leads_tab') nav.navigate('LeadsList', { tab: a.tab, broker: brokerId, label });
  };

  const askAbout = (p: SearchHomePriority, v: PriorityView) => {
    usage('home_tip_tapped', true);
    if (onTryPrompt && v.prompt) onTryPrompt(v.prompt);
  };

  const rows: React.ReactNode[] = [];
  const next = data?.nextViewing;
  const serverPriorities = !entry && Array.isArray(data?.priorities) ? data.priorities : null;
  // Older servers send no priorities: build the same items from the raw counts.
  const legacyPriorities = (): SearchHomePriority[] => {
    if (!data || entry || serverPriorities) return [];
    const ops = data.ops;
    const late = ops?.overdue ?? data.overdue;
    const item = (id: string, urgency: SearchHomePriority['urgency'], count: number | undefined, action: SearchHomePriority['action'], extra?: SearchHomePriority['extra']): SearchHomePriority[] =>
      count ? [{ id, urgency, count, action, extra }] : [];
    return [
      ...item('unassigned', 'high', ops?.unassigned, { kind: 'queue', queue: 'unassigned' }),
      ...item('uncontacted-old', 'high', ops?.uncontactedOld, { kind: 'queue', queue: 'delayed-first-contact' }),
      ...item('overdue', 'high', late, { kind: 'leads_tab', tab: 'overdue' }),
      ...(next?.at ? item('next-viewing', 'medium', 1, { kind: 'lead', ref: next.ref }, { ref: next.ref, name: next.name ?? null, unitCode: next.unitCode ?? null, phone: next.phone ?? null, at: next.at }) : []),
      ...item('tomorrow-viewings', 'low', data.tomorrowViewings, { kind: 'queue', queue: 'viewings-tomorrow' }),
      ...item('calls', 'medium', data.calls, { kind: 'leads_tab', tab: 'due_today' }),
      ...(ops?.uncontactedOld ? [] : item('new-leads', 'medium', data.newLeads, { kind: 'queue', queue: 'uncontacted' })),
    ];
  };
  // Known ids only (never shown raw), and a zero count has nothing to act on.
  const viewsOf = (list: SearchHomePriority[]) => list
    .filter((p) => p.count > 0)
    .map((p) => ({ p, v: formatPriority(p, lang) }))
    .filter((x): x is { p: SearchHomePriority; v: PriorityView } => x.v !== null);
  const mappedDecisions = viewsOf(serverPriorities ?? legacyPriorities());
  // Owner/manager/team lead: the viewer's own items, shown when the scope is Me. Solo has one list (its `mine` is empty).
  const mine = (manager || teamLead) && !isSolo ? data?.mine : undefined;
  const personalDecisions = Array.isArray(mine) ? viewsOf(mine) : null;
  const decisions = data?.scope === 'me' && personalDecisions ? personalDecisions : mappedDecisions;

  if (entry) {
    const units = all ? overdue.data?.pages.flatMap((page) => page.items) ?? [] : data?.units?.items ?? [];
    for (const unit of units) {
      rows.push(<HomeRow key={unit.code} testID={`home-unit-${unit.code}`} title={unit.code} detail={unit.line} icon="units"
        value={unit.hidden ? t(lang, 'tcHidden') : `${n(unit.days)} ${t(lang, 'tcDays')}`} onPress={() => nav.navigate('Unit', { code: unit.code })}>
        <OldUnitActions code={unit.code} />
      </HomeRow>);
    }
    if (!all && data?.missingPhotos) {
      rows.push(<HomeRow key="home-missing-photos" testID="home-missing-photos" title={t(lang, 'pc_photos')} value={n(data.missingPhotos)} icon="units"
        onPress={() => nav.navigate('UnitsList', { missingPhotos: true })} />);
    }
  }
  // Each tile is the list count behind its tap, with the same scope and window. The four never overlap.
  const effectiveScope = data?.scope ?? scope;
  const urgentCount = decisions.filter(({ p }) => p.urgency === 'high').length;
  const hasPriority = (id: string) => decisions.some(({ p }) => p.id === id);
  const selectedSeries = data?.newLeadsSeries?.[leadWindow];
  const from = selectedSeries?.from;
  const to = selectedSeries?.to;
  useEffect(() => {
    if (from && to) onHomeContext?.({ scope: effectiveScope, from, to });
  }, [effectiveScope, from, to, onHomeContext]);
  const scopeNav = !broker?.id ? {} : effectiveScope === 'me' ? { broker: broker.id } : effectiveScope === 'team' ? { team: "members" } : {};
  // Deals to show: new leads is one tile beside them. None: new leads is the one chart, no tile.
  const hasFinancials = Boolean(data?.closings);
  // "What needs attention": the server's one ordered list (the website's Today shows the same), zeros hidden.
  const attention = !entry && data?.attention ? data.attention : null;
  // Owners of a team office look at the team: team numbers, no personal agenda (Solo owners and "Me" keep the agenda).
  const ownerView = broker?.role === 'owner' && !isSolo && effectiveScope !== 'me';
  const hintOf: Record<string, string> = {
    hot: t(lang, 'kpiHotHint'), after_viewing: t(lang, 'kpiAfterViewingHint'), quiet_brokers: t(lang, 'kpiQuietHint'), no_next_step: t(lang, 'kpiNoStepHint'),
    overdue_calls: t(lang, 'kpiLateHint'), waiting: t(lang, 'kpiWaitingHint'), unassigned: t(lang, 'kpiUnassignedHint'),
    calls_today: t(lang, 'kpiFollowUpsHint'), viewings_today: t(lang, 'kpiFollowUpsHint'), overdue_viewings: t(lang, 'shShowingOverdueHint'), uncontacted: t(lang, 'kpiUncontactedHint'),
  };
  const metrics = attention && data ? [
    ...attention.items.filter((a) => a.count > 0).map((a) => {
      const label = homeTileCopy(a.key, lang).title ?? a.label;
      return {
        key: a.key, label, hint: hintOf[a.key] ?? '', value: a.count, oldestAt: a.oldestAt, aged: a.aged,
        list: a.list?.tab ? `tab:${a.list.tab}` : a.list?.queue ? `queue:${a.list.queue}` : undefined,
        open: () => a.team ? nav.navigate('Team')
          : a.calendar
          ? nav.navigate('Calendar', { homeQueue: a.calendar, scope: effectiveScope, label })
          : nav.navigate('LeadsList', { ...(a.list?.tab ? { tab: a.list.tab as LeadTab } : {}), ...(a.list?.queue ? { queue: a.list.queue as LeadQueue } : {}), ...(a.list?.queue === 'unassigned' ? {} : scopeNav), label }),
      };
    }),
    ...(wide ? [{ key: 'urgent', label: t(lang, 'urgentTile'), hint: undefined, value: urgentCount, open: undefined }] : []),
  ].filter((m) => m.value > 0) : entry || !data ? [] : [
    ...(effectiveScope === 'agency' ? [{ key: 'unassigned', list: 'queue:unassigned', label: t(lang, 'kpiUnassigned'), hint: t(lang, 'kpiUnassignedHint'), value: data.unassigned ?? 0, open: () => nav.navigate('LeadsList', { queue: 'unassigned' }) }] : []),
    { key: 'waiting', list: 'queue:waiting-over-1h', label: t(lang, 'kpiWaiting'), hint: t(lang, 'kpiWaitingHint'), value: data.waitingOver1h ?? 0, open: () => nav.navigate('LeadsList', { queue: 'waiting-over-1h', ...scopeNav }) },
    ...(data.viewingsToday ? [{ key: 'viewings', label: lang === 'ar' ? 'معاينات النهارده' : 'Today’s showings', hint: lang === 'ar' ? 'مجدولة لباقي اليوم' : 'Still ahead today', value: data.viewingsToday, open: () => nav.navigate('Calendar', { homeQueue: 'today', scope: effectiveScope, label: lang === 'ar' ? 'معاينات النهارده' : 'Today’s showings' }) }] : []),
    ...(data.overdueViewings ? [{ key: 'overdueViewings', label: t(lang, 'sr_title'), hint: t(lang, 'shShowingOverdueHint'), value: data.overdueViewings, open: () => nav.navigate('Calendar', { homeQueue: 'overdue', scope: effectiveScope, label: t(lang, 'sr_title') }) }] : []),
    { key: 'calls', list: 'tab:calls_today', label: t(lang, 'kpiFollowUps'), hint: t(lang, 'kpiFollowUpsHint'), value: data.calls ?? 0, open: () => nav.navigate('LeadsList', { tab: 'calls_today', ...scopeNav }) },
    { key: 'late', list: 'tab:overdue_calls', label: t(lang, 'kpiLate'), hint: t(lang, 'kpiLateHint'), value: data.overdue ?? 0, open: () => nav.navigate('LeadsList', { tab: 'overdue_calls', ...scopeNav }) },
    ...(wide ? [{ key: 'urgent', label: t(lang, 'urgentTile'), hint: undefined, value: urgentCount, open: undefined }] : []),
  ].filter((m) => m.value > 0);
  const nextStep = nextStepForRole(broker?.role, lang);
  const runNextStep = () => {
    if (nextStep.action === 'add-unit') nav.navigate('AddUnit');
    else if (nextStep.action === 'share-unit') nav.navigate('UnitsList', {});
    else nav.navigate('LeadsList', { tab: 'all' });
  };

  const heading = t(lang, 'sh_headEntry');
  const completed = data?.completed;
  const summary = completed === undefined ? null
    : t(lang, entry ? 'sh_doneEntry' : manager ? 'sh_doneMgr' : 'sh_doneBroker').replace('{n}', n(completed));
  const refresh = all ? overdue : home;
  const loading = all ? overdue.isPending : home.isPending && Boolean(broker?.id);
  const failed = refresh.isError && !refresh.data;
  const listOf = (a: SearchHomePriority['action']) => a.kind === 'queue' ? `queue:${a.queue}` : a.kind === 'leads_tab' ? `tab:${a.tab}` : undefined;
  const priorityOf = (list?: string) => list ? decisions.find(({ p }) => listOf(p.action) === list) : undefined;
  const column: HomeColumn = entry ? 'entry' : isSolo ? 'solo' : effectiveScope === 'me' ? 'broker' : effectiveScope === 'team' ? 'team' : 'company';
  const shown = (id: string) => !hiddenSlot(column, slotOf(id));
  const expiredLeases = data?.expiredLeases ?? 0;
  const soonLeases = data?.leasesSoon ?? decisions.find(({ p }) => p.id === 'leases-soon')?.p.count ?? 0;
  const unassignedLeases = data?.unassignedLeases ?? 0;
  const hasLeases = !entry && (expiredLeases > 0 || soonLeases > 0 || unassignedLeases > 0);
  const leaseUrgent = expiredLeases > 0 || (soonLeases > 0 && data?.nearestLeaseDays != null && data.nearestLeaseDays <= 7);
  const tileMetrics = metrics.filter((m) => shown(m.key) && (!hasLeases || slotOf(m.key) !== 'leases'));
  // A priority with the same list as a number tile is that tile; any other gets a tile of its own.
  const unmatched = decisions.filter((d) => shown(d.p.id) && (!hasLeases || slotOf(d.p.id) !== 'leases') && !tileMetrics.some((m) => 'list' in m && priorityOf(m.list) === d));
  // The live card already is the unassigned tile when it counts the same leads; a different number keeps the tile.
  const live = data?.liveLeads;
  const allTiles: HomeTile[] = entry ? [] : [
    ...tileMetrics.map((m) => {
      const d = 'list' in m ? priorityOf(m.list) : undefined;
      return { slot: slotOf(m.key), aged: 'aged' in m ? m.aged : undefined, urgent: d?.p.urgency === 'high', dayLate: m.key === 'waiting' && Number(data?.waitingOver24h ?? d?.p.extra?.over24h) > 0, m, d };
    }),
    ...unmatched.map((d) => ({ slot: slotOf(d.p.id), aged: d.p.aged, urgent: d.p.urgency === 'high', dayLate: d.p.id === 'uncontacted-old' || Number(d.p.extra?.over24h) > 0, d })),
  ];
  const liveTile = allTiles.find((x) => live?.kind === 'assign' && x.slot === 'unassigned' && (x.m ? x.m.value : x.d?.p.count) === live.total);
  const tiles: HomeTile[] = [
    ...allTiles.filter((x) => x !== liveTile),
    ...(hasLeases ? [{ slot: 'leases', urgent: leaseUrgent }] : []),
  ];
  // The hidden tile's "ask the assistant" moves to the card.
  const liveAsk = liveTile?.d?.v.prompt && onTryPrompt ? liveTile.d : undefined;
  const sections = arrange(column, tiles);
  const priorityCount = new Set(sections.urgent.map(({ slot }) => slot)).size;
  const priorityLabel = lang === 'ar'
    ? `حاجات عاجلة · ${n(priorityCount)}`
    : `${n(priorityCount)} urgent ${priorityCount === 1 ? 'category' : 'categories'}`;
  // Pull to refresh: local state so the spinner shows at once, and the active Today queries (home included) reload.
  const pullRefresh = async () => {
    setPulling(true);
    try {
      await Promise.all([
        queries.refetchQueries({ queryKey: ['today'], type: 'active' }),
        queries.refetchQueries({ queryKey: ['usage'], type: 'active' }),
      ]);
    } finally {
      setPulling(false);
    }
  };
  const [starterDismissed, dismissStarter] = useStarterDismissed(broker?.id);
  const meQ = useQuery({ queryKey: ['me'], queryFn: ({ signal }) => api.me(signal), staleTime: 60_000 });
  const canViewQuota = rights.manager || rights.agencyOwner;
  const usageQ = useQuery(usageOptions(canViewQuota));
  const onboarding = meQ.data?.onboarding;
  const allowance = canViewQuota ? usageQ.data?.allowance : undefined;
  const trialDaysLeft = useMemo(() => {
    if (allowance?.source !== 'trial' || !allowance.until) return null;
    return Math.max(0, Math.ceil((new Date(allowance.until).getTime() - Date.now()) / 86_400_000));
  }, [allowance]);

  const ageNote = (p: SearchHomePriority) => {
    const age = ageLabel(p.oldestAt ?? p.lead?.dueAt, lang);
    return age ? `${t(lang, 'pc_oldest')} ${age}` : undefined;
  };
  const tileHint = (id: string, title: string, details: (string | undefined | null)[]) => {
    const hint = details.filter(Boolean).join('\n');
    if (!hint) return null;
    return (
      <Pressable testID={`${id}-hint`} accessibilityRole="button" accessibilityLabel={(lang === 'ar' ? 'شرح ' : 'About ') + title}
        onPress={() => setTileSheet({ title, hint })} style={styles.info}>
        <Icon name="help" size={18} color={colors.primaryInk} />
      </Pressable>
    );
  };
  const actionFooter = (d: Decision | undefined, title: string, hint?: string, metric = false) => {
    if (!d) return null;
    const canAct = !isSolo && hasLeadActions(d.p);
    const canAsk = d.v.prompt && onTryPrompt && (metric || !d.v.chatFirst);
    if (!canAct && !canAsk) return null;
    const label = !canAct ? t(lang, 'pc_ask')
      : d.p.id === 'unassigned' ? (lang === 'ar' ? 'وزّع الليدز' : 'Assign leads')
      : d.p.id === 'overdue' && d.p.count > 1 ? (lang === 'ar' ? 'نبّه الفريق' : 'Nudge team')
      : (lang === 'ar' ? 'نبّه البروكر' : 'Nudge broker');
    return (
      <Pressable testID={`${d.v.testID}-menu`} accessibilityRole="button" accessibilityLabel={`${label} · ${title}`}
        onPress={() => setTileSheet({ title, hint, d })} style={[styles.tileFooter, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
        <Text variant="bodySm" style={[styles.footerLabel, { color: colors.primaryInk }]}>{label}</Text>
        <Icon name="chevron-down" size={16} color={colors.primaryInk} />
      </Pressable>
    );
  };

  const breakdownAsk: ChoiceAsk | null = breakdown?.p.byBroker ? {
    title: breakdown.v.title,
    body: t(lang, 'sh_byBroker'),
    actions: [...(breakdown.all ? [{ label: t(lang, 'homeSeeAllN').replace('{n}', n(breakdown.p.count)), testID: 'breakdown-all', onPress: breakdown.all }] : []), ...breakdown.p.byBroker.map((b) => {
      const name = b.id === 'none' ? t(lang, 'unassigned') : b.name;
      // The list carries no roles: only the viewer's own is known (an owner shows no photo). Unassigned is not a person.
      const role = b.id === 'none' ? undefined : b.id === broker?.id ? broker?.role : '';
      return {
        label: name, testID: `breakdown-${b.id}`, onPress: () => openBrokerLeads(breakdown.p, b.id, `${breakdown.v.title} · ${name}`),
        render: (press: () => void) => <ChoiceButton testID={`breakdown-${b.id}`} label={name} value={n(b.count)} role={role} onPress={press} />,
      };
    })],
  } : null;

  const todayBrief = failed ? undefined : {
      ops: Boolean(data?.ops) || hasPriority('waiting-over-1h') || hasPriority('overdue'),
      units: entry && Boolean(data?.units),
      viewing: null,
      approvalsAccess: hasPriority('approvals'),
      approvalsNames: hasPriority('owner-names'),
      commissions: hasPriority('commissions'),
      leases: hasLeases || data?.nearestLeaseDays !== undefined,
  };
  const requestsOf = (id: string): RequestKind | null => (id === 'approvals' || id === 'owner-names' ? id : null);
  const requestTile = (d: Decision) => {
    const kind = requestsOf(d.p.id);
    if (!kind) return null;
    const copy = homeTileCopy(d.p.id, lang);
    const title = copy.title ?? d.v.title;
    return (
      <>
      <KpiTile testID={d.v.testID} compact label={title} value={n(d.p.count)} tone="warn"
        onPress={() => setTileSheet({ title, hint: copy.hint, d, request: kind })}
        footer={<Pressable testID={`${d.v.testID}-menu`} accessibilityRole="button"
          onPress={() => setTileSheet({ title, hint: copy.hint, d, request: kind })}
          style={[styles.tileFooter, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
          <Text variant="bodySm" style={[styles.footerLabel, { color: colors.primaryInk }]}>{lang === 'ar' ? 'راجع الطلبات' : 'Review requests'}</Text>
          <Icon name="chevron-down" size={16} color={colors.primaryInk} />
        </Pressable>} />
      {tileHint(d.v.testID, title, [copy.hint ?? d.p.why, ageNote(d.p)])}
      </>
    );
  };
  const tileCell = ({ m, d, slot }: HomeTile) => {
    if (slot === 'leases' && hasLeases) {
      const title = lang === 'ar' ? 'عقود الإيجار' : 'Leases';
      const hint = lang === 'ar'
        ? 'العقود اللي لسه محتاجة متابعة. «انتهت» يعني تاريخ الانتهاء فات، و«قربت تنتهي» من النهارده لحد ٩٠ يوم. العقد بيظهر في العاجل لو انتهى أو فاضل عليه أسبوع أو أقل.'
        : 'Unresolved leases only. Expired means before today. Ending soon covers today through the next 90 days. Expired leases and those due within a week are urgent.';
      return (
        <View key="leases" style={[styles.metricCell, styles.wideCell]}>
          <Card testID="home-leases" style={styles.sheetContent}>
            <Text accessibilityRole="header" variant="body" weight="bold" style={{ color: colors.text }}>{title}</Text>
            <Pressable testID="home-leases-hint" accessibilityRole="button" accessibilityLabel={lang === 'ar' ? 'شرح عقود الإيجار' : 'About leases'}
              onPress={() => setTileSheet({ title, hint, leaseReport: Boolean(soonLeases && onTryPrompt && (effectiveScope === 'agency' || (effectiveScope === 'me' && (isSolo || !manager && !teamLead)))) })}
              style={styles.info}>
              <Icon name="help" size={18} color={colors.primaryInk} />
            </Pressable>
            <View style={styles.metrics}>
              {expiredLeases > 0 ? <View style={styles.metricCell}><Button home size="sm" variant="critical" testID="home-leases-expired"
                label={`${lang === 'ar' ? 'عقود انتهت' : 'Expired'} (${n(expiredLeases)})`}
                onPress={() => nav.navigate('Leases', { expired: true, scope: effectiveScope })} /></View> : null}
              {soonLeases > 0 ? <View style={styles.metricCell}><Button home size="sm" variant="quiet" testID="home-leases-soon"
                label={`${lang === 'ar' ? 'عقود قربت تنتهي' : 'Ending soon'} (${n(soonLeases)})`}
                onPress={() => nav.navigate('Leases', { soon: true, scope: effectiveScope })} /></View> : null}
              {unassignedLeases > 0 ? <View style={styles.metricCell}><Button home size="sm" variant="warn" testID="home-leases-unassigned"
                label={`${t(lang, 'leaseUnassigned')} (${n(unassignedLeases)})`}
                onPress={() => nav.navigate('Leases', { unassigned: true })} /></View> : null}
            </View>
          </Card>
        </View>
      );
    }
    if (m) {
      const open = d?.p.byBroker?.length && !isSolo && m.open
        ? () => { usage('home_priority_tapped', true, undefined, { screen: d.p.id }); setBreakdown({ p: d.p, v: { ...d.v, title: m.label }, all: m.open }); }
        : m.open;
      // Past showings with no result are a card of their own, answered in place.
      if (m.key === 'overdue_viewings' && m.open) return (
        <View key={m.key} style={[styles.metricCell, styles.wideCell]}>
          <ShowingResultsPanel scope={effectiveScope} lang={lang} total={m.value} onSeeAll={m.open} />
          {actionFooter(d, t(lang, 'sr_title'), m.hint, true)}
        </View>
      );
      const oldest = 'oldestAt' in m ? ageLabel(m.oldestAt, lang) : undefined;
      const copy = homeTileCopy(m.key, lang);
      const title = copy.title ?? m.label;
      const hint = copy.hint ?? m.hint;
      return (
        <View key={m.key} style={styles.metricCell}>
          <KpiTile testID={`home-metric-${m.key}`} compact label={title} value={n(m.value)} onPress={open}
            tone={['late', 'waiting', 'overdue_calls', 'overdue_viewings'].includes(m.key) ? 'critical' : m.key === 'unassigned' ? 'warn' : 'neutral'}
            footer={actionFooter(d, title, hint, true)} />
          {tileHint(`home-metric-${m.key}`, title, [
            hint, d?.p.id === 'overdue' ? null : d?.v.detail,
            d ? ageNote(d.p) : oldest ? `${t(lang, 'pc_oldest')} ${oldest}` : undefined,
            t(lang, 'hxLiveCount').replace(/^\. /, ''),
          ])}
        </View>
      );
    }
    if (!d) return null;
    const { p, v } = d;
    const copy = homeTileCopy(p.id, lang);
    const title = p.id === 'intake' || p.id === 'intake-failed' ? v.title : copy.title ?? v.title;
    return (
      <View key={v.testID} style={styles.metricCell}>
        {requestsOf(p.id) ? requestTile(d) : (
          <>
            <KpiTile testID={v.testID} compact label={title} value={n(p.count)} icon={copy.hint || p.why || v.detail || ageNote(p) ? undefined : v.icon}
              tone={p.urgency === 'high' ? 'critical' : p.urgency === 'medium' ? 'warn' : 'neutral'}
              onPress={() => openPriorityAction(p, v)} footer={p.id === 'intake' || p.id === 'intake-failed' ? (
                <View>
                  {v.detail ? <Text variant="bodySm" style={{ color: colors.muted }}>{v.detail}</Text> : null}
                <Pressable accessibilityRole="button" onPress={() => openPriorityAction(p, v)} style={[styles.tileFooter, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}>
                  <Text variant="bodySm" style={[styles.footerLabel, { color: colors.primaryInk }]}>{p.id === 'intake-failed' ? (lang === 'ar' ? 'راجع الطلبات' : 'Review submissions') : (lang === 'ar' ? 'راجع الربط' : 'Review connection')}</Text>
                  <Chevron rtl={lang === 'ar'} color={colors.primaryInk} />
                </Pressable>
                </View>
              ) : actionFooter(d, title, copy.hint)} />
            {tileHint(v.testID, title, [copy.hint || p.why, v.detail, ageNote(p)])}
          </>
        )}
      </View>
    );
  };
  // Data entry has no number tiles, only the name changes they may decide.
  const entryNames = entry ? viewsOf((data?.priorities ?? []).filter((p) => p.id === 'owner-names'))[0] : undefined;
  // Re-evaluate on Home refresh, keeping positions steady during local interactions.
  const untilViewing = next?.at ? Date.parse(next.at) - home.dataUpdatedAt : Infinity;
  const imminent = untilViewing >= 0 && untilViewing <= 60 * 60_000;
  const agendaLater = (column === 'company' || column === 'team') && !imminent;
  const agenda = !all && (!ownerView || imminent) ? <TodayDetails suppressLoading={loading} entry={entry} scope={effectiveScope} brief={todayBrief} part="agenda" /> : null;
  // Team numbers: the window switch sits with the figures it changes. Commission and finance live on Dashboard (Dec 18).
  const performance = !entry ? <>
      {data?.newLeadsSeries ? (
        <SegmentedControl testID="home-leads-window" value={leadWindow} onChange={setLeadWindow}
          options={[
            { value: 'today', label: t(lang, 'todayShort') },
            { value: 'week', label: t(lang, 'weekShort') },
            { value: 'month', label: t(lang, 'monthShort') },
          ]} />
      ) : null}
      {hasFinancials && data?.newLeadsSeries ? (() => {
        const series = data.newLeadsSeries[leadWindow];
        const range = { from: series.from, to: series.to };
        const ar = lang === 'ar';
        const explanation = t(lang, 'hxDealsExplain');
        const keys = ['primary', 'resale', 'leases'] as const;
        const names = ar ? ['مبيعات برايمري', 'مبيعات ريسيل', 'عقود إيجار'] : ['Primary sales', 'Resale sales', 'Leases signed'];
        const closings = data.closings;
        return <PerformanceGrid lang={lang} cards={[
          ...(hasFinancials ? [{ key: 'leads', title: t(lang, 'newLeadsChart'), ...series,
            explanation: t(lang, 'hxLeadsExplain'),
            open: () => nav.navigate('LeadsList', { tab: 'all', ...scopeNav, period: { days: 'custom', ...range } }) }] : []),
          ...(closings ? keys.map((key, index) => ({
            key, title: names[index], total: closings[key].total, previous: closings[key].previous, explanation,
            open: () => nav.navigate('Deals', { ...range, closedOnly: true, closingScope: effectiveScope,
              dealType: key === 'leases' ? 'rent' : 'sale', market: key === 'leases' ? undefined : key }),
          })) : []),
        ]} />;
      })() : null}
      {data?.targetProgress ? <MonthlyTargetCard lang={lang} target={data.targetProgress} open={(kind) => {
        const target = data.targetProgress;
        if (target) nav.navigate('Deals', {
          from: target.from, to: target.to, closedOnly: true,
          brokerId: target.scope === 'personal' ? broker?.id : undefined,
          brokerRole: kind === 'commission' ? 'participant' : 'closer',
        });
      }} /> : null}
      {!hasFinancials && data?.newLeadsSeries ? <HeroMetricCard testID="home-new-leads-chart" title={t(lang, 'newLeadsChart')}
        value={n(data.newLeadsSeries[leadWindow].total)} values={data.newLeadsSeries[leadWindow].values}
        footer={<Pressable accessibilityRole="button" accessibilityLabel={t(lang, 'hxAboutPrefix') + t(lang, 'newLeadsChart')} hitSlop={10}
          onPress={() => toast(t(lang, 'newLeadsChart') + '\n' + t(lang, 'hxLeadsExplain'))}>
          <Text style={{ color: colors.onPrimary }}>ⓘ</Text>
        </Pressable>}
        onPress={() => { const series = data.newLeadsSeries?.[leadWindow]; if (series) nav.navigate('LeadsList', { tab: 'all', ...scopeNav, period: { days: 'custom', from: series.from, to: series.to } }); }}
      /> : null}
    </> : null;
  const scopeSwitch = !all && ((broker?.role === 'owner' && !isSolo && !(scope === 'agency' && data?.scope === 'me')) || broker?.role === 'team_lead') ? (
    <SegmentedControl testID="home-scope" value={effectiveScope} onChange={setScope}
      options={broker?.role === 'owner'
        ? [{ value: 'agency', label: t(lang, 'scopeAgency') }, { value: 'me', label: t(lang, 'scopeMe') }]
        : [{ value: 'team', label: t(lang, 'scopeTeam') }, { value: 'me', label: t(lang, 'scopeMe') }]} />
  ) : null;
  const ready = !all && !loading && !failed;
  const restTitle = attention ? `${t(lang, 'hxAttention')} · ${attention.scopeName}` : t(lang, 'sh_rightNow');
  const titles: Record<SectionId, string | null> = {
    today: todayShown ? t(lang, 'sh_secToday') : null,
    urgent: ready && sections.urgent.length ? t(lang, 'pc_urgent') : null,
    rest: ready && sections.rest.length ? restTitle : null,
    perf: !all && !entry && data?.newLeadsSeries ? t(lang, 'sh_secPerf') : null,
  };
  const first = (['today', 'urgent', 'rest'] as const).find((id) => titles[id]);
  const current = passed && titles[passed] ? passed : first;
  const barTitle = !entry && current ? titles[current] : null;
  return (
    <View ref={pageRef} style={styles.page} onLayout={() => pageRef.current?.measureInWindow?.((_x, y) => setPageY(y || 0))}>
    <WashFade offset={pageY} />
    <ScrollView ref={scrollRef} testID="search-home" keyboardShouldPersistTaps="handled" alwaysBounceVertical contentContainerStyle={styles.content}
      onLayout={(e) => onViewportHeight?.(e.nativeEvent.layout.height)}
      stickyHeaderIndices={[1]} onScroll={onScroll} scrollEventThrottle={16}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={pullRefresh} />}>
      <View style={styles.intro}>
      <View style={styles.topRow}>
        <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{date}</Text>
        {trialDaysLeft !== null ? (
          <Pressable testID="trial-status-pill" accessibilityRole="button" onPress={() => nav.navigate('Usage')} style={[styles.trialPill, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text variant="caption" weight="bold" style={{ color: trialDaysLeft <= 3 ? colors.warn : colors.muted }}>
              {`${t(lang, 'trialPill')} · ${n(trialDaysLeft)}${t(lang, 'sh_daysShort')}`}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Text accessibilityRole="header" variant="title" style={{ color: colors.text }}>{greeting}{name ? t(lang, 'sh_withName').replace('{n}', name) : ''}</Text>
      {!all && trialDaysLeft !== null && allowance?.units && allowance.credits ? (
        <Text testID="trial-quota" variant="bodySm" style={{ color: colors.muted }}>
          {lang === 'ar'
            ? `فاضل ${n(Math.max(0, allowance.units.limit - allowance.units.used))} وحدة و${n(Math.max(0, allowance.credits.limit - allowance.credits.used))} رصيد للذكاء الاصطناعي`
            : `${n(Math.max(0, allowance.units.limit - allowance.units.used))} units and ${n(Math.max(0, allowance.credits.limit - allowance.credits.used))} AI credits left`}
        </Text>
      ) : null}
      {!all ? invitation : null}
      {!all && !starterDismissed && onboarding ? (
        <StarterCard
          onboarding={onboarding}
          optionalTelegram={trialDaysLeft !== null && rights.agencyOwner}
          onAddUnit={() => nav.navigate('AddUnit')}
          onShareSample={() => nav.navigate('UnitsList', {})}
          onConnectTelegram={() => nav.navigate('ConnectTelegram')}
          onAsk={() => (nav.navigate as (...a: unknown[]) => void)('Tabs', { screen: 'Search', params: { at: Date.now() } })}
          onAddPhotos={() => nav.navigate('UnitsList', { missingPhotos: true })}
          onDismiss={dismissStarter}
        />
      ) : null}
      {!entry && !all && !loading && !failed && data ? (
        <Text testID="home-decisions" variant="body" style={{ color: colors.muted }}>{priorityCount ? priorityLabel : tiles.length || live?.total
          ? (lang === 'ar' ? 'مفيش حاجة عاجلة دلوقتي' : 'No urgent categories right now') : t(lang, 'pc_sumClear')}</Text>
      ) : null}
      {!all && entry && data ? <Button home variant={expiredLeases > 0 ? 'critical' : 'secondary'} icon="key" testID="home-entry-leases"
        label={expiredLeases + soonLeases > 0 ? `${lang === 'ar' ? 'عقود محتاجة متابعة' : 'Leases to follow up'} (${n(expiredLeases + soonLeases)})` : t(lang, 'leasesTitle')} onPress={() => nav.navigate('Leases')} /> : null}
      {!all && entry && data?.unitsAdded ? <HeroMetricCard
        title={lang === 'ar' ? 'وحدات اتضافت ولسه متاحة' : 'Active units added'}
        value={n(data.unitsAdded.total)}
        headerRight={<SegmentedControl inverted value={leadWindow} onChange={setLeadWindow} options={[
          { value: 'today', label: t(lang, 'todayShort') },
          { value: 'week', label: t(lang, 'weekShort') },
          { value: 'month', label: t(lang, 'monthShort') },
        ]} />}
        onPress={() => nav.navigate('UnitsList', { addedFrom: data.unitsAdded?.from, addedTo: data.unitsAdded?.to })}
      /> : null}
      </View>
      {/* The sticky header moves its child's own style to a wrapper, so the row is one level in. */}
      <View testID="home-bar" onLayout={(e) => { barY.current = e.nativeEvent.layout.y; }}>
      <View style={[styles.bar, !barTitle && !scopeSwitch && styles.barEmpty, stuck && [styles.barStuck, { backgroundColor: colors.headerSolid }]]}>
        {stuck ? <WashBlob offset={pageY} /> : null}
        <View style={styles.barTitle}>
          {barTitle ? (
            <Animated.View key={barTitle} entering={reducedMotion ? undefined : FadeInDown.duration(DURATION.base)}>
              <Text testID={current === 'rest' ? 'home-attention-title' : 'home-bar-title'} accessibilityRole="header" variant="body" weight="bold" numberOfLines={1} style={{ color: colors.text }}>{barTitle}</Text>
            </Animated.View>
          ) : null}
        </View>
        {scopeSwitch}
      </View>
      </View>
      <View style={styles.section} onLayout={(e) => { mark('today')(e); setTodayShown(e.nativeEvent.layout.height > 0); }}>
        {!all ? <TodayDetails suppressLoading={loading} entry={entry} scope={effectiveScope} brief={todayBrief} part="alerts" /> : null}
        {!all && !entry && data?.liveLeads ? <LiveLeadsCard live={data.liveLeads} lang={lang} mineId={manager && effectiveScope === 'me' ? broker?.id : undefined}
          onAsk={liveAsk ? () => askAbout(liveAsk.p, liveAsk.v) : undefined} /> : null}
        {agendaLater ? null : agenda}
      </View>
      {!all && entryNames ? <View style={styles.section}>{requestTile(entryNames)}</View> : null}
      {!all && !loading && !failed && sections.urgent.length ? (
        <View testID="home-urgent" style={styles.section} onLayout={mark('urgent')}>
          {first !== 'urgent' || entry ? <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{t(lang, 'pc_urgent')}</Text> : null}
          <View style={styles.metrics}>{sections.urgent.map(tileCell)}</View>
        </View>
      ) : null}
      {agendaLater ? agenda : null}
      {!all && !loading && !failed && sections.rest.length ? (
        <View testID="home-metrics-wrap" style={styles.section} onLayout={mark('rest')}>
          {first !== 'rest' ? <View style={styles.sectionHead}>
            {attention ? <Text testID="home-attention-title" accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{restTitle}</Text>
              : <UrgencyBadge testID="metrics-right-now" tone="neutral" label={restTitle} />}
          </View> : null}
          <View testID="home-metrics" style={styles.metrics}>{sections.rest.map(tileCell)}</View>
        </View>
      ) : null}
      {/* Under the follow-up tiles: the window switch does not change them. */}
      {!all && ownerView ? <View style={styles.section} onLayout={mark('perf')}>{performance}</View> : null}
      {!all && entry && localDraft.data ? <HomeRow icon="units"
        title={lang === 'ar' ? 'كمّل مسودة الوحدة' : 'Resume unit draft'}
        detail={lang === 'ar' ? 'مسودة محفوظة على الجهاز ده' : 'Draft saved on this device'} value="1"
        onPress={() => nav.navigate('AddUnit')} /> : null}
      {!all ? <ColdCallCard lang={lang} due={data?.coldCallDue} campaigns={data?.coldCallCampaigns} outputs={data?.coldOutputs} /> : null}
      {summary && !all ? <Text style={{ color: colors.muted }}>{summary}</Text> : null}
      <View style={styles.brief}>
        {!loading && !failed && entry && total > 0 ? <>
          <HomeRow testID="home-overdue-total" title={heading} value={n(total)} icon="units" featured />
          {!all ? <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{t(lang, 'sh_longest')}</Text> : null}
        </> : null}
        {loading ? <Card style={styles.loading}><ActivityIndicator accessibilityLabel={t(lang, 'loading')} color={colors.spinner} /></Card> :
          failed ? row('home-retry', t(lang, 'sh_retry'), () => { refresh.refetch(); }) :
          entry ? <>{rows}</> :
          tiles.length || live?.total ? null :
            <Card testID="home-all-clear" style={styles.clear}>
              <Icon name="check" size={20} color={colors.primaryInk} />
              <Text variant="body" weight="bold" style={{ color: colors.text }}>{allClearLine(lang)}</Text>
              <PressableScale testID="home-next-step" onPress={runNextStep} style={[styles.nextBtn, { backgroundColor: colors.primary }]}>
                <Text variant="bodySm" weight="bold" style={{ color: colors.onPrimary }}>{nextStep.label}</Text>
              </PressableScale>
            </Card>}
        {entry && !all && total > 0 ? row('home-all-units',
          t(lang, data?.legacy ? 'openUnits' : 'sh_viewAllOverdue'),
          () => { if (data?.legacy) nav.navigate('UnitsList', { old: true }); else setAll(true); }) : null}
        {all && overdue.hasNextPage ? row('home-more-units', overdue.isFetchingNextPage ? t(lang, 'loading') : t(lang, 'sh_moreUnits'),
          () => { if (!overdue.isFetchingNextPage) overdue.fetchNextPage(); }) : null}
        {all ? row('home-back', t(lang, 'sh_back'), () => setAll(false)) : null}
      </View>
      {!all ? <TodayDetails suppressLoading={loading} entry={entry} scope={effectiveScope} brief={todayBrief} part="rest" /> : null}
      {!all && !ownerView ? <View style={styles.section} onLayout={mark('perf')}>{performance}</View> : null}
      {!all && data?.leadStages ? (
        <Button home testID="home-open-dashboard" size="sm" variant="secondary" label={t(lang, 'dashboard')} onPress={() => {
          if (data.leadStages) nav.navigate('Dashboard', { from: data.leadStages.from, to: data.leadStages.to, tab: 'pipeline', scope: data.scope === 'me' && broker?.id ? 'broker:' + broker.id : undefined });
        }} />
      ) : null}
      {!all ? children : null}
      <Sheet visible={Boolean(tileSheet)} onClose={() => setTileSheet(null)} title={tileSheet?.title} testID="home-tile-sheet">
        <ScrollView contentContainerStyle={styles.sheetContent}>
          {tileSheet?.hint ? <Text variant="bodySm" style={{ color: colors.muted }}>{tileSheet.hint}</Text> : null}
          {tileSheet?.d && (tileSheet.d.p.id === 'intake' || tileSheet.d.p.id === 'intake-failed') ? <>
            {failedIntakeChannels(tileSheet.d.p).map(c => <Text key={c.id} variant="body">{c.name} · {n(c.count)}</Text>)}
            {intakeChannels(tileSheet.d.p).map(c => <View key={c.id}>
              <Text variant="body">{c.name}</Text>
              <Text variant="bodySm" style={{ color: colors.muted }}>{intakeReason(c.reason, lang)}</Text>
            </View>)}
            <Text variant="bodySm" style={{ color: colors.muted }}>{tileSheet.d.p.id === 'intake-failed'
              ? (lang === 'ar' ? 'دي طلبات فشلت خلال آخر 24 ساعة. لو المشكلة مستمرة، تواصل مع الدعم.' : 'These submissions failed in the last 24 hours. Contact support if the issue continues.')
              : (lang === 'ar' ? 'لو الربط لسه واقف، تواصل مع دعم WehdatHub عشان يوصّل الصفحة تاني.' : 'If the connection is still down, contact WehdatHub support to reconnect the Page.')}</Text>
            <Button home label={lang === 'ar' ? 'تواصل مع الدعم' : 'Contact support'} onPress={() => {
              setTileSheet(null); nav.navigate('SettingsHub', { initialTab: 'support' });
            }} />
          </> : null}
          {tileSheet?.request ? <RequestsPanel kind={tileSheet.request} lang={lang}
            onSeeAll={() => { const kind = tileSheet.request; setTileSheet(null); nav.navigate(kind === 'approvals' ? 'Requests' : 'Owners'); }} /> : null}
          {tileSheet?.leaseReport && onTryPrompt ? <Button home variant="quiet" label={lang === 'ar' ? 'تقرير العقود اللي قربت تنتهي' : 'Ending soon report'} onPress={() => {
            setTileSheet(null); onTryPrompt(t(lang, 'pq_leases'));
          }} /> : null}
          {tileSheet?.d && !tileSheet.request && !isSolo && hasLeadActions(tileSheet.d.p) ? <HomeLeadActions p={tileSheet.d.p} lang={lang} stacked /> : null}
          {tileSheet?.d?.v.prompt && onTryPrompt ? <Button home testID={`${tileSheet.d.v.testID}-ask`} label={lang === 'ar' ? `اعرض تقرير «${tileSheet.d.v.prompt}»` : `View report · ${tileSheet.d.v.prompt}`} variant="quiet" onPress={() => {
            const d = tileSheet.d; setTileSheet(null); if (d) askAbout(d.p, d.v);
          }} /> : null}
        </ScrollView>
        <Button home testID="home-sheet-close" variant="quiet" label={t(lang, 'cancel')} onPress={() => setTileSheet(null)} />
      </Sheet>
      {breakdownAsk ? <ChoiceSheet home ask={breakdownAsk} onClose={() => setBreakdown(null)} cancelLabel={t(lang, 'cancel')} testID="home-breakdown" /> : null}
    </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: 90, gap: spacing.sm, flexGrow: 1 },
  page: { flex: 1 },
  intro: { gap: spacing.sm },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: BAR_HEIGHT, marginHorizontal: -spacing.lg, paddingHorizontal: spacing.lg },
  barEmpty: { minHeight: 0 },
  barStuck: { overflow: 'hidden' },
  barTitle: { flex: 1 },
  info: { position: 'absolute', top: 0, end: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trialPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.sm, minHeight: 44, justifyContent: 'center' },
  brief: { marginTop: spacing.md, gap: spacing.sm },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  sectionTitle: { paddingVertical: spacing.xs },
  loading: { minHeight: 52, justifyContent: 'center' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metricCell: { flexBasis: '48%', flexGrow: 1, gap: spacing.xs },
  footerLabel: { flex: 1 },
  tileFooter: { borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  sheetContent: { gap: spacing.md },
  wideCell: { flexBasis: '100%', minWidth: '100%' },
  clear: { gap: spacing.sm, alignItems: 'flex-start' },
  nextBtn: { minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});

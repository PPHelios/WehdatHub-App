import React, { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE, ApiClientError, type Lang, type LeadQueue, type HomeAssistantContext, type HomeScope, type HomeWindow, type SearchHomeData, type SearchHomePriority } from '@wehdathub/shared';
import { api } from '../api';
import { isEmptyDraft, loadDraft } from '../draft';
import { useAuth } from '../auth';
import { t } from '../i18n';
import { toast } from './Toast';
import { usage } from '../usage';
import type { RootStackParams } from '../navigation';
import { useRightsState } from '../rights';
import { useColumns, useWide } from '../layout';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chevron, Icon, type IconName } from './Icon';
import { Card } from './Card';
import { ColdCallOutputCards } from './ColdCallOutputs';
import { CommissionCollections, CommissionCurrencies, commissionDisplay, currencyLines, FinanceHighlights } from './FinanceHighlights';
import { PerformanceGrid } from './PerformanceGrid';
import { MonthlyTargetCard } from './MonthlyTargetCard';
import { HeroMetricCard, SegmentedControl, Sparkline } from './Charts';
import { PressableScale } from './PressableScale';
import { HomeRow } from './HomeRow';
import { KpiTile, SectionCard, UrgencyBadge } from './SectionCard';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { OldUnitActions } from './TodayCards';
import { StarterCard, useStarterDismissed } from './StarterCard';
import { DecisionCard } from './DecisionCard';
import { HomeLeadActions } from './HomeLeadActions';
import { allClearLine, formatPriority, nextStepForRole, priorityPrompt, priorityTitle, type PriorityView } from '../assistant/priorityCopy';
import { TodayCall, TodayDetails } from './TodayDetails';

interface DiscoveryTip {
  id: string;
  label: string;
  query: string;
  icon: IconName;
}

function ageLabel(iso: string | null | undefined, lang: Lang): string | undefined {
  if (!iso) return undefined;
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (!Number.isFinite(mins)) return undefined;
  if (mins < 60) return lang === 'ar' ? `منذ ${mins} د` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'ar' ? `منذ ${hrs} س` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return lang === 'ar' ? `منذ ${days} يوم` : `${days}d ago`;
}

const TIPS_STORAGE_PREFIX = 'wehdathub.learnedTips';

function tipsForRole(
  role: string | undefined,
  lang: Lang,
  gates: { canTeam: boolean; canSources: boolean; canWinLoss: boolean; isSolo: boolean },
): DiscoveryTip[] {
  const r = (role ?? '').toLowerCase();
  if (r === 'data_entry') {
    return [
      { id: 'de-confirm', icon: 'units', label: t(lang, 'sh_tipConfirm'), query: t(lang, 'sh_qConfirm') },
    ];
  }
  if (r === 'owner' || r === 'manager' || r === 'admin') {
    return [
      { id: 'mgr-overdue', icon: 'bell', label: priorityTitle('overdue', lang), query: priorityPrompt('overdue', lang) ?? '' },
      ...(gates.canTeam && !gates.isSolo ? [{ id: 'mgr-team', icon: 'team' as const, label: t(lang, 'sh_tipTeam'), query: t(lang, 'sh_qTeam') }] : []),
      { id: 'mgr-dashboard', icon: 'dashboard', label: t(lang, gates.isSolo ? 'sh_tipStats' : 'sh_tipAgency'), query: t(lang, gates.isSolo ? 'sh_qStats' : 'sh_qAgency') },
      ...(gates.canSources && !gates.isSolo ? [{ id: 'mgr-sources', icon: 'link' as const, label: t(lang, 'sh_tipSources'), query: t(lang, 'sh_qSources') }] : []),
      ...(gates.canWinLoss && !gates.isSolo ? [{ id: 'mgr-losses', icon: 'chart' as const, label: t(lang, 'sh_tipLosses'), query: t(lang, 'sh_qLosses') }] : []),
    ];
  }
  if (r === 'team_lead') {
    return [
      { id: 'tl-overdue', icon: 'bell', label: priorityTitle('overdue', lang), query: priorityPrompt('overdue', lang) ?? '' },
      { id: 'tl-uncontacted', icon: 'leads', label: t(lang, 'pq_newLeads'), query: priorityPrompt('new-leads', lang) ?? '' },
      { id: 'tl-resale', icon: 'search', label: t(lang, 'sh_tipVilla'), query: t(lang, 'sh_qVilla') },
    ];
  }
  return [
    { id: 'brk-today', icon: 'chat', label: t(lang, 'sh_tipFollow'), query: t(lang, 'sh_qFollow') },
    { id: 'brk-resale', icon: 'search', label: t(lang, 'sh_tipApt'), query: t(lang, 'sh_qApt') },
  ];
}

/** Whose numbers Home starts with: owner/manager Agency, team lead Team, broker Me (the server clamps to what the role may see). */
export const defaultHomeScope = (role?: string): HomeScope => (role === 'team_lead' ? 'team' : ['owner', 'manager', 'admin'].includes(role ?? '') ? 'agency' : 'me');

export function SearchHome({ openQueue, onTryPrompt, invitation, children, onHomeContext, leadWindow, setLeadWindow, scope, setScope }: {
  // Held by the parent: Home is unmounted while a chat shows and must come back with the same window and scope.
  leadWindow: HomeWindow; setLeadWindow: (value: HomeWindow) => void;
  scope: HomeScope; setScope: (value: HomeScope) => void;
  onHomeContext?: (context: HomeAssistantContext) => void;
  openQueue: (queue: LeadQueue) => void;
  onTryPrompt?: (prompt: string) => void;
  invitation?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const broker = useAuth((s) => s.broker);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const focused = useIsFocused();
  const lang: Lang = broker?.lang === 'en' ? 'en' : 'ar';
  const locale = lang === 'ar' ? AR_LOCALE : 'en-GB';
  const n = (value: number) => value.toLocaleString(locale);
  const [all, setAll] = useState(false);
  const [breakdown, setBreakdown] = useState<{ p: SearchHomePriority; v: PriorityView } | null>(null);
  const [pulling, setPulling] = useState(false);
  const queries = useQueryClient();
  const grid = useColumns() >= 2;
  const wide = useWide();

  const tipsKey = broker?.id ? `${TIPS_STORAGE_PREFIX}:${broker.id}:${broker.role}` : null;
  const [learnedTips, setLearnedTips] = useState<string[] | null>(null);
  useEffect(() => {
    let active = true;
    if (!tipsKey) {
      setLearnedTips(null);
      return;
    }
    AsyncStorage.getItem(tipsKey)
      .then((raw) => {
        if (!active) return;
        const parsed = raw ? JSON.parse(raw) : [];
        setLearnedTips(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
      })
      .catch(() => {
        if (active) setLearnedTips([]);
      });
    return () => { active = false; };
  }, [tipsKey]);

  const markTipLearned = (tipId: string) => {
    setLearnedTips((prev) => {
      const next = prev ? (prev.includes(tipId) ? prev : [...prev, tipId]) : [tipId];
      if (tipsKey) AsyncStorage.setItem(tipsKey, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  };

  // One window for the three tiles and the chart: a tap on a tile opens the list with this same window.
  const financeKey = broker?.id ? `home-commission-expanded:${broker.id}` : null;
  const [financePreference, setFinancePreference] = useState<{ key: string; expanded: boolean }>();
  const financeExpanded = Boolean(financePreference?.key === financeKey && financePreference.expanded);
  useEffect(() => {
    if (!financeKey) return;
    let active = true;
    AsyncStorage.getItem(financeKey).then((saved) => {
      if (active) setFinancePreference((current) => current?.key === financeKey ? current : { key: financeKey, expanded: saved === '1' });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [financeKey]);
  const toggleFinance = () => {
    if (!financeKey) return;
    setFinancePreference({ key: financeKey, expanded: !financeExpanded });
    AsyncStorage.setItem(financeKey, financeExpanded ? '0' : '1').catch(() => undefined);
  };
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
    // Polls once a minute while the app is open on this screen (TanStack pauses it in the background).
    enabled: focused && Boolean(broker?.id), refetchInterval: 60_000, staleTime: 15_000,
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
  const name = broker?.name?.trim().split(/\s+/)[0];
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
  const { rights, nav: serverNav, workspace } = useRightsState();
  const isSolo = Boolean(workspace?.solo || workspace?.mode === 'solo');
  const total = all ? overdue.data?.pages[0]?.total ?? data?.units?.total ?? 0 : data?.units?.total ?? 0;

  const row = (key: string, title: string, onPress: () => void) => (
    <HomeRow key={key} testID={key} title={title} onPress={onPress} />
  );

  /** Lead-queue cards with a per-broker count open the breakdown; the broker's list then shows only their leads. */
  const openPriorityAction = (p: SearchHomePriority, v: PriorityView) => {
    usage('home_priority_tapped', true, undefined, { screen: p.id });
    if (p.byBroker?.length && !isSolo) {
      setBreakdown({ p, v });
      return;
    }
    // The viewer's own item: its list shows only their leads.
    if ((p.action.kind === 'queue' || p.action.kind === 'leads_tab') && p.action.mine && broker?.id) {
      openBrokerLeads(p, broker.id, v.title);
      return;
    }
    const a = p.action;
    // A team card counts the members' leads: open that list, not the assistant (which counts the whole agency).
    if ((a.kind === 'queue' || a.kind === 'leads_tab') && a.team) {
      nav.navigate('LeadsList', a.kind === 'queue' ? { queue: a.queue, team: a.team, label: v.title } : { tab: a.tab, team: a.team, label: v.title });
      return;
    }
    if (onTryPrompt && v.chatFirst && v.prompt) {
      onTryPrompt(v.prompt);
      return;
    }
    if (a.kind === 'queue') openQueue(a.queue);
    else if (a.kind === 'leads_tab') nav.navigate('LeadsList', { tab: a.tab, label: v.title });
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
  // Owner/manager/team lead on a server that splits the list: `decisions` is the agency or team, this is the viewer's own.
  // Solo has one list (its `mine` is empty), so it never gets section titles.
  const mine = (manager || teamLead) && !isSolo ? data?.mine : undefined;
  const personalDecisions = Array.isArray(mine) ? viewsOf(mine) : null;
  const splitMine = data?.scope ? null : personalDecisions;
  const decisions = data?.scope === 'me' && personalDecisions ? personalDecisions : mappedDecisions;
  const allDecisions = [...decisions, ...(splitMine ?? [])];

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
  const card = ({ p, v }: { p: SearchHomePriority; v: PriorityView }) => {
    const isViewing = p.id === 'next-viewing';
    const sideAge = ageLabel(p.oldestAt ?? p.lead?.dueAt, lang);
    return (
      <DecisionCard
        key={v.testID}
        testID={v.testID}
        urgency={p.urgency}
        label={isViewing ? v.value : t(lang, p.urgency === 'high' ? 'pc_urgent' : p.urgency === 'medium' ? 'pc_today' : 'pc_update')}
        value={isViewing ? undefined : sideAge}
        title={v.title}
        why={[p.why, v.detail].filter(Boolean).join(' · ') || undefined}
        icon={v.icon}
        primary={{ label: t(lang, 'pc_open'), onPress: () => openPriorityAction(p, v) }}
        secondary={!v.chatFirst && v.prompt && onTryPrompt ? { label: t(lang, 'pc_ask'), testID: `${v.testID}-ask`, onPress: () => askAbout(p, v) } : undefined}
        extra={v.callPhone ? <TodayCall phone={v.callPhone} label={t(lang, 'call')} /> : isSolo ? null : <HomeLeadActions p={p} lang={lang} />}
      />
    );
  };
  if (!entry && !splitMine) decisions.forEach((x) => rows.push(card(x)));

  const hasNavApp = (app: string) => Boolean(serverNav && (serverNav.tabs.some((x) => x.app === app) || serverNav.groups.some((g) => g.items.some((i) => i.app === app))));
  const canTeam = !isSolo && (rights.team || hasNavApp('Team'));
  const canSources = !isSolo && hasNavApp('Sources');
  const canWinLoss = !isSolo && hasNavApp('WinLoss');

  const urgentCount = allDecisions.filter(({ p }) => p.urgency === 'high').length;
  const hasPriority = (id: string) => allDecisions.some(({ p }) => p.id === id);
  // Each tile is the list count behind its tap, with the same scope and window. The four never overlap.
  const effectiveScope = data?.scope ?? scope;
  const selectedSeries = data?.newLeadsSeries?.[leadWindow];
  const from = selectedSeries?.from;
  const to = selectedSeries?.to;
  useEffect(() => {
    if (from && to) onHomeContext?.({ scope: effectiveScope, from, to });
  }, [effectiveScope, from, to, onHomeContext]);
  const scopeNav = !broker?.id ? {} : effectiveScope === 'me' ? { broker: broker.id } : effectiveScope === 'team' ? { team: "members" } : {};
  // Financials present: the commission card is the one green hero and leads moves to a tile. None: leads is the hero, no leads tile.
  const hasFinancials = Boolean(data?.commissionTrends && (data.commissionTrends.resale.original.length || data.commissionTrends.primary.original.length));
  const metrics = entry || !data ? [] : [
    ...(data.expiredLeases ? [{ key: 'expired', label: lang === 'ar' ? 'إيجارات منتهية' : 'Expired leases', hint: lang === 'ar' ? 'محتاجة مراجعة' : 'Needs review', value: data.expiredLeases, open: () => nav.navigate('Leases', { expired: true }) }] : []),
    ...(effectiveScope === 'agency' ? [{ key: 'unassigned', label: t(lang, 'kpiUnassigned'), hint: t(lang, 'kpiUnassignedHint'), value: data.unassigned ?? 0, open: () => nav.navigate('LeadsList', { queue: 'unassigned' }) }] : []),
    { key: 'waiting', label: t(lang, 'kpiWaiting'), hint: t(lang, 'kpiWaitingHint'), value: data.waitingOver1h ?? 0, open: () => nav.navigate('LeadsList', { queue: 'waiting-over-1h', ...scopeNav }) },
    ...(data.viewingsToday ? [{ key: 'viewings', label: lang === 'ar' ? 'معاينات النهارده' : 'Today’s showings', hint: lang === 'ar' ? 'مجدولة لباقي اليوم' : 'Still ahead today', value: data.viewingsToday, open: () => nav.navigate('Calendar', { homeQueue: 'today', scope: effectiveScope, label: lang === 'ar' ? 'معاينات النهارده' : 'Today’s showings' }) }] : []),
    ...(data.overdueViewings ? [{ key: 'overdueViewings', label: lang === 'ar' ? 'معاينات متأخرة' : 'Overdue showings', hint: t(lang, 'shShowingOverdueHint'), value: data.overdueViewings, open: () => nav.navigate('Calendar', { homeQueue: 'overdue', scope: effectiveScope, label: lang === 'ar' ? 'معاينات متأخرة' : 'Overdue showings' }) }] : []),
    { key: 'calls', label: t(lang, 'kpiFollowUps'), hint: t(lang, 'kpiFollowUpsHint'), value: data.calls ?? 0, open: () => nav.navigate('LeadsList', { tab: 'calls_today', ...scopeNav }) },
    { key: 'late', label: t(lang, 'kpiLate'), hint: t(lang, 'kpiLateHint'), value: data.overdue ?? 0, open: () => nav.navigate('LeadsList', { tab: 'overdue_calls', ...scopeNav }) },
    ...(wide ? [{ key: 'urgent', label: t(lang, 'urgentTile'), hint: undefined, value: urgentCount, open: undefined }] : []),
  ].filter((m) => m.value > 0);
  const nextStep = nextStepForRole(broker?.role, lang);
  const runNextStep = () => {
    if (nextStep.action === 'add-unit') nav.navigate('AddUnit');
    else if (nextStep.action === 'share-unit') nav.navigate('UnitsList', {});
    else nav.navigate('LeadsList', { tab: 'all' });
  };

  const untriedTips = useMemo(() => {
    if (!onTryPrompt || learnedTips === null) return [];
    const learned = new Set(learnedTips);
    return tipsForRole(broker?.role, lang, { canTeam, canSources, canWinLoss, isSolo }).filter((tip) => !learned.has(tip.id)).slice(0, 2);
  }, [onTryPrompt, learnedTips, broker?.role, lang,canTeam, canSources, canWinLoss, isSolo]);

  const heading = t(lang, entry ? 'sh_headEntry' : 'sh_headPrio');
  const completed = data?.completed;
  const summary = completed === undefined ? null
    : t(lang, entry ? 'sh_doneEntry' : manager ? 'sh_doneMgr' : 'sh_doneBroker').replace('{n}', n(completed));
  const categories = new Set(allDecisions.filter(({ p }) => p.count > 0).map(({ p }) => p.id));
  for (const item of metrics) {
    if (item.value <= 0) continue;
    categories.add(({ waiting: 'waiting-over-1h', late: 'overdue', viewings: 'next-viewing' } as Record<string, string>)[item.key] ?? item.key);
  }
  if (data?.coldCallDue?.due) categories.add('cold-calls');
  if (localDraft.data) categories.add('local-unit-draft');
  if (data?.developer?.overdue) categories.add('commissions');
  if (data?.developer?.claimable) categories.add('developer-claims');
  const priorityCount = categories.size;
  const priorityWord = priorityCount === 1 ? 'أولوية' : priorityCount === 2 ? 'أولويتين' : priorityCount <= 10 ? 'أولويات' : 'أولوية';
  // Arabic one and two are words by themselves ("أولوية", "أولويتين"): the number would repeat them.
  const priorityLabel = lang === 'ar' ? (priorityCount === 1 || priorityCount === 2 ? priorityWord : `${n(priorityCount)} ${priorityWord}`) : n(priorityCount) + (priorityCount === 1 ? ' priority' : ' priorities');
  const refresh = all ? overdue : home;
  const loading = all ? overdue.isPending : home.isPending && Boolean(broker?.id);
  const failed = refresh.isError && !refresh.data;
  const hasRows = entry ? rows.length > 0 : allDecisions.length > 0;
  // Pull to refresh: local state so the spinner shows at once, and the active Today queries (home included) reload.
  const pullRefresh = async () => {
    setPulling(true);
    try {
      await queries.refetchQueries({ queryKey: ['today'], type: 'active' });
    } finally {
      setPulling(false);
    }
  };
  /** Rows in two columns on wide screens; a plain stack otherwise. */
  const cells = (items: React.ReactNode[]) => grid && !entry
    ? <View style={styles.grid}>{items.map((r, i) => <View key={i} style={styles.cell}>{r}</View>)}</View>
    : <>{items}</>;

  const [starterDismissed, dismissStarter] = useStarterDismissed(broker?.id);
  const meQ = useQuery({ queryKey: ['me'], queryFn: ({ signal }) => api.me(signal), staleTime: 60_000 });
  const planQ = useQuery({ queryKey: ['plan'], queryFn: () => api.plan(), enabled: rights.manager || rights.agencyOwner, staleTime: 60_000 });
  const onboarding = meQ.data?.onboarding;
  const trialDaysLeft = useMemo(() => {
    const a = planQ.data?.allowance;
    if (!a || a.source !== 'trial' || !a.until) return null;
    return Math.max(0, Math.ceil((new Date(a.until).getTime() - Date.now()) / 86_400_000));
  }, [planQ.data]);

  const breakdownAsk: ChoiceAsk | null = breakdown?.p.byBroker ? {
    title: breakdown.v.title,
    body: t(lang, 'sh_byBroker'),
    actions: breakdown.p.byBroker.map((b) => {
      const name = b.id === 'none' ? t(lang, 'unassigned') : b.name;
      return { label: `${name} · ${n(b.count)}`, testID: `breakdown-${b.id}`, onPress: () => openBrokerLeads(breakdown.p, b.id, `${breakdown.v.title} · ${name}`) };
    }),
  } : null;

  return (
    <ScrollView testID="search-home" keyboardShouldPersistTaps="handled" alwaysBounceVertical contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={pullRefresh} />}>
      <View style={styles.topRow}>
        <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{date}</Text>
        {trialDaysLeft !== null ? (
          <Pressable testID="trial-status-pill" onPress={() => nav.navigate('Usage')} style={[styles.trialPill, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text variant="caption" weight="bold" style={{ color: trialDaysLeft <= 3 ? colors.warn : colors.muted }}>
              {`${t(lang, 'trialPill')} · ${n(trialDaysLeft)}${t(lang, 'sh_daysShort')}`}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Text accessibilityRole="header" variant="display" style={{ color: colors.text }}>{greeting}{name ? t(lang, 'sh_withName').replace('{n}', name) : ''}</Text>
      {!all && !starterDismissed && onboarding ? (
        <StarterCard
          onboarding={onboarding}
          onAddUnit={() => nav.navigate('AddUnit')}
          onShareSample={() => nav.navigate('UnitsList', {})}
          onConnectTelegram={() => nav.navigate('ConnectTelegram')}
          onAsk={() => (nav.navigate as (...a: unknown[]) => void)('Tabs', { screen: 'Search', params: { at: Date.now() } })}
          onAddPhotos={() => nav.navigate('UnitsList', { missingPhotos: true })}
          onDismiss={dismissStarter}
        />
      ) : null}
      {!all ? invitation : null}
      {!entry && !all && !loading && !failed && data ? (
        <Text testID="home-decisions" variant="body" style={{ color: colors.muted }}>{priorityCount ? priorityLabel : t(lang, 'pc_sumClear')}</Text>
      ) : null}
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
      {!all && !entry && data?.newLeadsSeries ? (
        <SegmentedControl testID="home-leads-window" value={leadWindow} onChange={setLeadWindow}
          options={[
            { value: 'today', label: t(lang, 'todayShort') },
            { value: 'week', label: t(lang, 'weekShort') },
            { value: 'month', label: t(lang, 'monthShort') },
          ]} />
      ) : null}
      {!all && !entry && data?.newLeadsSeries ? (() => {
        const series = data.newLeadsSeries[leadWindow];
        const agencyBooked = effectiveScope === 'agency' || isSolo;
        const about = (title: string, description: string) => (
          <Pressable accessibilityRole="button" accessibilityLabel={t(lang, 'hxAboutPrefix') + title} hitSlop={10}
            onPress={() => toast(title + '\n' + description)}>
            <Text style={{ color: colors.onPrimary }}>ⓘ</Text>
          </Pressable>
        );
        const trends = data.commissionTrends;
        if (trends && (trends.resale.original.length || trends.primary.original.length)) {
          return <HeroMetricCard testID="home-commission" title={t(lang, agencyBooked ? 'dlBookedCommission' : 'hxMyCommission')}
            headerRight={<Pressable testID="home-commission-expand" accessibilityRole="button"
              accessibilityState={{ expanded: financeExpanded }} onPress={toggleFinance} style={styles.commissionToggle}
              accessibilityLabel={t(lang, financeExpanded ? 'hxCollapseCommission' : 'hxExpandCommission')}>
              <Chevron rtl={lang === 'ar'} expanded={financeExpanded} color={colors.onPrimary} />
            </Pressable>}>
            {(['resale', 'primary'] as const).map((market) => {
              const figure = trends[market];
              const title = t(lang, market === 'resale' ? 'hxResaleLeases' : 'dlPrimaryMarket');
              const unavailable = figure.missing.length > 0 && figure.missing.length === figure.original.length;
              const total = commissionDisplay(figure);
              const lines = figure.original.some((amount) => !amount.endsWith(' EGP')) ? currencyLines(figure, lang) : [];
              return <Pressable key={market} testID={`home-commission-${market}`}
                accessibilityRole="button"
                accessibilityLabel={[title, total, ...lines].join(' · ')}
                style={styles.commissionSection}
                onPress={() => nav.navigate('Deals', {
                  from: figure.from, to: figure.to, closedOnly: true,
                  ...(agencyBooked ? { closingScope: 'agency' } : { shareOnly: true }),
                  ...(market === 'resale' ? { bookedOnly: true } : { market: 'primary', dealType: 'sale' }),
                })}>
                <View style={styles.commissionHeading}>
                  <Text weight="bold" style={{ color: colors.onPrimary }}>{title}</Text>
                  <Text variant="title" weight="bold" style={{ color: colors.onPrimary }}>{total}</Text>
                </View>
                {figure.missing.length ? <Text variant="bodySm" style={{ color: colors.onPrimary }}>{t(lang, 'hxPartialFx')}</Text> : null}
                {financeExpanded ? <>
                  {!unavailable ? <Sparkline values={figure.values} height={34} stroke={colors.onPrimary} fillId={`commission-${market}`} /> : null}
                  <CommissionCurrencies figure={figure} lang={lang} color={colors.onPrimary} />
                  <CommissionCollections collections={figure.collections} lang={lang} color={colors.onPrimary} />
                </> : null}
              </Pressable>;
            })}
          {financeExpanded ? <Text variant="bodySm" style={{ color: colors.onPrimary }}>{t(lang, agencyBooked ? 'dlBookedVsCash' : 'hxBookedDated')}</Text> : null}
          </HeroMetricCard>;
        }
        const title = t(lang, 'newLeadsChart');
        return <HeroMetricCard testID="home-new-leads-chart" title={title} value={n(series.total)} values={series.values}
          footer={about(title, t(lang, 'hxLeadsExplain'))}
          onPress={() => nav.navigate('LeadsList', { tab: 'all', ...scopeNav, period: { days: 'custom', from: series.from, to: series.to } })}
        />;
      })() : null}
      {!all && ((broker?.role === 'owner' && !isSolo) || broker?.role === 'team_lead') ? (
        <SegmentedControl testID="home-scope" value={scope} onChange={setScope}
          options={broker?.role === 'owner'
            ? [{ value: 'agency', label: t(lang, 'scopeAgency') }, { value: 'me', label: t(lang, 'scopeMe') }]
            : [{ value: 'team', label: t(lang, 'scopeTeam') }, { value: 'me', label: t(lang, 'scopeMe') }]} />
      ) : null}
      {!all && (data?.closings || hasFinancials) && data?.newLeadsSeries ? (() => {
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
      {!all && data?.targetProgress ? <MonthlyTargetCard lang={lang} target={data.targetProgress} open={(kind) => {
        const target = data.targetProgress;
        if (target) nav.navigate('Deals', {
          from: target.from, to: target.to, closedOnly: true,
          brokerId: target.scope === 'personal' ? broker?.id : undefined,
          brokerRole: kind === 'commission' ? 'participant' : 'closer',
        });
      }} /> : null}
      {!all && data?.leadStages ? (
        <Button testID="home-open-dashboard" size="sm" variant="quiet" label={t(lang, 'dashboard')} onPress={() => {
          if (data.leadStages) nav.navigate('Dashboard', { from: data.leadStages.from, to: data.leadStages.to, tab: 'pipeline', scope: data.scope === 'me' && broker?.id ? 'broker:' + broker.id : undefined });
        }} />
      ) : null}
      {!all && !loading && !failed && metrics.length ? (
        <View testID="home-metrics" style={styles.metrics}>
          {metrics.map((m) => (
            <View key={m.key} style={styles.metricCell}>
              <Pressable accessibilityRole="button" accessibilityLabel={(lang === 'ar' ? 'شرح ' : 'About ') + m.label} hitSlop={8}
                onPress={() => toast(m.label + '\n' + m.hint + t(lang, 'hxLiveCount'))}>
                <Text style={{ color: colors.primaryText, alignSelf: 'flex-end' }}>ⓘ</Text>
              </Pressable>
              <KpiTile testID={`home-metric-${m.key}`} compact label={m.label} value={n(m.value)} onPress={m.open}
              tone={(m.key === 'late' || m.key === 'waiting') && m.value > 0 ? 'critical' : m.key === 'unassigned' && m.value > 0 ? 'warn' : 'neutral'} hint={m.hint}
              icon={m.key === 'calls' || m.key === 'viewings' ? 'bell' : undefined} /></View>
          ))}
        </View>
      ) : null}
      {!all && data ? <FinanceHighlights lang={lang} cash={data.cash} developer={data.developer} /> : null}
      {!all && entry && localDraft.data ? <HomeRow icon="units"
        title={lang === 'ar' ? 'كمّل مسودة الوحدة' : 'Resume unit draft'}
        detail={lang === 'ar' ? 'مسودة محفوظة على الجهاز ده' : 'Draft saved on this device'} value="1"
        onPress={() => nav.navigate('AddUnit')} /> : null}
      {!all ? <ColdCallOutputCards lang={lang} data={data?.coldOutputs} /> : null}
      {!all && data?.coldCallDue?.due ? <HomeRow testID="home-cold-calls-due" icon="phone"
        title={lang === 'ar' ? 'مكالماتي المستحقة' : 'My due cold calls'} value={n(data.coldCallDue.due)}
        onPress={() => nav.navigate('ColdCallSheet', { id: 'all-due', title: lang === 'ar' ? 'مكالماتي المستحقة' : 'My due cold calls' })} /> : null}
      {!all ? data?.coldCallCampaigns?.map((campaign) => (
        <HomeRow key={campaign.runId} icon="phone" title={campaign.campaign}
          detail={campaign.sheet}
          value={n(campaign.attempted) + ' / ' + (campaign.eligible == null ? '—' : n(campaign.eligible))}
          onPress={() => nav.navigate('ColdCallSheet', { id: campaign.sheetId, title: campaign.sheet })}
        />
      )) : null}
      {summary && !all ? <Text style={{ color: colors.muted }}>{summary}</Text> : null}
      <View style={styles.brief}>
        {!loading && !failed && entry && total > 0 ? <>
          <HomeRow testID="home-overdue-total" title={heading} value={n(total)} icon="units" featured />
          {!all ? <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{t(lang, 'sh_longest')}</Text> : null}
        </> : null}
        {!entry || loading || failed ? (
          <View style={styles.sectionHead}>
            <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{heading}</Text>
            {priorityCount > 0 ? <UrgencyBadge testID="home-urgent-badge" tone="neutral" label={priorityLabel} /> : null}
          </View>
        ) : null}
        {loading ? <Card style={styles.loading}><ActivityIndicator accessibilityLabel={t(lang, 'loading')} color={colors.spinner} /></Card> :
          failed ? row('home-retry', t(lang, 'sh_retry'), () => { refresh.refetch(); }) :
          hasRows ? (splitMine ? <>
            {decisions.length ? <View testID={`home-section-${teamLead ? 'team' : 'agency'}`} style={styles.section}>
              <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{t(lang, teamLead ? 'sh_secTeam' : 'sh_secAgency')}</Text>
              {cells(decisions.map(card))}
            </View> : null}
            {splitMine.length ? <View testID="home-section-mine" style={styles.section}>
              <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{t(lang, 'sh_secMine')}</Text>
              {cells(splitMine.map(card))}
            </View> : null}
          </> : cells(rows)) :
          entry ? null :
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
      {!all ? (
        <TodayDetails
          suppressLoading={loading}
          brief={failed ? undefined : {
            ops: Boolean(data?.ops) || hasPriority('waiting-over-1h') || hasPriority('overdue'),
            units: entry && Boolean(data?.units),
            viewing: !entry && next?.at ? next : null,
            approvalsAccess: hasPriority('approvals'),
            approvalsNames: hasPriority('owner-names'),
            commissions: hasPriority('commissions'),
            leases: hasPriority('leases-soon'),
          }}
        />
      ) : null}
      {!all && untriedTips.length && onTryPrompt ? (
        <Animated.View entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}>
          <SectionCard
            testID="try-asking-card"
            title={t(lang, 'sh_tryAsking')}
            subtitle={t(lang, 'sh_tryAskingHint')}
          >
            {untriedTips.map((tip) => (
              <View key={tip.id} style={styles.tipRow}>
                <Pressable
                  testID={`try-tip-${tip.id}`}
                  accessibilityRole="button"
                  onPress={() => {
                    usage('home_tip_tapped', true);
                    markTipLearned(tip.id);
                    onTryPrompt(tip.query);
                  }}
                  style={({ pressed }) => [styles.tipBtn, { backgroundColor: colors.cardSubtle, borderColor: colors.border, opacity: pressed ? 0.78 : 1 }]}
                >
                  <Icon name={tip.icon} size={16} color={colors.primaryInk} />
                  <Text variant="bodySm" weight="bold" style={[styles.tipText, { color: colors.text }]}>{tip.label}</Text>
                </Pressable>
                <Pressable
                  testID={`try-tip-dismiss-${tip.id}`}
                  accessibilityRole="button"
                  accessibilityLabel={t(lang, 'sh_dismissTip')}
                  hitSlop={6}
                  onPress={() => {
                    usage('home_tip_dismissed', true);
                    markTipLearned(tip.id);
                  }}
                  style={({ pressed }) => [styles.tipDismiss, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <Icon name="cross" size={14} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </SectionCard>
        </Animated.View>
      ) : null}
      {!all ? children : null}
      {breakdownAsk ? <ChoiceSheet ask={breakdownAsk} onClose={() => setBreakdown(null)} cancelLabel={t(lang, 'cancel')} testID="home-breakdown" /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  commissionToggle: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  commissionSection: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.38)' },
  commissionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing.xs },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.xl, paddingBottom: 90, gap: spacing.sm, flexGrow: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trialPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  brief: { marginTop: spacing.md, gap: spacing.sm },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  sectionTitle: { paddingVertical: spacing.xs },
  loading: { minHeight: 52, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: { flexBasis: '48%', flexGrow: 1 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metricCell: { flexBasis: '48%', flexGrow: 1 },
  clear: { gap: spacing.sm, alignItems: 'flex-start' },
  nextBtn: { minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tipBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 44 },
  tipText: { flex: 1 },
  tipDismiss: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
});

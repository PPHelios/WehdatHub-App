import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { DURATION } from '../motion';
import { failedIntakeChannels, intakeChannels, intakeReason, intakeTitle } from '../assistant/intakeCopy';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE, type Lang, type LeadQueue, type LeadTab, type HomeAssistantContext, type HomeScope, type HomeTile, type HomeWindow, type SearchHomeData, type SearchHomePriority } from '@wehdathub/shared';
import { api } from '../api';
import { usageOptions } from '../queries';
import { isEmptyDraft, loadDraft } from '../draft';
import { useAuth } from '../auth';
import { t } from '../i18n';
import { toast } from './Toast';
import { usage, useScreenLoad } from '../usage';
import type { RootStackParams } from '../navigation';
import { useRightsState } from '../rights';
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
import { StartHere } from './StartHere';
import { ShowingResultsPanel } from './ShowingResultsPanel';
import { PressableScale } from './PressableScale';
import { HomeRow } from './HomeRow';
import { LiveLeadsCard } from './LiveLeadsCard';
import { KpiTile } from './SectionCard';
import { ChoiceSheet, Sheet, type ChoiceAsk } from './Sheet';
import { ChoiceButton } from './AssistantCards';
import { OldUnitActions } from './TodayCards';
import { StarterCard, useStarterDismissed } from './StarterCard';
import { HomeLeadActions, hasLeadActions } from './HomeLeadActions';
import { allClearLine, formatPriority, nextStepForRole, type PriorityView } from '../assistant/priorityCopy';
import { TodayDetails } from './TodayDetails';
import { RequestsPanel, ageLabel, type RequestKind } from './RequestsPanel';

type SectionId = 'today' | 'urgent' | 'rest' | 'perf';
const BAR_HEIGHT = 56;
// The bar takes a section's name only once that section's own title is under it, so the name never shows twice.
const TITLE_HEIGHT = 32;
type Decision = { p: SearchHomePriority; v: PriorityView };
/** The ids the app's lead actions, assistant prompts and intake sheet know a tile by (assistant/priorityCopy.ts). */
const LEGACY_ID: Record<string, string> = {
  waiting: 'waiting-over-1h', overdue_calls: 'overdue', new_leads: 'new-leads', claimable: 'shared-unassigned', owner_names: 'owner-names',
  intake_failed: 'intake-failed', stuck: 'stuck-leads', tomorrow: 'tomorrow-viewings', calls_today: 'calls',
};
const arMinutes = (m: number) => (m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m >= 3 && m <= 10 ? `${m} دقايق` : `${m} دقيقة`);

/** Whose numbers Home starts with: owner/manager Agency, team lead Team, broker Me (the server clamps to what the role may see). */
export const defaultHomeScope = (role?: string): HomeScope => (role === 'team_lead' ? 'team' : ['owner', 'manager', 'admin'].includes(role ?? '') ? 'agency' : 'me');

/** The room the floating search box takes at the bottom of the page. */
const DOCK_SPACE = 90;

export function SearchHome({ openQueue: _openQueue, onTryPrompt, invitation, children, onHomeContext, leadWindow, setLeadWindow, scope, setScope, scrollRef, onViewportHeight, onScrollY }: {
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
  const scrolled = useRef(0);
  /** Scrolls an opened row up when its end is under the floating search box. */
  const showWhole = (row: React.ComponentRef<typeof View>) => {
    const page = scrollRef?.current as unknown as React.ComponentRef<typeof View> | null | undefined;
    page?.measureInWindow?.((_x, top, _w, height) => row.measureInWindow((_rx, rowTop, _rw, rowHeight) => {
      const hidden = rowTop + rowHeight - (top + height - DOCK_SPACE);
      if (hidden > 0) scrollRef?.current?.scrollTo({ y: scrolled.current + hidden, animated: true });
    }));
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    scrolled.current = y;
    onScrollY?.(y);
    setStuck(y > 0 && y >= barY.current);
    const under = (Object.entries(sectionY.current) as [SectionId, number][]).filter(([, top]) => top <= y + BAR_HEIGHT - TITLE_HEIGHT).sort((a, b) => b[1] - a[1]);
    setPassed(under[0]?.[0] ?? null);
  };
  const mark = (id: SectionId) => (e: LayoutChangeEvent) => { sectionY.current[id] = e.nativeEvent.layout.y; };
  const queries = useQueryClient();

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
    queryFn: (): Promise<Partial<SearchHomeData>> => api.searchHome(leadWindow, scope),
    // Avoid background reordering while reading lower sections or using an action sheet.
    enabled: focused && Boolean(broker?.id), refetchInterval: (stuck && passed && passed !== 'today') || tileSheet || breakdown ? false : 60_000, staleTime: 15_000,
  });
  useScreenLoad('home', Boolean(home.data));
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
  if (entry) {
    const units = all ? overdue.data?.pages.flatMap((page) => page.items) ?? [] : data?.units?.items ?? [];
    for (const unit of units) {
      rows.push(<HomeRow key={unit.code} testID={`home-unit-${unit.code}`} title={unit.code} detail={unit.line} icon="units"
        value={unit.hidden ? t(lang, 'tcHidden') : `${n(unit.days)} ${t(lang, 'tcDays')}`} onPress={() => nav.navigate('Unit', { code: unit.code })}>
        <OldUnitActions code={unit.code} />
      </HomeRow>);
    }
  }
  const effectiveScope = data?.scope ?? scope;
  const selectedSeries = data?.newLeadsSeries?.[leadWindow];
  const from = selectedSeries?.from;
  const to = selectedSeries?.to;
  useEffect(() => {
    if (from && to) onHomeContext?.({ scope: effectiveScope, from, to });
  }, [effectiveScope, from, to, onHomeContext]);
  const scopeNav = !broker?.id ? {} : effectiveScope === 'me' ? { broker: broker.id } : effectiveScope === 'team' ? { team: "members" } : {};
  // Deals to show: new leads is one tile beside them. None: new leads is the one chart, no tile.
  const hasFinancials = Boolean(data?.closings);
  const attention = !entry && data?.attention ? data.attention : null;
  // Team and Company have no agenda: the viewer's own showing within the hour shows instead (the server's reminder).
  const ownerView = !entry && !isSolo && effectiveScope !== 'me';
  const company = ownerView && effectiveScope === 'agency';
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
  // A refresh failed with numbers already on screen: they stay, with when they were read and a retry.
  const staleSince = refresh.isError && refresh.data ? refresh.dataUpdatedAt : 0;

  // What needs attention: the server's tiles, in its order (server domain/urgency.js homeTiles). Web shows the same list.
  const serverTiles = data?.tiles ?? null;
  const tilesFailed = Boolean(data && (serverTiles === null || serverTiles === undefined || data.failed?.includes('tiles')));
  const decisionOf = (tile: HomeTile): Decision | undefined => {
    const id = LEGACY_ID[tile.key] ?? tile.key;
    const o = tile.open?.leads;
    const intake: Record<string, string> | undefined = tile.key === 'intake' ? { channels: JSON.stringify(data?.intake?.channels ?? []) }
      : tile.key === 'intake_failed' ? { failedChannels: JSON.stringify(data?.intake?.failedChannels ?? []) } : undefined;
    const p: SearchHomePriority = {
      id, count: tile.count ?? 0, urgency: tile.tone === 'urgent' ? 'high' : 'medium', why: tile.hint, oldestAt: tile.oldestAt,
      action: o?.queue ? { kind: 'queue', queue: o.queue as LeadQueue } : o?.tab ? { kind: 'leads_tab', tab: o.tab as LeadTab } : { kind: 'intake' },
      ...(tile.byBroker && !isSolo ? { byBroker: tile.byBroker } : {}), ...(tile.lead ? { lead: tile.lead } : {}),
      canNudge: tile.canNudge, canAssign: tile.canAssign, ...(intake ? { extra: intake } : {}),
    };
    const v = formatPriority(p, lang);
    return v ? { p, v } : undefined;
  };
  // Data entry has its own leases button and units list; its one tile (owner names) shows above the units.
  const itemsOf = (list?: HomeTile[]) => (entry ? [] : list ?? []).map((tile) => ({ tile, d: decisionOf(tile) }));
  const sections = { urgent: itemsOf(serverTiles?.urgent), rest: itemsOf(serverTiles?.rest) };
  const tiles = [...sections.urgent, ...sections.rest];
  const tileOf = (key: string) => tiles.find((x) => x.tile.key === key);
  const expiredLeases = data?.expiredLeases ?? 0;
  const soonLeases = data?.leasesSoon ?? 0;
  const live = data?.liveLeads;
  // The live card lists the leads waiting for a broker: its "ask the assistant" is the unassigned tile's.
  const unassignedTile = tileOf('unassigned')?.d;
  const liveAsk = live?.kind === 'assign' && unassignedTile?.v.prompt && onTryPrompt ? unassignedTile : undefined;
  const openTile = (tile: HomeTile, label: string) => {
    usage('home_priority_tapped', true, undefined, { screen: tile.key });
    const o = tile.open;
    if (o?.leads) {
      const list = { ...(o.leads.tab ? { tab: o.leads.tab as LeadTab } : {}), ...(o.leads.queue ? { queue: o.leads.queue as LeadQueue } : {}) };
      nav.navigate('LeadsList', { ...list, ...(o.leads.queue === 'unassigned' ? {} : scopeNav), label });
    } else if (o?.calendar) nav.navigate('Calendar', { homeQueue: o.calendar, scope: effectiveScope, label });
    else if (o?.screen === 'team') nav.navigate('Team');
    else if (o?.screen === 'commissions') nav.navigate('Commissions', { kind: 'developers', overdue: true });
    else if (o?.screen === 'access-requests') nav.navigate('Requests');
    else if (o?.screen === 'owners') nav.navigate('Owners');
    else if (o?.screen === 'sources') nav.navigate('Sources');
  };
  const pressTile = (tile: HomeTile, d: Decision | undefined) => {
    const open = () => openTile(tile, tile.label);
    if (d?.p.byBroker?.length) setBreakdown({ p: d.p, v: { ...d.v, title: tile.label }, all: open });
    else open();
  };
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
      <PressableScale soft testID={`${id}-hint`} accessibilityRole="button" accessibilityLabel={(lang === 'ar' ? 'شرح ' : 'About ') + title}
        onPress={() => setTileSheet({ title, hint })} style={styles.info}>
        <Icon name="help" size={18} color={colors.primaryInk} />
      </PressableScale>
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
      <PressableScale soft testID={`${d.v.testID}-menu`} accessibilityRole="button" accessibilityLabel={`${label} · ${title}`}
        onPress={() => setTileSheet({ title, hint, d })} style={[styles.tileFooter, { borderColor: colors.primaryText, backgroundColor: colors.primarySoft }]}>
        <Text variant="bodySm" style={[styles.footerLabel, { color: colors.primaryInk }]}>{label}</Text>
        <Icon name="chevron-down" size={16} color={colors.primaryInk} />
      </PressableScale>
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
      ops: Boolean(data?.ops) || Boolean(tileOf('waiting')) || Boolean(tileOf('overdue_calls')),
      units: entry && Boolean(data?.units),
      viewing: null,
      approvalsAccess: Boolean(tileOf('approvals')),
      approvalsNames: Boolean(tileOf('owner_names')),
      commissions: Boolean(tileOf('commissions')),
      leases: Boolean(tileOf('leases')) || data?.nearestLeaseDays !== undefined,
  };
  const requestsOf = (id: string): RequestKind | null => (id === 'approvals' || id === 'owner-names' ? id : null);
  const requestTile = (tile: HomeTile, d: Decision) => {
    const kind = requestsOf(d.p.id);
    if (!kind) return null;
    const title = tile.label;
    return (
      <>
      <KpiTile testID={d.v.testID} compact label={title} value={n(d.p.count)} tone="warn" note={ageNote(d.p)}
        onPress={() => setTileSheet({ title, hint: tile.hint, d, request: kind })}
        footer={<PressableScale soft testID={`${d.v.testID}-menu`} accessibilityRole="button"
          onPress={() => setTileSheet({ title, hint: tile.hint, d, request: kind })}
          style={[styles.tileFooter, { borderColor: colors.primaryText, backgroundColor: colors.primarySoft }]}>
          <Text variant="bodySm" style={[styles.footerLabel, { color: colors.primaryInk }]}>{lang === 'ar' ? 'راجع الطلبات' : 'Review requests'}</Text>
          <Icon name="chevron-down" size={16} color={colors.primaryInk} />
        </PressableScale>} />
      {tileHint(d.v.testID, title, [tile.hint])}
      </>
    );
  };
  const tileCell = ({ tile, d }: { tile: HomeTile; d?: Decision }) => {
    const title = tile.label;
    if (tile.key === 'leases') {
      const counts = tile.leases ?? { expired: 0, soon: 0, unassigned: 0 };
      const hint = lang === 'ar'
        ? 'العقود اللي لسه محتاجة متابعة. «انتهت» يعني تاريخ الانتهاء فات، و«قربت تنتهي» من النهارده لحد ٩٠ يوم. العقد بيظهر في العاجل لو انتهى أو فاضل عليه أسبوع أو أقل.'
        : 'Unresolved leases only. Expired means before today. Ending soon covers today through the next 90 days. Expired leases and those due within a week are urgent.';
      return (
        <View key="leases" style={[styles.metricCell, styles.wideCell]}>
          <Card testID="home-leases" style={styles.sheetContent}>
            <Text accessibilityRole="header" variant="body" weight="bold" style={{ color: colors.text }}>{title}</Text>
            <PressableScale soft testID="home-leases-hint" accessibilityRole="button" accessibilityLabel={(lang === 'ar' ? 'شرح ' : 'About ') + title}
              onPress={() => setTileSheet({ title, hint, leaseReport: Boolean(counts.soon && onTryPrompt && (effectiveScope === 'agency' || (effectiveScope === 'me' && (isSolo || !manager && !teamLead)))) })}
              style={styles.info}>
              <Icon name="help" size={18} color={colors.primaryInk} />
            </PressableScale>
            <View style={styles.metrics}>
              {counts.expired > 0 ? <View style={styles.metricCell}><Button home size="sm" variant="critical" testID="home-leases-expired"
                label={`${lang === 'ar' ? 'انتهت' : 'Expired'} (${n(counts.expired)})`}
                onPress={() => nav.navigate('Leases', { expired: true, scope: effectiveScope })} /></View> : null}
              {counts.soon > 0 ? <View style={styles.metricCell}><Button home size="sm" variant="quiet" testID="home-leases-soon"
                label={`${lang === 'ar' ? 'قربت تنتهي' : 'Ending soon'} (${n(counts.soon)})`}
                onPress={() => nav.navigate('Leases', { soon: true, scope: effectiveScope })} /></View> : null}
              {counts.unassigned > 0 ? <View style={styles.metricCell}><Button home size="sm" variant="warn" testID="home-leases-unassigned"
                label={`${t(lang, 'leaseUnassigned')} (${n(counts.unassigned)})`}
                onPress={() => nav.navigate('Leases', { unassigned: true })} /></View> : null}
            </View>
          </Card>
        </View>
      );
    }
    // Past showings with no result are a card of their own, answered in place.
    if (tile.key === 'overdue_viewings') return (
      <View key={tile.key} style={[styles.metricCell, styles.wideCell]}>
        <ShowingResultsPanel scope={effectiveScope} lang={lang} total={tile.count ?? 0} onSeeAll={() => openTile(tile, title)} />
        {actionFooter(d, title, tile.hint, true)}
      </View>
    );
    if (d && requestsOf(d.p.id)) return <View key={tile.key} style={styles.metricCell}>{requestTile(tile, d)}</View>;
    if (d && (tile.key === 'intake' || tile.key === 'intake_failed')) {
      const sheet = () => setTileSheet({ title: intakeTitle(lang, tile.key === 'intake_failed'), d });
      return (
        <View key={tile.key} style={styles.metricCell}>
          <KpiTile testID={d.v.testID} compact label={d.v.title} value={n(d.p.count)} tone={tile.tone === 'urgent' ? 'critical' : 'neutral'} onPress={sheet}
            footer={<View>
              {d.v.detail ? <Text variant="bodySm" style={{ color: colors.muted }}>{d.v.detail}</Text> : null}
              <PressableScale soft accessibilityRole="button" onPress={sheet} style={[styles.tileFooter, { borderColor: colors.primaryText, backgroundColor: colors.primarySoft }]}>
                <Text variant="bodySm" style={[styles.footerLabel, { color: colors.primaryInk }]}>{tile.key === 'intake_failed' ? (lang === 'ar' ? 'راجع الطلبات' : 'Review submissions') : (lang === 'ar' ? 'راجع الربط' : 'Review connection')}</Text>
                <Chevron rtl={lang === 'ar'} color={colors.primaryInk} />
              </PressableScale>
            </View>} />
          {tileHint(d.v.testID, d.v.title, [tile.hint])}
        </View>
      );
    }
    const age = ageLabel(tile.oldestAt ?? tile.lead?.dueAt, lang);
    const testID = `home-metric-${tile.key}`;
    return (
      <View key={tile.key} style={styles.metricCell}>
        <KpiTile testID={testID} compact label={title} value={n(tile.count ?? 0)} note={age ? `${t(lang, 'pc_oldest')} ${age}` : undefined}
          tone={tile.tone === 'urgent' ? (tile.key === 'unassigned' || tile.key === 'claimable' ? 'warn' : 'critical') : 'neutral'}
          onPress={() => pressTile(tile, d)} footer={actionFooter(d, title, tile.hint, true)} />
        {tileHint(testID, title, [tile.hint, t(lang, 'hxLiveCount').replace(/^\. /, '')])}
      </View>
    );
  };
  // Data entry: the owner-name changes they may decide, above their units.
  const entryNamesTile = entry ? serverTiles?.urgent.find((tile) => tile.key === 'owner_names') : undefined;
  const entryNames = entryNamesTile ? { tile: entryNamesTile, d: decisionOf(entryNamesTile) } : undefined;
  // Team and Company: no agenda, only the viewer's own showing within the hour, labelled Me.
  const reminder = ownerView && !all ? data?.reminder : null;
  const reminderMinutes = reminder ? Math.max(0, Math.round((Date.parse(reminder.at) - home.dataUpdatedAt) / 60_000)) : 0;
  const reminderRow = reminder ? <HomeRow testID="home-reminder" icon="calendar"
    title={`${t(lang, 'scopeMe')} · ${lang === 'ar' ? 'معاينة مع' : 'Showing with'} ${reminder.name || reminder.ref}`}
    value={reminderMinutes === 0 ? (lang === 'ar' ? 'دلوقتي' : 'now') : lang === 'ar' ? `بعد ${arMinutes(reminderMinutes)}` : `in ${reminderMinutes} min`}
    onPress={() => nav.navigate('Lead', { ref: reminder.ref })} /> : null;
  // Data entry's old units are already listed below, so only what waits for review is added on top.
  const startList = data?.start && (entry ? { ...data.start, items: data.start.items.filter((it) => it.kind !== 'unit') } : data.start);
  const start = !all && startList?.items.length ? <StartHere start={startList} lang={lang} onOpened={showWhole} /> : null;
  // An older server sends no list: the agenda stays.
  const agenda = start ?? (!all && !ownerView && !data?.start ? <TodayDetails suppressLoading={loading} entry={entry} scope={effectiveScope} brief={todayBrief} part="agenda" /> : null);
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
        footer={<PressableScale soft accessibilityRole="button" accessibilityLabel={t(lang, 'hxAboutPrefix') + t(lang, 'newLeadsChart')} hitSlop={10}
          onPress={() => toast(t(lang, 'newLeadsChart') + '\n' + t(lang, 'hxLeadsExplain'))}>
          <Text style={{ color: colors.onPrimary }}>ⓘ</Text>
        </PressableScale>}
        onPress={() => { const series = data.newLeadsSeries?.[leadWindow]; if (series) nav.navigate('LeadsList', { tab: 'all', ...scopeNav, period: { days: 'custom', from: series.from, to: series.to } }); }}
      /> : null}
    </> : null;
  // The scopes come from the server (attention.scopes): owners and managers get Company and Me, team leads Team and Me.
  const scopes = attention?.scopes ?? [];
  const scopeSwitch = !all && scopes.length > 1 ? (
    <SegmentedControl testID="home-scope" value={effectiveScope} onChange={setScope}
      options={scopes.map((s) => ({ value: s, label: t(lang, s === 'agency' ? 'scopeAgency' : s === 'team' ? 'scopeTeam' : 'scopeMe') }))} />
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
          <PressableScale soft testID="trial-status-pill" accessibilityRole="button" onPress={() => nav.navigate('Usage')} style={[styles.trialPill, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Text variant="caption" weight="bold" style={{ color: trialDaysLeft <= 3 ? colors.warn : colors.muted }}>
              {`${t(lang, 'trialPill')} · ${n(trialDaysLeft)}${t(lang, 'sh_daysShort')}`}
            </Text>
          </PressableScale>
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
        {reminderRow}
        {!all && !entry && !company && data?.liveLeads ? <LiveLeadsCard live={data.liveLeads} lang={lang} mineId={manager && effectiveScope === 'me' ? broker?.id : undefined}
          onAsk={liveAsk ? () => askAbout(liveAsk.p, liveAsk.v) : undefined} /> : null}
        {agenda}
      </View>
      {!all && entryNames?.d ? <View style={styles.section}>{requestTile(entryNames.tile, entryNames.d)}</View> : null}
      {!all && staleSince ? (
        <View testID="home-stale" style={styles.sectionHead}>
          <Text variant="bodySm" style={{ color: colors.muted }}>{`${lang === 'ar' ? 'آخر تحديث' : 'Last updated'} ${new Intl.DateTimeFormat(locale, { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit' }).format(new Date(staleSince))}`}</Text>
          <Button home size="sm" variant="quiet" testID="home-stale-retry" label={lang === 'ar' ? 'جرّب تاني' : 'Try again'} onPress={() => { refresh.refetch(); }} />
        </View>
      ) : null}
      {!all && !entry && !loading && !failed && tilesFailed ? (
        <Card testID="home-tiles-failed" style={styles.clear}>
          <Text accessibilityRole="alert" variant="body" style={{ color: colors.text }}>{lang === 'ar' ? 'مش قادرين نعرض المتابعات دلوقتي.' : "We can't show follow-ups right now."}</Text>
          <Button home size="sm" variant="quiet" testID="home-tiles-retry" label={lang === 'ar' ? 'جرّب تاني' : 'Try again'} onPress={() => { refresh.refetch(); }} />
        </Card>
      ) : null}
      {!all && !loading && !failed && sections.urgent.length ? (
        <View testID="home-urgent" style={styles.section} onLayout={mark('urgent')}>
          {first !== 'urgent' || entry ? <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{t(lang, 'pc_urgent')}</Text> : null}
          <View style={styles.metrics}>{sections.urgent.map(tileCell)}</View>
        </View>
      ) : null}
      {!all && !entry && company && data?.liveLeads ? <LiveLeadsCard live={data.liveLeads} lang={lang}
        onAsk={liveAsk ? () => askAbout(liveAsk.p, liveAsk.v) : undefined} /> : null}
      {!all && !loading && !failed && sections.rest.length ? (
        <View testID="home-metrics-wrap" style={styles.section} onLayout={mark('rest')}>
          {first !== 'rest' ? <View style={styles.sectionHead}>
            <Text testID="home-attention-title" accessibilityRole="header" variant="body" weight="bold" style={[styles.sectionTitle, { color: colors.text }]}>{restTitle}</Text>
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
          tiles.length || start || live?.total || tilesFailed ? null :
            <Card testID="home-all-clear" style={styles.clear}>
              <Icon name="check" size={20} color={colors.primaryInk} />
              <Text variant="body" weight="bold" style={{ color: colors.text }}>{allClearLine(lang)}</Text>
              <PressableScale testID="home-next-step" onPress={runNextStep} style={[styles.nextBtn, { backgroundColor: colors.primary }]}>
                <Text variant="bodySm" weight="bold" style={{ color: colors.onPrimary }}>{nextStep.label}</Text>
              </PressableScale>
            </Card>}
        {entry && !all && total > 0 ? row('home-all-units',
          t(lang, 'sh_viewAllOverdue'), () => setAll(true)) : null}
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
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: DOCK_SPACE, gap: spacing.sm, flexGrow: 1 },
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

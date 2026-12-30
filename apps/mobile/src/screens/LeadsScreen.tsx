import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ApiLead, Lang, LeadQueue, LeadStage, LeadTab, LeadsPage } from '@wehdathub/shared';
import { PlanLockedError, visibleLeadStages } from '@wehdathub/shared';
import { usePlanLock } from '../planLock';
import { usePlanState } from '../planState';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { SearchBar } from '../components/SearchBar';
import { FilterChip } from '../components/FilterChip';
import { Sheet } from '../components/Sheet';
import { AppText as Text } from '../components/AppText';
import { Tag } from '../components/Tag';
import { FilterButton, FilterSheet } from '../components/FilterButton';
import { FilterPicker, periodLabel, type PeriodChoice } from '../components/FilterPicker';
import { LeadCard } from '../components/LeadCard';
import { BulkAssign } from '../components/BulkAssign';
import { isSoloWorkspace, useRights, useRightsState } from '../rights';
import { SwipeRow } from '../components/SwipeRow';
import { CoachMark } from '../components/CoachMark';
import { tick } from '../haptics';
import { enterSample, useSampleAvailable } from '../sample';
import { EmptyView, ErrorView, Loading, PickHint } from '../components/StateViews';
import { errorText } from '../errors';
import { queueLabel as queueName, stageLabel, t, type StringKey } from '../i18n';
import { useScreenLoad } from '../usage';
import type { RootStackParams } from '../navigation';
import { Split, useColumns, usePicked } from '../layout';
import { LeadScreen } from './LeadScreen';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { Icon } from '../components/Icon';
import { PressableScale } from '../components/PressableScale';
import { LeadsCockpit } from '../components/LeadsCockpit';
import { radius, spacing, useTheme } from '../theme';
import { useDebounced } from '../useDebounced';
import { sourceName } from '../sourceLabel';
import { toast } from '../components/Toast';

const HOME_TABS: [LeadTab, StringKey][] = [['calls_today', 'kpiFollowUps'], ['overdue_calls', 'kpiLate'], ['viewings_today', 'homeViewingsToday'], ['overdue_viewings', 'homeViewingsOverdue']];
const TABS: [LeadTab, StringKey][] = [['all', 'tabAll'], ['new', 'st_new'], ['contacted', 'st_contacted'], ['interested', 'st_interested'], ['viewing', 'st_viewing'], ['negotiation', 'st_negotiation'], ['reservation', 'st_reservation'], ['won', 'st_won'], ['lost', 'st_lost'], ['future_opportunity', 'st_future_opportunity'], ['junk', 'st_junk'], ['overdue', 'tabOverdue'], ['due_today', 'tabDue'], ['upcoming', 'tabUpcoming'], ['no_next_step', 'tabNoStep'], ['rotation', 'tabRotation'], ['no_answer', 'tabNoAnswer'], ['after_viewing', 'tabAfterViewing']];
// Stage chips get their icon from stageLabel; these are the follow-up chips.
const TAB_ICON: Partial<Record<LeadTab, string>> = { all: '📋', overdue: '⏰', due_today: '📅', upcoming: '🗓️', no_next_step: '❓', rotation: '⚡', no_answer: '📵', after_viewing: '💬', calls_today: '📞', overdue_calls: '⏰', viewings_today: '🏠', overdue_viewings: '⏰' };
const VIEW_MODE_KEY = 'wehdathub.leadsViewMode';

/** A lead changed here: the lists, Home and the inbox show it. */
const invalidateLeadWork = (queries: QueryClient) => Promise.all(['leads', 'today', 'inbox'].map((key) => queries.invalidateQueries({ queryKey: [key] })));

export function LeadsScreen() {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const openLead = useCallback((r: string) => nav.navigate('Lead', { ref: r }), [nav]);
  const { pair, picked, pick } = usePicked(openLead);
  if (!pair) return <LeadsList onOpen={pick} />;
  return <Split list={<LeadsList onOpen={pick} single />} detail={picked ? <LeadScreen leadRef={picked} key={picked} /> : <PickHint icon="leads" text={t(currentLang(), 'pickLead')} />} />;
}

function LeadsList({ onOpen, single = false }: { onOpen: (ref: string) => void; single?: boolean }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const params = (useRoute().params ?? {}) as { tab?: LeadTab; performer?: string; broker?: string; team?: string; queue?: LeadQueue; period?: PeriodChoice; label?: string; source?: string };
  // The dashboard's period, shown as a removable pill so the list matches the number tapped.
  const [period, setPeriod] = useState<PeriodChoice | undefined>(params.period);
  const created = period ? (period.days === 'custom' ? { from: period.from, to: period.to } : { days: period.days }) : {};
  const [tab, setTab] = useState<LeadTab>(params.tab ?? 'all');
  const explicitFilter = Boolean(params.tab || params.queue || params.period || params.broker || params.team || params.source);
  // null until the saved choice is read, so the list does not flash before the cockpit.
  const [viewMode, setViewMode] = useState<'grid' | 'list' | null>(explicitFilter ? 'list' : null);
  useEffect(() => {
    if (explicitFilter) return;
    AsyncStorage.getItem(VIEW_MODE_KEY).then((v) => setViewMode(v === 'grid' ? 'grid' : 'list')).catch(() => setViewMode('list'));
  }, [explicitFilter]);
  // A queue tile (unassigned, waiting, ...) is its own filter: no tab is selected while it is on, and its pill clears it.
  const [queue, setQueue] = useState<LeadQueue | undefined>(params.queue);
  const queueLabel = params.label ?? (queue ? queueName(lang, queue) : '');
  // 'none' is the unassigned chip, so it can be turned off again.
  const brokerFilter = params.broker === 'none' ? undefined : params.broker;
  const teamFilter = params.team;
  const queueFilter = queue;
  const [text, setText] = useState('');
  const { workspace } = useRightsState();
  const rights = useRights();
  // Managers and team leads both distribute leads (the website allows the same).
  const manager = rights.manager || rights.teamLead;
  const [unassigned, setUnassigned] = useState(params.broker === 'none');
  const [helpOpen, setHelpOpen] = useState(false);
  const openHelp = useQuery({
    queryKey: ['open-help-requests'],
    queryFn: () => api.openLeadHelpRequests(),
    enabled: Boolean(manager && !isSoloWorkspace(workspace)),
    staleTime: 30_000,
  });
  const helpItems = openHelp.data?.items ?? [];
  const [sourceFilter, setSourceFilter] = useState(params.source ?? '');
  const [creatorFilter, setCreatorFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [quickAsk, setQuickAsk] = useState<ChoiceAsk | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Record<string, ApiLead>>({});
  const [assigning, setAssigning] = useState(false);
  const wideColumns = useColumns();
  const columns = single ? 1 : wideColumns;
  const q = useDebounced(text.trim());
  // A picked lead that is no longer on screen must not ride along into "Assign".
  const brandNew = tab === 'all' && !queue && !unassigned && !sourceFilter && !creatorFilter && !period && !q && !brokerFilter && !teamFilter && !params.performer;
  const canSample = useSampleAvailable();
  useEffect(() => { setSel({}); }, [tab, queue, unassigned, sourceFilter, creatorFilter, period, q, brokerFilter, teamFilter, params.performer]);
  const changeViewMode = useCallback((mode: 'grid' | 'list') => {
    setViewMode(mode);
    AsyncStorage.setItem(VIEW_MODE_KEY, mode).catch(() => undefined);
    // The cockpit has no filter controls: drop hidden filters so its counts match what a tile opens.
    if (mode === 'grid') { setText(''); setUnassigned(false); setSourceFilter(''); setCreatorFilter(''); setPeriod(undefined); }
  }, []);
  const filterMeta = useQuery({
    queryKey: ['leads', 'filters'],
    queryFn: () => (api.leadFilters ? api.leadFilters() : Promise.resolve({ sources: [], creators: [] })),
  });
  const list = useInfiniteQuery({
    queryKey: ['leads', tab, q, unassigned, brokerFilter, teamFilter, queueFilter, sourceFilter, creatorFilter, period, params.performer],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api.leads({
        tab,
        q,
        offset: pageParam,
        performer: params.performer,
        broker: unassigned ? 'none' : brokerFilter,
        team: teamFilter,
        queue: queueFilter,
        source: sourceFilter || undefined,
        createdBy: creatorFilter || undefined,
        ...created,
      }),
    getNextPageParam: (last: LeadsPage) => (last.more ? last.offset + last.limit : undefined),
  });
  useScreenLoad('leads', Boolean(list.data));
  const items = useMemo(() => list.data?.pages.flatMap((p) => p.items) ?? [], [list.data]);
  const tabCounts = useQuery({
    queryKey: ['leads', 'counts', { q, unassigned, brokerFilter, teamFilter, queueFilter, sourceFilter, creatorFilter, period }],
    queryFn: () =>
      api.leadCounts(
        q || undefined,
        unassigned ? 'none' : brokerFilter,
        undefined,
        queueFilter,
        sourceFilter || undefined,
        creatorFilter || undefined,
        { team: teamFilter, ...created },
      ),
    select: (d) => d.counts,
    placeholderData: (previous) => previous,
  }).data;
  const queries = useQueryClient();
  // Press and hold a lead: call it, or mark it as called, without opening it.
  const callLead = useCallback((l: ApiLead) => {
    tick();
    if (l.phones[0]) Linking.openURL(`tel:${l.phones[0]}`).catch(() => toast(lang === 'ar' ? 'تعذّر فتح تطبيق الاتصال' : 'Could not open the dialer', true));
  }, [lang]);
  const markLead = useCallback((l: ApiLead) => {
    tick();
    api.leadCalled(l.ref, l.version).then(() => { tick(); return invalidateLeadWork(queries); }).catch((e) => toast(errorText(e, lang), true));
  }, [queries, lang]);
  const quick = useCallback((l: ApiLead) => {
    tick();
    setQuickAsk({
      title: l.name || l.ref,
      actions: [
        ...(l.phones[0] ? [{ label: t(lang, 'quickCall'), onPress: () => { Linking.openURL(`tel:${l.phones[0]}`).catch(() => toast(lang === 'ar' ? 'تعذّر فتح تطبيق الاتصال' : 'Could not open the dialer', true)); } }] : []),
        { label: t(lang, 'markCalled'), onPress: () => { api.leadCalled(l.ref, l.version, 'answered').then(() => { tick(); return invalidateLeadWork(queries); }).catch((e) => toast(errorText(e, lang), true)); } },
        { label: t(lang, 'noAnswerMark'), onPress: () => { api.leadCalled(l.ref, l.version, 'no_answer').then(() => { tick(); return invalidateLeadWork(queries); }).catch((e) => toast(errorText(e, lang), true)); } },
      ],
    });
  }, [queries, lang]);
  const press = useCallback((l: ApiLead) => {
    if (!selecting) { onOpen(l.ref); return; }
    setSel((c) => { const n = { ...c }; if (n[l.ref]) delete n[l.ref]; else n[l.ref] = l; return n; });
  }, [selecting, onOpen]);
  const renderItem = useCallback(
    ({ item, index }: { item: ApiLead; index: number }) => <LeadItem coach={index === 0} lead={item} lang={lang} picked={selecting ? Boolean(sel[item.ref]) : undefined} onPress={press} onQuick={quick} onCall={callLead} onMark={markLead} />,
    [lang, selecting, sel, press, quick, callLead, markLead],
  );
  const listExtra = useMemo(() => ({ selecting, sel }), [selecting, sel]);

  const planState = usePlanState();
  const onNewLead = useCallback(() => {
    if (planState.phase === 'readonly') {
      usePlanLock.getState().show(new PlanLockedError('plan_readonly'));
      return;
    }
    nav.navigate('NewLead');
  }, [nav, planState.phase]);

  const creatorName = filterMeta.data?.creators?.find((c) => c.id === creatorFilter)?.name ?? '';
  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      {viewMode === null ? null : viewMode === 'grid' ? (
        <>
          <View style={styles.gridHeader}>
            <PressableScale
              soft
              testID="leads-view-switch"
              accessibilityRole="button"
              accessibilityLabel={t(lang, 'leadsViewList')}
              onPress={() => changeViewMode('list')}
              style={[styles.gridToggleBtn, { backgroundColor: colors.card, borderColor: colors.fieldBorder }]}
            >
              <Icon name="more" size={18} color={colors.primaryInk} />
              <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{t(lang, 'leadsViewList')}</Text>
            </PressableScale>
          </View>
          <LeadsCockpit
            lang={lang}
            counts={tabCounts}
            refreshing={list.isRefetching}
            onRefresh={() => { queries.invalidateQueries({ queryKey: ['leads', 'counts'] }); }}
            onSelectTab={(nextTab) => { setTab(nextTab); setViewMode('list'); }}
            onOpenColdCalls={() => nav.navigate('ColdCalls')}
            onOpenOwners={() => nav.navigate('Owners')}
          />
        </>
      ) : (
      <>
      <View style={styles.search}>
      <SearchBar
        testID="leads-search"
        value={text}
        onChangeText={setText}
        placeholder={t(lang, 'searchLeads')}
        autoCorrect={false}
        returnKeyType="search"
        loading={!list.isPending && (text.trim() !== q || (list.isFetching && !list.isFetchingNextPage && !list.isRefetching))}
        containerStyle={styles.flex}
      />
      <FilterButton testID="leads-filters" count={Number(Boolean(sourceFilter)) + Number(Boolean(creatorFilter))} onPress={() => setShowFilters(true)} />
      {manager && !selecting ? (
        <PressableScale
          soft
          testID="select-leads"
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'selectLeads')}
          onPress={() => setSelecting(true)}
          style={[styles.iconButton, { backgroundColor: colors.card, borderColor: colors.fieldBorder }]}
        >
          <Icon name="check" size={20} color={colors.primaryInk} />
        </PressableScale>
      ) : null}
      <PressableScale
        soft
        testID="leads-view-switch"
        accessibilityRole="button"
        accessibilityLabel={t(lang, 'leadsViewGrid')}
        onPress={() => changeViewMode('grid')}
        style={[styles.iconButton, { backgroundColor: colors.card, borderColor: colors.fieldBorder }]}
      >
        <Icon name="dashboard" size={20} color={colors.primaryInk} />
      </PressableScale>
      </View>
      <FilterSheet visible={showFilters} onClose={() => setShowFilters(false)} onClear={sourceFilter || creatorFilter ? () => { setSourceFilter(''); setCreatorFilter(''); } : undefined} testID="leads-filter-sheet">
          <FilterPicker
            testID="lead-filter-source"
            label={t(lang, 'filterSource')}
            value={sourceFilter}
            options={[{ value: '', label: t(lang, 'allSources') }, ...[...new Set([...(params.source ? [params.source] : []), ...(filterMeta.data?.sources ?? [])])].map((s) => ({ value: s, label: sourceName(s, lang) }))]}
            onChange={setSourceFilter}
          />
          <FilterPicker
            testID="lead-filter-creator"
            label={t(lang, 'filterCreator')}
            value={creatorFilter}
            options={[{ value: '', label: t(lang, 'allCreators') }, ...(filterMeta.data?.creators ?? []).map((c) => ({ value: c.id, label: c.name }))]}
            onChange={setCreatorFilter}
          />
      </FilterSheet>
      <Sheet visible={helpOpen} onClose={() => setHelpOpen(false)} testID="needs-help-sheet" title={lang === 'ar' ? 'محتاجين قراري' : 'Needs my action'}>
        <View style={{ gap: spacing.sm }}>
          {helpItems.map((r) => (
            <View key={r.id} style={{ padding: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: 12, gap: 4 }}>
              <Text variant="body" weight="bold" style={{ color: colors.text }}>{r.name || r.ref}</Text>
              <Text variant="bodySm" style={{ color: colors.text }}>{r.note}</Text>
              <Text variant="caption" style={{ color: colors.muted }}>{r.by || ''}</Text>
              <Button size="sm" variant="secondary" label={lang === 'ar' ? 'افتح الليد' : 'Open lead'} onPress={() => { setHelpOpen(false); nav.navigate('Lead', { ref: r.ref }); }} />
            </View>
          ))}
        </View>
      </Sheet>
      <View style={styles.chipsBox}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, styles.chipsAlign]}>
          {manager && !isSoloWorkspace(workspace) ? (
            <FilterChip testID="chip-unassigned" label={t(lang, 'unassigned')} selected={unassigned} onPress={() => setUnassigned((u) => !u)} />
          ) : null}
          {helpItems.length > 0 ? (
            <FilterChip testID="chip-needs-help" label={lang === 'ar' ? 'محتاجين قراري' : 'Needs my action'} count={`(${helpItems.length})`} selected={helpOpen} onPress={() => setHelpOpen(true)} />
          ) : null}
          {(() => {
            const allowedStages = new Set(visibleLeadStages(workspace, { includeJunk: (tabCounts?.junk ?? 0) > 0 || tab === 'junk' }));
            const tabs = (params.tab && HOME_TABS.some(([value]) => value === params.tab) ? [...TABS, ...HOME_TABS] : TABS)
              .filter(([v, k]) => (!k.startsWith('st_') || allowedStages.has(v as LeadStage)) && (v !== 'rotation' || !isSoloWorkspace(workspace) || tab === 'rotation'));
            return tabs.map(([v, k]) => (
              <FilterChip key={v} testID={`lead-filter-${v}`} label={k.startsWith('st_') ? stageLabel(lang, k.slice(3)) : `${TAB_ICON[v] ?? ''} ${t(lang, k)}`.trim()}
                count={tabCounts?.[v] === undefined ? undefined : `(${tabCounts[v]})`} selected={!queue && v === tab} onPress={() => { setQueue(undefined); setTab(v); }} />
            ));
          })()}
        </ScrollView>
      </View>
      {/* Only what is on now; the choices themselves are behind the filter button. */}
      {queue || params.label || period || sourceFilter || creatorFilter ? <View style={styles.pickersBox}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, styles.chipsAlign]}>
          {/* What was tapped to get here (card title, broker name), so the list says what it holds. */}
          {queue ? <FilterChip removable testID="lead-filter-queue" selected label={queueLabel} accessibilityLabel={`${queueLabel} · ${t(lang, 'clear')}`} onPress={() => setQueue(undefined)} />
            : params.label ? <Tag testID="lead-filter-label" tone="brand" label={params.label} /> : null}
          {period ? (
            <FilterChip removable testID="lead-filter-period" selected label={periodLabel(period, lang)} accessibilityLabel={`${periodLabel(period, lang)} · ${t(lang, 'clear')}`}
              onPress={() => setPeriod(undefined)} />
          ) : null}
          {sourceFilter ? <FilterChip removable testID="lead-filter-source-on" selected label={sourceName(sourceFilter, lang)} accessibilityLabel={`${sourceName(sourceFilter, lang)} · ${t(lang, 'clear')}`} onPress={() => setSourceFilter('')} /> : null}
          {creatorFilter ? <FilterChip removable testID="lead-filter-creator-on" selected label={creatorName} accessibilityLabel={`${creatorName} · ${t(lang, 'clear')}`} onPress={() => setCreatorFilter('')} /> : null}
        </ScrollView>
      </View> : null}
      <View style={styles.flex}>
        {list.isPending ? (
          <Loading kind="people" label={t(lang, 'loading')} />
        ) : list.isError && !items.length ? (
          <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} />
        ) : (
          <FlashList
            key={`cols-${columns}`}
            numColumns={columns}
            data={items}
            keyExtractor={(l) => l.ref}
            renderItem={renderItem}
            extraData={listExtra}
            contentContainerStyle={styles.listContent}
            onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
            onEndReachedThreshold={0.6}
            refreshing={list.isRefetching && !list.isFetchingNextPage}
            onRefresh={() => list.refetch()}
            ListEmptyComponent={<EmptyView icon="leads" title={t(lang, brandNew ? 'noLeadsYet' : 'noLeads')} hint={t(lang, brandNew ? 'noLeadsYetHint' : 'noLeadsHint')} actionVariant={brandNew ? 'primary' : 'secondary'} secondaryAction={brandNew && canSample ? { label: t(lang, 'sampleOpen'), onPress: () => { void enterSample(); } } : undefined} actionLabel={t(lang, 'newLead')} onAction={onNewLead} />}
            ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={colors.primaryInk} /> : null}
          />
        )}
      </View>
      {selecting ? (
        <View style={[styles.actions, { backgroundColor: colors.bg, borderColor: colors.border }]}>
          <View style={styles.flex}><Button testID="assign-selected" size="sm" label={`${t(lang, 'assignTo')} (${Object.keys(sel).length})`} disabled={!Object.keys(sel).length} onPress={() => setAssigning(true)} /></View>
          <Button testID="select-done" size="sm" variant="secondary" label={t(lang, 'doneSelect')} onPress={() => { setSelecting(false); setSel({}); }} />
        </View>
      ) : null}
      </>
      )}
      <ChoiceSheet ask={quickAsk} onClose={() => setQuickAsk(null)} cancelLabel={t(lang, 'cancel')} testID="lead-quick-sheet" />
      {assigning ? <BulkAssign leads={Object.values(sel)} onCancel={() => { setAssigning(false); tick(); invalidateLeadWork(queries); }} onPartial={(failedRefs) => { setSel((c) => Object.fromEntries(Object.entries(c).filter(([ref]) => failedRefs.includes(ref)))); tick(); invalidateLeadWork(queries); }} onDone={() => { setAssigning(false); setSelecting(false); setSel({}); tick(); invalidateLeadWork(queries); }} /> : null}
    </View>
  );
}

/** One row: swipe to call or mark called, tap to open, press and hold for the quick menu. */
const LeadItem = memo(function LeadItemView({ coach, lead, lang, picked, onPress, onQuick, onCall, onMark }: { coach?: boolean; lead: ApiLead; lang: Lang; picked?: boolean; onPress: (l: ApiLead) => void; onQuick: (l: ApiLead) => void; onCall: (l: ApiLead) => void; onMark: (l: ApiLead) => void }) {
  const slot = useRef<React.ComponentRef<typeof View>>(null);
  return (
    <View ref={slot} collapsable={false} style={styles.cardSlot}>
      {coach ? <CoachMark id="leadSwipe" targetRef={slot} text={t(lang, 'coachSwipe')} /> : null}
      <SwipeRow rightLabel={t(lang, 'quickCall')} leftLabel={t(lang, 'markCalled')} onSwipeRight={() => onCall(lead)} onSwipeLeft={() => onMark(lead)}>
        <LeadCard lead={lead} lang={lang} selected={picked} phoneVisibility="full" onPress={() => onPress(lead)} onLongPress={() => onQuick(lead)} />
      </SwipeRow>
    </View>
  );
});

const styles = StyleSheet.create({
  gridHeader: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xs },
  gridToggleBtn: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md },
  flex: { flex: 1 },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginHorizontal: spacing.lg, marginTop: spacing.sm, marginBottom: spacing.sm },
  iconButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.md },
  chipsBox: { paddingBottom: spacing.sm },
  pickersBox: { paddingBottom: spacing.xs },
  chips: { gap: spacing.xs, paddingHorizontal: spacing.lg },
  chipsAlign: { alignItems: 'center' },
  listContent: { paddingTop: spacing.xs, paddingBottom: 100 },
  cardSlot: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, borderRadius: radius.card, overflow: 'hidden' },
  footer: { padding: spacing.lg },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});

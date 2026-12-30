import React, { useCallback, useMemo, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { ScrollView, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ApiClientError } from '@wehdathub/shared';
import type { ColdCallRow, ColdCallSheetPage, ColdCallStatus, LeadRequestCriteria } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { ColdCallBlockedSheet } from '../components/ColdCallBlockedSheet';
import { ColdCallResultsSheet } from '../components/ColdCallResultsSheet';
import { ColdCallReviewSheet } from '../components/ColdCallReviewSheet';
import { ColdCallRunsSheet } from '../components/ColdCallRunsSheet';
import { Icon } from '../components/Icon';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { errorText } from '../errors';
import { tick } from '../haptics';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { isSoloWorkspace, useRightsState } from '../rights';
import { useTheme } from '../theme';
import { type StatusTab, STATUS_TABS, STATUS_KEY, patchCachedRow } from './ColdCallSheet.parts';
import { ColdCallRowCard } from './ColdCallSheet.row';
import { AssignSheet, CallbackSheet, ConvertLeadSheet, LogOutcomeSheet, MoreRowSheet, QuickNoteSheet, SheetManageSheet, type AssignTarget } from './ColdCallSheet.sheets';
import { styles } from './ColdCallSheet.styles';

export { patchCachedRow } from './ColdCallSheet.parts';

/** Cold Calling sheet workspace: 1-tap outcomes, callback scheduler, assignment, and lead conversion. */
export function ColdCallSheetScreen() {
  const { colors, fills } = useTheme();
  const lang = currentLang();
  const { rights, workspace } = useRightsState();
  const solo = isSoloWorkspace(workspace);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const route = useRoute<RouteProp<RootStackParams, 'ColdCallSheet'>>();
  const sheetId = route.params?.id ?? '';
  const allDue = sheetId === 'all-due';
  const qc = useQueryClient();

  const [status, setStatus] = useState<StatusTab>('all');
  const [showRuns, setShowRuns] = useState(false);
  const [sheetMenu, setSheetMenu] = useState(false);
  const [moreRow, setMoreRow] = useState<ColdCallRow | null>(null);
  const [personal, setCalling] = useState(Boolean(route.params?.personal));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [callbackRow, setCallbackRow] = useState<ColdCallRow | null>(null);
  const [cbDay, setCbDay] = useState(1);
  const [cbHour, setCbHour] = useState(10);
  const [cbNotes, setCbNotes] = useState('');

  const [assignTarget, setAssignTarget] = useState<AssignTarget>(null);

  const [convKind, setConvKind] = useState<"buyer" | "tenant">("buyer");
  const [convRequest, setConvRequest] = useState<LeadRequestCriteria>({});
  const [convertRow, setConvertRow] = useState<ColdCallRow | null>(null);
  const [convName, setConvName] = useState('');
  const [convNotes, setConvNotes] = useState('');
  const [convRoute, setConvRoute] = useState<'self' | 'round_robin'>('self');
  const [includeNotes, setIncludeNotes] = useState(true);
  const [noteRow, setNoteRow] = useState<ColdCallRow | null>(null);
  const [inlineNote, setInlineNote] = useState('');
  const [undoRow, setUndoRow] = useState<ColdCallRow | null>(null);
  const [undoKind, setUndoKind] = useState<'wrong' | 'dnc' | 'no_answer'>('wrong');
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  // Calling: the row to log an outcome for after Call, and a row kept open by "Save and stay" / the unit question.
  const [logRow, setLogRow] = useState<ColdCallRow | null>(null);
  const [stayRow, setStayRow] = useState<ColdCallRow | null>(null);
  const [showReview, setShowReview] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);

  const queryKey = useMemo(() => ['coldCalls', 'sheet', sheetId, status] as const, [sheetId, status]);

  const list = useInfiniteQuery({
    queryKey,
    enabled: !allDue,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.coldCallRows(sheetId, { status: status === 'all' ? undefined : status, offset: pageParam }),
    getNextPageParam: (last: ColdCallSheetPage, allPages) => {
      if (!last.more) return undefined;
      return allPages.reduce((sum, p) => sum + p.rows.length, 0);
    },
  });

  const queue = useQuery({ queryKey: ['coldCalls', 'next', sheetId], queryFn: () => api.nextColdCallRow(allDue ? null : sheetId), enabled: allDue || list.data?.pages[0]?.sheet.status === 'active' });
  const firstPage = list.data?.pages[0];
  const sheet = firstPage?.sheet;
  const calling = allDue || (personal && sheet?.status === 'active');
  const queueRow = stayRow ?? queue.data?.row ?? null;
  const rows = useMemo(() => calling ? (queueRow ? [queueRow] : []) : (list.data?.pages.flatMap((p) => p.rows) ?? []), [calling, queueRow, list.data]);
  const counts = firstPage?.counts;
  const allRowsCount = useMemo(
    () => (counts ? Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0) : sheet?.total_rows ?? 0),
    [counts, sheet?.total_rows],
  );
  const brokers = useMemo(() => solo ? [] : firstPage?.brokers ?? [], [firstPage, solo]);
  const isDataEntry = Boolean(firstPage?.isDataEntry || rights.dataEntry);
  const canRoundRobin = !solo && Boolean(firstPage?.canRoundRobin);

  const applyRowUpdate = useCallback(
    (updated: ColdCallRow) => {
      qc.setQueryData<InfiniteData<ColdCallSheetPage>>(queryKey, (old) => patchCachedRow(old, updated));
      setStayRow((s) => (s && s.id === updated.id ? updated : s));
    },
    [qc, queryKey],
  );

  useFocusEffect(
    useCallback(() => {
      if (!sheetId) return;
      void qc.invalidateQueries({ queryKey: ['coldCalls', 'next', sheetId] });
      void qc.invalidateQueries({ queryKey: ['coldCalls', 'sheet', sheetId] });
    }, [qc, sheetId]),
  );

  const handleMutationError = useCallback(
    (err: unknown) => {
      const msg = errorText(err, lang);
      setErrorMsg(msg);
      if (err instanceof ApiClientError && err.status === 409) {
        void qc.invalidateQueries({ queryKey: ['coldCalls', 'next', sheetId] });
        const latest = err.extra?.row as ColdCallRow | undefined;
        if (latest && typeof latest.id === 'string') {
          applyRowUpdate(latest);
        } else {
          qc.invalidateQueries({ queryKey: ['coldCalls', 'sheet', sheetId] });
        }
      }
    },
    [applyRowUpdate, lang, qc, sheetId],
  );

  const invalidateAllColdCalls = useCallback(
    () => Promise.all([
      qc.invalidateQueries({ queryKey: ['coldCalls'] }),
      qc.invalidateQueries({ queryKey: ['today'] }),
      qc.invalidateQueries({ queryKey: ['leads'] }),
      qc.invalidateQueries({ queryKey: ['dashboard'] }),
    ]),
    [qc],
  );

  // After one outcome refresh the queue and the mounted sheet so filter counts stay current.
  // Other cold-call lists and Today refresh next time they are shown.
  const refreshAfterOutcome = useCallback(
    () => Promise.all([
      qc.invalidateQueries({ queryKey: ['coldCalls', 'next', sheetId] }),
      qc.invalidateQueries({ queryKey: ['coldCalls', 'sheet', sheetId], refetchType: 'active' }),
      qc.invalidateQueries({ queryKey: ['coldCalls'], refetchType: 'none' }),
      qc.invalidateQueries({ queryKey: ['today'], refetchType: 'none' }),
    ]),
    [qc, sheetId],
  );

  const statusMut = useMutation({
    mutationFn: ({ row, next, callbackAt, notes }: { row: ColdCallRow; next: ColdCallStatus; callbackAt?: string; notes?: string }) =>
      api.updateColdCallStatus(row.id, { status: next, callbackAt, notes, version: row.version, ...(next === 'wrong_number' && row.call_slot ? { phoneSlot: row.call_slot } : {}) }),
    onSuccess: async (res) => {
      tick();
      setErrorMsg(null);
      setCallbackRow(null);
      applyRowUpdate(res.row);
      setUndoRow(res.undoable ? res.row : null);
      setUndoKind(res.undoKind === 'dnc' ? 'dnc' : res.undoKind === 'no_answer' ? 'no_answer' : 'wrong');
      setLogRow(null);
      setStayRow(null);
      if (res.callbackCancelled) toast(t(lang, 'cc_callbackCancelled'), true);
      if (res.otherSheets) toast(t(lang, 'cc_wrongOtherSheets').replace('{n}', String(res.otherSheets)), true);
      await refreshAfterOutcome();
    },
    onError: handleMutationError,
  });

  const undoMut = useMutation({
    mutationFn: (row: ColdCallRow) => api.undoColdCallMark(row.id, row.version),
    onSuccess: async (res) => {
      tick();
      setErrorMsg(null);
      setUndoRow(null);
      applyRowUpdate(res.row);
      await refreshAfterOutcome();
    },
    onError: (err) => {
      setUndoRow(null);
      handleMutationError(err);
    },
  });

  const unblockMut = useMutation({
    mutationFn: (row: ColdCallRow) => api.unblockColdCallRow(row.id),
    onSuccess: async (res) => {
      tick();
      setUndoRow(null);
      applyRowUpdate(res.row);
      toast(t(lang, 'cc_unblocked'));
      await qc.invalidateQueries({ queryKey: ['coldCalls'] });
    },
    onError: handleMutationError,
  });

  const assignRowMut = useMutation({
    mutationFn: ({ row, assigneeId }: { row: ColdCallRow; assigneeId: string | null }) =>
      api.assignColdCallRow(row.id, assigneeId, row.version),
    onSuccess: async (res, vars) => {
      tick();
      setErrorMsg(null);
      setAssignTarget(null);
      applyRowUpdate(res.row);
      toast(vars.assigneeId ? t(lang, 'cc_rowAssigned') : (lang === 'ar' ? 'اتشال التوزيع' : 'Row unassigned'));
      await qc.invalidateQueries({ queryKey: ['coldCalls'] });
    },
    onError: handleMutationError,
  });

  const archiveSheetMut = useMutation({
    mutationFn: (archived: boolean) => api.archiveColdCallSheet(sheetId, archived, sheet?.version),
    onSuccess: async (_res, archived) => {
      tick();
      setErrorMsg(null);
      toast(t(lang, archived ? 'cc_sheetArchived' : 'cc_sheetRestored'));
      await qc.invalidateQueries({ queryKey: ['coldCalls'] });
    },
    onError: handleMutationError,
  });

  const assignSheetMut = useMutation({
    mutationFn: ({ assigneeId }: { assigneeId: string | null }) =>
      api.assignColdCallSheet(sheetId, assigneeId, sheet?.version),
    onSuccess: async () => {
      tick();
      setErrorMsg(null);
      setAssignTarget(null);
      toast(t(lang, 'cc_sheetAssigned'));
      await qc.invalidateQueries({ queryKey: ['coldCalls'] });
    },
    onError: handleMutationError,
  });

  const convertMut = useMutation({
    mutationFn: ({ row, name, notes, routeChoice }: { row: ColdCallRow; name?: string; notes?: string; routeChoice: 'self' | 'round_robin'; stay?: boolean }) =>
      api.convertColdCallRow(row.id, { name: name?.trim() || undefined, notes: notes?.trim() || undefined, kind: convKind, requestCriteria: convRequest, route: routeChoice, version: row.version }),
    onSuccess: async (res, vars) => {
      tick();
      setErrorMsg(null);
      setConvertRow(null);
      applyRowUpdate(res.row);
      if (calling) setStayRow(vars.stay ? res.row : null);
      if (res.requestError) toast(t(lang, 'requestSaveWarning'), true);
      else toast(res.outcome === 'existing_lead' ? t(lang, 'cc_leadExists') : t(lang, 'cc_leadCreated'));
      await qc.invalidateQueries({ queryKey: ['clientRequests'] });
      await invalidateAllColdCalls();
    },
    onError: handleMutationError,
  });

  const convertOwnerMut = useMutation({
    mutationFn: ({ row }: { row: ColdCallRow; stay?: boolean }) => api.convertColdCallRowToOwner(row.id, { version: row.version }),
    onSuccess: async (res, vars) => {
      tick();
      setErrorMsg(null);
      applyRowUpdate(res.row);
      if (calling) {
        setStayRow(res.row);
        if (!vars.stay) {
          const saved = res.row;
          setAsk({
            title: t(lang, 'cc_hasUnit'),
            body: t(lang, 'cc_hasUnitBody'),
            actions: [
              { label: t(lang, 'cc_createUnitNow'), variant: 'primary', testID: 'cc-unit-now', onPress: () => { setStayRow(null); void openCreateUnitRef.current?.(saved); } },
              { label: t(lang, 'cc_saveLater'), testID: 'cc-unit-later', onPress: () => setStayRow(null) },
            ],
          });
        }
      }
      toast(res.outcome === 'vip_protected' ? t(lang, 'cc_vipOwner') : t(lang, 'cc_ownerCreated'));
      await Promise.all([invalidateAllColdCalls(), qc.invalidateQueries({ queryKey: ['owners'] })]);
    },
    onError: handleMutationError,
  });

  const notesMut = useMutation({
    mutationFn: ({ row, notes }: { row: ColdCallRow; notes: string }) =>
      api.updateColdCallNotes(row.id, { notes: notes.trim() || null, version: row.version }),
    onSuccess: async (res) => {
      tick();
      setErrorMsg(null);
      setNoteRow(null);
      applyRowUpdate(res.row);
      await qc.invalidateQueries({ queryKey: ['coldCalls'] });
    },
    onError: handleMutationError,
  });

  const openCreateUnit = useCallback(
    async (row: ColdCallRow) => {
      try {
        const prefill = await api.coldCallUnitPrefill(row.id, includeNotes);
        // Saved already (another device, a lost answer): open that unit instead of a second one.
        if (prefill.listingCode) {
          nav.navigate('Unit', { code: prefill.listingCode });
          return;
        }
        const f = prefill.unitFields ?? {};
        nav.navigate('AddUnit', {
          fresh: true,
          coldCallRowId: prefill.rowId,
          ...(prefill.notes ? { text: prefill.notes } : {}),
          fields: {
            ...(prefill.ownerPhone ? { owner_phone: prefill.ownerPhone } : {}),
            ...(prefill.ownerName ? { owner_name: prefill.ownerName } : {}),
            ...(prefill.compound ? { compound: prefill.compound } : {}),
            ...(prefill.notes ? { notes: prefill.notes } : {}),
            ...(f.property_type ? { property_type: f.property_type } : {}),
            ...(f.area_value != null ? { area_value: String(f.area_value) } : {}),
            ...(f.bedrooms != null ? { bedrooms: String(f.bedrooms) } : {}),
            ...(f.price_value != null ? { price_value: String(f.price_value) } : {}),
            ...(f.currency ? { currency: f.currency } : {}),
          },
        });
      } catch (err) {
        handleMutationError(err);
      }
    },
    [handleMutationError, includeNotes, nav],
  );

  // The owner mutation's unit question runs openCreateUnit, which is declared after it.
  const openCreateUnitRef = React.useRef<typeof openCreateUnit | null>(null);
  openCreateUnitRef.current = openCreateUnit;

  const removalMut = useMutation({
    mutationFn: (row: ColdCallRow) => api.requestColdCallRemoval(row.id, { phoneSlot: row.call_slot === 2 ? 2 : 1, version: row.version }),
    onSuccess: async (res) => {
      tick();
      applyRowUpdate(res.row);
      toast(t(lang, 'cc_removalSent'));
      setStayRow(null);
      await refreshAfterOutcome();
    },
    onError: handleMutationError,
  });

  const openConvert = useCallback(
    (row: ColdCallRow) => {
      setConvKind('buyer');
      setConvRequest({});
      setConvName(row.name ?? '');
      setConvNotes(row.notes ?? '');
      setConvRoute(isDataEntry ? 'round_robin' : 'self');
      setConvertRow(row);
    },
    [isDataEntry],
  );

  const openCallback = useCallback((row: ColdCallRow) => {
    setCbDay(1);
    setCbHour(10);
    setCbNotes(row.notes ?? '');
    setCallbackRow(row);
  }, []);

  const showAll = () => {
    setStatus('all');
    setStayRow(null);
    setCalling(false);
  };
  const renderRow = useCallback(
    ({ item }: { item: ColdCallRow }) => (
      <ColdCallRowCard
        item={item}
        lang={lang}
        sheetKindFallback={sheet?.sheet_kind ?? 'leads'}
        calling={calling}
        isDataEntry={isDataEntry}
        isManager={Boolean(rights.manager)}
        solo={solo}
        brokersCount={brokers.length}
        statusPending={statusMut.isPending}
        unblockPending={unblockMut.isPending}
        convertOwnerPending={convertOwnerMut.isPending}
        convertOwnerStay={Boolean(convertOwnerMut.variables?.stay)}
        onLogRow={setLogRow}
        onStatus={(row, next) => statusMut.mutate({ row, next })}
        onOpenCallback={openCallback}
        onUnblock={(row) => setAsk({ title: t(lang, 'cc_unblock'), body: t(lang, 'cc_unblockAsk'), actions: [{ label: t(lang, 'cc_unblock'), variant: 'primary', testID: 'cc-unblock-confirm', onPress: () => unblockMut.mutate(row) }] })}
        onOpenConvert={openConvert}
        onConvertOwner={(row, stay) => convertOwnerMut.mutate({ row, ...(stay ? { stay } : {}) })}
        onOpenLead={(ref) => nav.navigate('Lead', { ref })}
        onOpenCreateUnit={openCreateUnit}
        onMore={setMoreRow}
        onAssignRow={(row) => setAssignTarget({ kind: 'row', row })}
      />
    ),
    [brokers.length, calling, convertOwnerMut, isDataEntry, lang, nav, openCallback, openConvert, openCreateUnit, rights.manager, sheet?.sheet_kind, solo, statusMut, unblockMut],
  );

  React.useLayoutEffect(() => {
    nav.setOptions({ title: sheet?.title || route.params?.title || t(lang, 'coldCalls') });
  }, [lang, nav, route.params?.title, sheet?.title]);

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border, backgroundColor: colors.card }]}>
        {sheet ? <View style={styles.topRow}>
          <View style={styles.flex}>
            <Text variant="caption" style={{ color: colors.muted }}>{lang === 'ar' && sheet.source_label === 'Cold Call' ? 'قائمة مكالمات' : sheet.source_label} · {t(lang, 'cc_unworked')} ({counts?.unworked ?? 0})</Text>
          </View>
          {(rights.manager || sheet.canManage) ? <Button home testID="cc-sheet-menu" size="sm" variant="secondary" label={t(lang, 'cc_manageSheet')} onPress={() => setSheetMenu(true)} /> : null}
        </View> : null}
        {sheet?.status === 'active' ? <View style={styles.topRow}>
          <View style={styles.flex}><Button home testID="cc-all-rows" size="sm" variant={!calling ? 'primary' : 'secondary'}
            label={t(lang, 'cc_allRows') + ' (' + allRowsCount + ')'} onPress={showAll} /></View>
          <View style={styles.flex}><Button home testID="cc-my-calls" size="sm" icon="phone" variant={calling ? 'primary' : 'secondary'}
            label={t(lang, 'cc_myCalls') + (queue.data ? ' (' + queue.data.due + ')' : '')} onPress={() => setCalling(true)} /></View>
        </View> : null}
        {calling && stayRow ? <Button testID="cc-next-number" size="sm" label={t(lang, 'cc_nextNumber')} onPress={() => { setStayRow(null); void qc.invalidateQueries({ queryKey: ['coldCalls', 'next', sheetId] }); }} /> : null}
        {calling && queue.data && queue.data.assigned > 0 ? (
          <View style={[styles.queueStrip, { backgroundColor: colors.cardSubtle, borderColor: colors.border }]}>
            <Text variant="caption" weight="bold" style={{ color: colors.text }}>
              {t(lang, 'ccd_progress').replace('{d}', String(queue.data.worked)).replace('{t}', String(queue.data.assigned))} · {t(lang, 'ccd_due').replace('{n}', String(queue.data.due))}{queue.data.scheduled ? ` · ${t(lang, 'cc_scheduled')} ${queue.data.scheduled}` : ''}{queue.data.retryTomorrow ? ` · ${t(lang, 'cc_retryTomorrow')} ${queue.data.retryTomorrow}` : ''}
            </Text>
          </View>
        ) : null}
        {undoRow ? (
          <View testID="cc-undo-banner" style={[styles.errorBanner, { backgroundColor: colors.cardSubtle, borderColor: colors.border }]}>
            <Icon name="alert" color={colors.text} size={16} />
            <Text variant="caption" style={[styles.flex, { color: colors.text }]}>{t(lang, undoKind === 'dnc' ? 'cc_dncSaved' : undoKind === 'no_answer' ? 'cc_noAnswerSaved' : 'cc_wrongSaved')}</Text>
            <Button testID="cc-undo" size="sm" variant="secondary" label={t(lang, 'cc_undo')} loading={undoMut.isPending} onPress={() => undoMut.mutate(undoRow)} />
          </View>
        ) : null}
        {errorMsg ? (
          <View testID="cc-error-banner" style={[styles.errorBanner, { backgroundColor: colors.cardSubtle, borderColor: colors.danger }]}>
            <Icon name="bell" color={colors.danger} size={16} />
            <Text variant="caption" style={[styles.flex, { color: colors.danger }]}>{errorMsg}</Text>
          </View>
        ) : null}

        {!allDue && !calling ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {STATUS_TABS.map((s) => {
            const active = s === status;
            const label = s === 'all' ? t(lang, 'tabAll') : t(lang, STATUS_KEY[s]);
            const n = s === 'all' ? allRowsCount : (counts?.[s] ?? 0);
            return (
              <PressableScale soft
                key={s}
                testID={`cc-tab-${s}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setStatus(s)}
                style={[styles.tabChip, { borderColor: active ? colors.primary : colors.border, backgroundColor: active ? colors.primary : colors.cardSubtle }, active && fills.action]}
              >
                <Text variant="caption" weight="bold" style={{ color: active ? colors.onPrimary : n ? colors.text : colors.muted }}>
                  {`${label} (${n})`}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView> : null}


      </View>

      <View style={styles.flex}>
        {(calling ? queue.isPending : list.isPending) ? (
          <Loading kind="people" label={t(lang, 'loading')} />
        ) : (calling ? queue.isError : list.isError) && !rows.length ? (
          <ErrorView message={errorText(calling ? queue.error : list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await (calling ? queue.refetch() : list.refetch()); }} />
        ) : (
          <FlashList
            data={rows}
            keyExtractor={(r) => r.id}
            renderItem={renderRow}
            contentContainerStyle={styles.list}
            onEndReached={() => !calling && list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
            onEndReachedThreshold={0.6}
            refreshing={calling ? queue.isRefetching : list.isRefetching && !list.isFetchingNextPage}
            onRefresh={() => calling ? queue.refetch() : list.refetch()}
            ListEmptyComponent={
              calling ? (
                <EmptyView
                  icon="phone"
                  title={allDue ? t(lang, 'cc_emptyDue') : (queue.data?.assigned ?? 0) === 0 ? t(lang, 'cc_emptyQueueNone') : (queue.data?.scheduled ?? 0) > 0 || (queue.data?.retryTomorrow ?? 0) > 0 ? t(lang, 'cc_emptyQueueLater') : t(lang, 'cc_emptyQueueDone')}
                  hint={allDue ? t(lang, 'cc_emptyQueueDoneHint') : (queue.data?.assigned ?? 0) === 0 ? t(lang, 'cc_emptyQueueNoneHint') : (queue.data?.scheduled ?? 0) > 0 || (queue.data?.retryTomorrow ?? 0) > 0 ? t(lang, 'cc_emptyQueueLaterHint') : t(lang, 'cc_emptyQueueDoneHint')}
                  actionLabel={allDue ? t(lang, 'retry') : t(lang, 'cc_allRows')}
                  onAction={() => (allDue ? queue.refetch() : showAll())}
                />
              ) : (
                <EmptyView
                  icon="phone"
                  title={t(lang, 'cc_emptyRows')}
                  hint={t(lang, 'cc_emptyRowsHint')}
                  actionLabel={status === 'all' ? t(lang, 'retry') : t(lang, 'tabAll')}
                  onAction={() => (status === 'all' ? list.refetch() : setStatus('all'))}
                />
              )
            }
          />
        )}
      </View>

      <MoreRowSheet
        moreRow={moreRow}
        lang={lang}
        sheetKindFallback={sheet?.sheet_kind}
        calling={calling}
        includeNotes={includeNotes}
        solo={solo}
        brokersCount={brokers.length}
        statusPending={statusMut.isPending}
        removalPending={removalMut.isPending}
        onClose={() => setMoreRow(null)}
        onToggleIncludeNotes={() => setIncludeNotes((v) => !v)}
        onOpenConvert={openConvert}
        onConvertOwner={(row, stay) => convertOwnerMut.mutate({ row, ...(stay ? { stay } : {}) })}
        onOpenCreateUnit={openCreateUnit}
        onQuickNote={(row) => { setInlineNote(row.notes ?? ''); setNoteRow(row); }}
        onAssignRow={(row) => setAssignTarget({ kind: 'row', row })}
        onStatus={(row, next) => statusMut.mutate({ row, next })}
        onAsk={setAsk}
        onRequestRemoval={(row) => removalMut.mutate(row)}
      />
      <SheetManageSheet
        visible={sheetMenu}
        lang={lang}
        isManager={Boolean(rights.manager)}
        canManage={Boolean(sheet?.canManage)}
        solo={solo}
        brokersCount={brokers.length}
        sheetStatus={sheet?.status}
        onClose={() => setSheetMenu(false)}
        onShowResults={() => setShowResults(true)}
        onShowRuns={() => setShowRuns(true)}
        onShowReview={() => setShowReview(true)}
        onShowBlocked={() => setShowBlocked(true)}
        onAssignSheet={() => setAssignTarget({ kind: 'sheet' })}
        onAskArchive={(archived) => setAsk({ title: t(lang, archived ? 'cc_archiveSheet' : 'cc_restoreSheet'), body: t(lang, 'cc_archiveConfirm'), actions: [{ label: t(lang, archived ? 'cc_archiveSheet' : 'cc_restoreSheet'), variant: 'primary', onPress: () => archiveSheetMut.mutate(archived) }] })}
      />
      {showRuns && sheet && rights.manager ? <ColdCallRunsSheet sheetId={sheetId} archived={sheet.status === 'archived'} lang={lang} onClose={() => setShowRuns(false)} /> : null}
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="cc-confirm-sheet" />
      {showResults && sheet ? <ColdCallResultsSheet sheetId={sheetId} lang={lang} onClose={() => setShowResults(false)} /> : null}
      {showReview && sheet ? <ColdCallReviewSheet sheetId={sheetId} lang={lang} onClose={() => setShowReview(false)} /> : null}
      {showBlocked ? <ColdCallBlockedSheet lang={lang} onClose={() => { setShowBlocked(false); setUndoRow(null); }} /> : null}
      <LogOutcomeSheet
        logRow={logRow}
        lang={lang}
        statusPending={statusMut.isPending}
        pendingStatus={statusMut.variables?.next}
        onClose={() => setLogRow(null)}
        onStatus={(row, next) => statusMut.mutate({ row, next })}
        onAskDnc={(row) => setAsk({ title: t(lang, 'cc_dncAsk'), body: t(lang, 'cc_dncAskBody'), actions: [{ label: t(lang, 'cc_do_not_contact'), variant: 'danger', testID: 'cc-dnc-confirm', onPress: () => statusMut.mutate({ row, next: 'do_not_contact' }) }] })}
        onOpenCallback={openCallback}
        onOpenConvert={openConvert}
      />
      <CallbackSheet
        callbackRow={callbackRow}
        lang={lang}
        cbDay={cbDay}
        cbHour={cbHour}
        cbNotes={cbNotes}
        loading={statusMut.isPending}
        onClose={() => setCallbackRow(null)}
        onChangeDay={setCbDay}
        onChangeHour={setCbHour}
        onChangeNotes={setCbNotes}
        onSave={(row, callbackAt, notes) => statusMut.mutate({ row, next: 'call_back', callbackAt, notes })}
      />
      <AssignSheet
        assignTarget={assignTarget}
        sheetRowCount={allRowsCount}
        lang={lang}
        brokers={brokers}
        assignPending={assignRowMut.isPending || assignSheetMut.isPending}
        activeAssignee={assignSheetMut.isPending ? (assignSheetMut.variables?.assigneeId ?? '__none__') : assignRowMut.isPending ? (assignRowMut.variables?.assigneeId ?? '__none__') : null}
        onClose={() => setAssignTarget(null)}
        onAssign={(target, assigneeId) => {
          if (target.kind === 'sheet') assignSheetMut.mutate({ assigneeId });
          else assignRowMut.mutate({ row: target.row, assigneeId });
        }}
      />
      <ConvertLeadSheet
        convertRow={convertRow}
        lang={lang}
        convName={convName}
        convKind={convKind}
        convRequest={convRequest}
        convNotes={convNotes}
        convRoute={convRoute}
        isDataEntry={isDataEntry}
        canRoundRobin={canRoundRobin}
        solo={solo}
        calling={calling}
        loading={convertMut.isPending}
        onClose={() => setConvertRow(null)}
        onChangeName={setConvName}
        onChangeKind={setConvKind}
        onChangeRequest={setConvRequest}
        onChangeNotes={setConvNotes}
        onChangeRoute={setConvRoute}
        onSubmit={(row, stay) => convertMut.mutate({ row, name: convName, notes: convNotes, routeChoice: isDataEntry ? 'round_robin' : convRoute, ...(stay ? { stay } : {}) })}
      />
      <QuickNoteSheet
        noteRow={noteRow}
        lang={lang}
        inlineNote={inlineNote}
        loading={notesMut.isPending}
        onClose={() => setNoteRow(null)}
        onChangeNote={setInlineNote}
        onSave={(row, notes) => notesMut.mutate({ row, notes })}
      />
    </View>
  );
}

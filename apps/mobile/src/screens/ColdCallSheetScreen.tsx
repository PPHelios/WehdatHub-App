import React, { useCallback, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE, ApiClientError } from '@wehdathub/shared';
import type { ColdCallRow, ColdCallSheetPage, ColdCallStatus } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { LeadRequestFields } from '../components/LeadRequestFields';
import type { LeadRequestCriteria } from '@wehdathub/shared';
import { Icon } from '../components/Icon';
import { PhoneText } from '../components/PhoneText';
import { Pill } from '../components/Pill';
import { Sheet } from '../components/Sheet';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { viewingInstant } from '../components/ViewingForm';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { tick } from '../haptics';
import { t, type StringKey } from '../i18n';
import type { RootStackParams } from '../navigation';
import { useRights } from '../rights';
import { greenGradient, radius, spacing, useTheme } from '../theme';

type StatusTab = 'all' | ColdCallStatus;
const STATUS_TABS: StatusTab[] = ['all', 'unworked', 'no_answer', 'call_back', 'not_interested', 'wrong_number', 'existing_lead', 'converted'];
const STATUS_KEY: Record<ColdCallStatus, StringKey> = {
  unworked: 'cc_unworked',
  no_answer: 'cc_no_answer',
  call_back: 'cc_call_back',
  not_interested: 'cc_not_interested',
  wrong_number: 'cc_wrong_number',
  existing_lead: 'cc_existing_lead',
  converted: 'cc_converted',
};
const CB_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

/** Replaces a single ColdCallRow inside any cached pages of the given sheet. */
export function patchCachedRow(
  data: InfiniteData<ColdCallSheetPage> | undefined,
  updated: ColdCallRow,
): InfiniteData<ColdCallSheetPage> | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((p) => ({
      ...p,
      rows: p.rows.map((r) => (r.id === updated.id ? updated : r)),
    })),
  };
}

/** Cold Calling sheet workspace: 1-tap outcomes, callback scheduler, assignment, and lead conversion. */
export function ColdCallSheetScreen() {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const rights = useRights();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const route = useRoute<RouteProp<RootStackParams, 'ColdCallSheet'>>();
  const sheetId = route.params?.id ?? '';
  const qc = useQueryClient();

  const [status, setStatus] = useState<StatusTab>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [callbackRow, setCallbackRow] = useState<ColdCallRow | null>(null);
  const [cbDay, setCbDay] = useState(1);
  const [cbHour, setCbHour] = useState(10);
  const [cbNotes, setCbNotes] = useState('');

  const [assignTarget, setAssignTarget] = useState<{ kind: 'sheet' } | { kind: 'row'; row: ColdCallRow } | null>(null);

  const [convKind, setConvKind] = useState<"buyer" | "tenant">("buyer");
  const [convRequest, setConvRequest] = useState<LeadRequestCriteria>({});
  const [convertRow, setConvertRow] = useState<ColdCallRow | null>(null);
  const [convName, setConvName] = useState('');
  const [convNotes, setConvNotes] = useState('');
  const [convRoute, setConvRoute] = useState<'self' | 'round_robin'>('self');

  const queryKey = useMemo(() => ['coldCalls', 'sheet', sheetId, status] as const, [sheetId, status]);

  const list = useInfiniteQuery({
    queryKey,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.coldCallRows(sheetId, { status: status === 'all' ? undefined : status, offset: pageParam }),
    getNextPageParam: (last: ColdCallSheetPage, allPages) => {
      if (!last.more) return undefined;
      return allPages.reduce((sum, p) => sum + p.rows.length, 0);
    },
  });

  const firstPage = list.data?.pages[0];
  const sheet = firstPage?.sheet;
  const rows = useMemo(() => list.data?.pages.flatMap((p) => p.rows) ?? [], [list.data]);
  const counts = firstPage?.counts;
  const brokers = useMemo(() => firstPage?.brokers ?? [], [firstPage]);
  const isDataEntry = Boolean(firstPage?.isDataEntry || rights.dataEntry);
  const canRoundRobin = Boolean(firstPage?.canRoundRobin);

  const applyRowUpdate = useCallback(
    (updated: ColdCallRow) => {
      qc.setQueryData<InfiniteData<ColdCallSheetPage>>(queryKey, (old) => patchCachedRow(old, updated));
    },
    [qc, queryKey],
  );

  const handleMutationError = useCallback(
    (err: unknown) => {
      const msg = errorText(err, lang);
      setErrorMsg(msg);
      toast(msg, true);
      if (err instanceof ApiClientError && err.status === 409) {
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

  const statusMut = useMutation({
    mutationFn: ({ row, next, callbackAt, notes }: { row: ColdCallRow; next: ColdCallStatus; callbackAt?: string; notes?: string }) =>
      api.updateColdCallStatus(row.id, { status: next, callbackAt, notes, version: row.version }),
    onSuccess: async (res) => {
      tick();
      setErrorMsg(null);
      setCallbackRow(null);
      applyRowUpdate(res.row);
      await Promise.all([qc.invalidateQueries({ queryKey: ['coldCalls'] }), qc.invalidateQueries({ queryKey: ['today'] })]);
    },
    onError: handleMutationError,
  });

  const assignRowMut = useMutation({
    mutationFn: ({ row, assigneeId }: { row: ColdCallRow; assigneeId: string | null }) =>
      api.assignColdCallRow(row.id, assigneeId, row.version),
    onSuccess: async (res) => {
      tick();
      setErrorMsg(null);
      setAssignTarget(null);
      applyRowUpdate(res.row);
      toast(t(lang, 'cc_rowAssigned'));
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
    mutationFn: ({ row, name, notes, routeChoice }: { row: ColdCallRow; name?: string; notes?: string; routeChoice: 'self' | 'round_robin' }) =>
      api.convertColdCallRow(row.id, { name: name?.trim() || undefined, notes: notes?.trim() || undefined, kind: convKind, requestCriteria: convRequest, route: routeChoice, version: row.version }),
    onSuccess: async (res) => {
      tick();
      setErrorMsg(null);
      setConvertRow(null);
      applyRowUpdate(res.row);
      if (res.requestError) toast(t(lang, 'requestSaveWarning'), true);
      else toast(res.outcome === 'existing_lead' ? t(lang, 'cc_leadExists') : t(lang, 'cc_leadCreated'));
      await qc.invalidateQueries({ queryKey: ['clientRequests'] });
      await invalidateAllColdCalls();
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

  const days = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const d = new Date();
        d.setDate(d.getDate() + i);
        return {
          value: String(i),
          label: i === 0 ? t(lang, 'today') : d.toLocaleDateString(lang === 'ar' ? AR_LOCALE : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
        };
      }),
    [lang],
  );

  const renderRow = useCallback(
    ({ item }: { item: ColdCallRow }) => {
      const terminal = item.status === 'converted' || item.status === 'existing_lead';
      const canAct = item.canWork && !terminal;
      const showLeadLink = item.status === 'converted' && !isDataEntry && Boolean(item.converted_lead_ref);

      return (
        <View
          testID={`cc-row-${item.id}`}
          style={[styles.card, elev('sm'), { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.rowHeader}>
            <View style={styles.flex}>
              <Text variant="body" weight="bold" style={{ color: colors.text }}>
                {item.name || item.phone_e164}
              </Text>
              <PhoneText value={item.phone_e164} style={{ color: colors.muted }} />
              {item.area_or_compound ? <Text variant="caption" style={{ color: colors.muted }}>{item.area_or_compound}</Text> : null}
            </View>
            <Button
              testID={`cc-call-${item.id}`}
              size="sm"
              variant="secondary"
              label={t(lang, 'call')}
              onPress={() => Linking.openURL(`tel:${item.phone_e164}`).catch(() => undefined)}
            />
          </View>

          <View style={styles.badges}>
            <View testID={`cc-status-badge-${item.id}`}>
              <Pill label={t(lang, STATUS_KEY[item.status])} tone={item.status === 'converted' ? 'primary' : 'neutral'} />
            </View>
            <Pill label={item.assignee_name ?? t(lang, 'unassigned')} />
            {item.callback_at ? <Pill label={`${t(lang, 'cc_call_back')}: ${rowDate(lang, item.callback_at)}`} /> : null}
          </View>

          {item.crossSheet ? (
            <View testID={`cc-cross-${item.id}`} style={[styles.crossBox, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
              <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>
                {t(lang, 'cc_inSheetsN').replace('{n}', String(item.crossSheet.count))}
                {item.crossSheet.lastStatus ? ` · ${t(lang, 'cc_lastStatus')}: ${t(lang, STATUS_KEY[item.crossSheet.lastStatus])}` : ''}
                {item.crossSheet.sheets?.length ? ` (${item.crossSheet.sheets.join(', ')})` : ''}
              </Text>
            </View>
          ) : null}

          {item.notes ? <Text variant="caption" style={{ color: colors.muted }}>{item.notes}</Text> : null}

          {canAct ? (
            <View style={styles.actionsWrap}>
              {(['no_answer', 'not_interested', 'wrong_number'] as const).map((st) => (
                <Pressable
                  key={st}
                  testID={`cc-status-${st}-${item.id}`}
                  accessibilityRole="button"
                  disabled={statusMut.isPending}
                  onPress={() => statusMut.mutate({ row: item, next: st })}
                  style={[styles.outcomeBtn, { borderColor: colors.border, backgroundColor: colors.cardSubtle }]}
                >
                  <Text variant="caption" weight="bold" style={{ color: colors.text }}>{t(lang, STATUS_KEY[st])}</Text>
                </Pressable>
              ))}
              <Pressable
                testID={`cc-status-call_back-${item.id}`}
                accessibilityRole="button"
                disabled={statusMut.isPending}
                onPress={() => openCallback(item)}
                style={[styles.outcomeBtn, { borderColor: colors.primaryLine, backgroundColor: colors.primarySoft }]}
              >
                <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{t(lang, 'cc_call_back')}</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.footerBtns}>
            {canAct ? (
              <Button
                testID={`cc-convert-btn-${item.id}`}
                size="sm"
                label={t(lang, 'cc_addAsLead')}
                onPress={() => openConvert(item)}
              />
            ) : null}
            {item.canAssign && !terminal && brokers.length > 0 ? (
              <Button
                testID={`cc-assign-btn-${item.id}`}
                size="sm"
                variant="secondary"
                label={t(lang, 'cc_assignRow')}
                onPress={() => setAssignTarget({ kind: 'row', row: item })}
              />
            ) : null}
            {showLeadLink ? (
              <Button
                testID={`cc-lead-link-${item.id}`}
                size="sm"
                variant="secondary"
                label={`${t(lang, 'cc_openLead')} (${item.converted_lead_ref})`}
                onPress={() => nav.navigate('Lead', { ref: item.converted_lead_ref! })}
              />
            ) : null}
          </View>
        </View>
      );
    },
    [brokers.length, colors, elev, isDataEntry, lang, nav, openCallback, openConvert, statusMut],
  );

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <View style={styles.topRow}>
          <View style={styles.flex}>
            <Text variant="heading" style={{ color: colors.text }} numberOfLines={1}>
              {sheet?.title ?? route.params?.title ?? t(lang, 'coldCalls')}
            </Text>
            {sheet ? (
              <Text variant="caption" style={{ color: colors.muted }}>
                {sheet.source_label} · {sheet.total_rows} {t(lang, 'cc_total')}
              </Text>
            ) : null}
          </View>
          {sheet?.canManage && brokers.length > 0 ? (
            <Button
              testID="cc-assign-sheet"
              size="sm"
              variant="secondary"
              label={t(lang, 'cc_assignSheet')}
              onPress={() => setAssignTarget({ kind: 'sheet' })}
            />
          ) : null}
        </View>

        {errorMsg ? (
          <View testID="cc-error-banner" style={[styles.errorBanner, { backgroundColor: colors.cardSubtle, borderColor: colors.danger }]}>
            <Icon name="bell" color={colors.danger} size={16} />
            <Text variant="caption" style={[styles.flex, { color: colors.danger }]}>{errorMsg}</Text>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
          {STATUS_TABS.map((s) => {
            const active = s === status;
            const label = s === 'all' ? t(lang, 'tabAll') : t(lang, STATUS_KEY[s]);
            const n = counts?.[s];
            return (
              <Pressable
                key={s}
                testID={`cc-tab-${s}`}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setStatus(s)}
                style={[styles.tabChip, { borderColor: active ? colors.primary : colors.border }, active && greenGradient]}
              >
                <Text variant="caption" weight="bold" style={{ color: active ? colors.onPrimary : colors.text }}>
                  {label}{n !== undefined ? ` (${n})` : ''}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.flex}>
        {list.isPending ? (
          <Loading label={t(lang, 'loading')} />
        ) : list.isError && !rows.length ? (
          <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} />
        ) : (
          <FlashList
            data={rows}
            keyExtractor={(r) => r.id}
            renderItem={renderRow}
            contentContainerStyle={styles.list}
            onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
            onEndReachedThreshold={0.6}
            refreshing={list.isRefetching && !list.isFetchingNextPage}
            onRefresh={() => list.refetch()}
            ListEmptyComponent={
              <EmptyView
                icon="phone"
                title={t(lang, 'cc_emptyRows')}
                hint={t(lang, 'cc_emptyRowsHint')}
                actionLabel={status === 'all' ? t(lang, 'retry') : t(lang, 'tabAll')}
                onAction={() => (status === 'all' ? list.refetch() : setStatus('all'))}
              />
            }
          />
        )}
      </View>

      <Sheet visible={Boolean(callbackRow)} onClose={() => setCallbackRow(null)} title={t(lang, 'cc_callbackWhen')} testID="cc-callback-modal">
        <View style={styles.modalBody}>
          <Chips testID="cc-cb-day" options={days} value={String(cbDay)} onChange={(v) => setCbDay(Number(v))} />
          <Chips testID="cc-cb-hour" options={CB_HOURS.map((h) => ({ value: String(h), label: `${h}:00` }))} value={String(cbHour)} onChange={(v) => setCbHour(Number(v))} />
          <Field label={t(lang, 'cc_notesPh')} value={cbNotes} onChangeText={setCbNotes} multiline />
          <Button
            testID="cc-cb-save"
            label={t(lang, 'save')}
            loading={statusMut.isPending}
            onPress={() => {
              if (!callbackRow) return;
              const at = new Date(viewingInstant(cbDay, cbHour)).toISOString();
              statusMut.mutate({ row: callbackRow, next: 'call_back', callbackAt: at, notes: cbNotes.trim() || undefined });
            }}
          />
          <Button variant="secondary" label={t(lang, 'cancel')} onPress={() => setCallbackRow(null)} />
        </View>
      </Sheet>

      <Sheet visible={Boolean(assignTarget)} onClose={() => setAssignTarget(null)} title={t(lang, 'assignTo')} testID="cc-assign-modal">
        <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.modalBody}>
          <Button
            variant="secondary"
            label={t(lang, 'unassigned')}
            loading={assignRowMut.isPending || assignSheetMut.isPending}
            onPress={() => {
              if (!assignTarget) return;
              if (assignTarget.kind === 'sheet') assignSheetMut.mutate({ assigneeId: null });
              else assignRowMut.mutate({ row: assignTarget.row, assigneeId: null });
            }}
          />
          {brokers.map((b) => (
            <Button
              key={b.id}
              testID={`cc-pick-broker-${b.id}`}
              variant="secondary"
              label={b.name}
              loading={assignRowMut.isPending || assignSheetMut.isPending}
              onPress={() => {
                if (!assignTarget) return;
                if (assignTarget.kind === 'sheet') assignSheetMut.mutate({ assigneeId: b.id });
                else assignRowMut.mutate({ row: assignTarget.row, assigneeId: b.id });
              }}
            />
          ))}
        </ScrollView>
      </Sheet>

      <Sheet visible={Boolean(convertRow)} onClose={() => setConvertRow(null)} title={t(lang, 'cc_addAsLead')} testID="cc-convert-modal">
        <View style={styles.modalBody}>
          <Field testID="cc-conv-name" label={t(lang, 'leadName')} value={convName} onChangeText={setConvName} />
          <Chips value={convKind} onChange={setConvKind} options={[
            { value: 'buyer', label: t(lang, 'requestBuyer') },
            { value: 'tenant', label: t(lang, 'requestTenant') },
          ]} />
          <LeadRequestFields key={convertRow?.id} lang={lang} tenant={convKind === 'tenant'} value={convRequest} onChange={setConvRequest} />
          <Field testID="cc-conv-notes" label={t(lang, 'leadNotes')} value={convNotes} onChangeText={setConvNotes} multiline />
          {isDataEntry ? (
            <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'cc_rrHint')}</Text>
          ) : (
            <View style={styles.routeRow}>
              <Pressable
                testID="cc-route-keep"
                accessibilityRole="button"
                accessibilityState={{ selected: convRoute === 'self' }}
                onPress={() => setConvRoute('self')}
                style={[styles.routeBtn, { borderColor: convRoute === 'self' ? colors.primary : colors.border, backgroundColor: convRoute === 'self' ? colors.primarySoft : colors.card }]}
              >
                <Text variant="caption" weight="bold" style={{ color: convRoute === 'self' ? colors.primaryInk : colors.text }}>{t(lang, 'cc_keepForMe')}</Text>
              </Pressable>
              {canRoundRobin ? (
                <Pressable
                  testID="cc-route-rr"
                  accessibilityRole="button"
                  accessibilityState={{ selected: convRoute === 'round_robin' }}
                  onPress={() => setConvRoute('round_robin')}
                  style={[styles.routeBtn, { borderColor: convRoute === 'round_robin' ? colors.primary : colors.border, backgroundColor: convRoute === 'round_robin' ? colors.primarySoft : colors.card }]}
                >
                  <Text variant="caption" weight="bold" style={{ color: convRoute === 'round_robin' ? colors.primaryInk : colors.text }}>{t(lang, 'cc_roundRobin')}</Text>
                </Pressable>
              ) : null}
            </View>
          )}
          <Button
            testID="cc-convert-confirm"
            label={t(lang, 'cc_addAsLead')}
            loading={convertMut.isPending}
            onPress={() => {
              if (!convertRow) return;
              convertMut.mutate({
                row: convertRow,
                name: convName,
                notes: convNotes,
                routeChoice: isDataEntry ? 'round_robin' : convRoute,
              });
            }}
          />
          <Button variant="secondary" label={t(lang, 'cancel')} onPress={() => setConvertRow(null)} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: spacing.sm },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1 },
  tabsRow: { gap: spacing.xs, paddingVertical: spacing.xs },
  tabChip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: 999, borderWidth: 1 },
  list: { padding: spacing.lg },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm, marginBottom: spacing.md },
  rowHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  crossBox: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  outcomeBtn: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  footerBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  modalBody: { gap: spacing.sm, marginTop: spacing.sm },
  pickerScroll: { maxHeight: 340 },
  routeRow: { flexDirection: 'row', gap: spacing.sm },
  routeBtn: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1 },
});

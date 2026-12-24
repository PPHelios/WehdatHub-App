import React, { useCallback, useMemo, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ApiClientError } from '@wehdathub/shared';
import type { ColdCallRow, ColdCallSheetPage, ColdCallStatus, ColdCallUnitFields, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Avatar } from '../components/Avatar';
import { Chips } from '../components/Chips';
import { ColdCallBlockedSheet } from '../components/ColdCallBlockedSheet';
import { ColdCallResultsSheet } from '../components/ColdCallResultsSheet';
import { ColdCallReviewSheet } from '../components/ColdCallReviewSheet';
import { ColdCallRunsSheet } from '../components/ColdCallRunsSheet';
import { Field } from '../components/Field';
import { LeadRequestFields } from '../components/LeadRequestFields';
import type { LeadRequestCriteria } from '@wehdathub/shared';
import { Icon } from '../components/Icon';
import { PhoneText } from '../components/PhoneText';
import { Pill } from '../components/Pill';
import { ChoiceSheet, Sheet, type ChoiceAsk } from '../components/Sheet';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { viewingInstant } from '../components/ViewingForm';
import { cairoToday, DayPicker } from '../components/DayPicker';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { tick } from '../haptics';
import { t, type StringKey } from '../i18n';
import { ALL_TYPES, labelOf } from '../unitOptions';
import type { RootStackParams } from '../navigation';
import { useRightsState } from '../rights';
import { radius, spacing, useTheme } from '../theme';

type StatusTab = 'all' | ColdCallStatus;
const STATUS_TABS: StatusTab[] = ['all', 'unworked', 'no_answer', 'call_back', 'not_interested', 'wrong_number', 'converted', 'existing_lead', 'need_unit', 'unit_collected', 'do_not_contact', 'removed'];
const STATUS_KEY: Record<ColdCallStatus, StringKey> = {
  unworked: 'cc_unworked',
  no_answer: 'cc_no_answer',
  call_back: 'cc_call_back',
  not_interested: 'cc_not_interested',
  wrong_number: 'cc_wrong_number',
  existing_lead: 'cc_existing_lead',
  converted: 'cc_converted',
  need_unit: 'cc_need_unit',
  unit_collected: 'cc_unit_collected',
  do_not_contact: 'cc_do_not_contact',
  removed: 'cc_removed',
};

/** "Villa · 300 m² · 4 bedrooms · 15,000,000 EGP" from the sheet's property columns (no names, phones or notes). */
function unitSummary(f: ColdCallUnitFields, lang: Lang): string {
  const en = lang === 'en';
  return [
    f.property_type ? (labelOf(ALL_TYPES, f.property_type, lang) ?? f.property_type.replace(/_/g, ' ')) : null,
    f.area_value ? `${f.area_value} ${en ? 'm²' : 'م²'}` : null,
    f.bedrooms != null ? `${f.bedrooms} ${t(lang, 'cc_bedrooms')}` : null,
    f.price_value ? `${f.price_value.toLocaleString('en')} ${f.currency ?? (en ? 'EGP' : 'جنيه')}` : null,
  ].filter(Boolean).join(' · ');
}
const STATUS_TONE: Record<ColdCallStatus, 'primary' | 'neutral' | 'ok' | 'warn' | 'bad'> = {
  unworked: 'neutral',
  no_answer: 'neutral',
  call_back: 'warn',
  not_interested: 'neutral',
  wrong_number: 'bad',
  existing_lead: 'primary',
  converted: 'ok',
  need_unit: 'warn',
  unit_collected: 'ok',
  do_not_contact: 'bad',
  removed: 'bad',
};
const QUICK_OUTCOMES = [
  { status: 'no_answer', icon: 'phone' },
  { status: 'not_interested', icon: 'cross' },
  { status: 'wrong_number', icon: 'alert' },
  { status: 'do_not_contact', icon: 'ban' },
] as const;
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
  const { colors, elev, fills } = useTheme();
  const lang = currentLang();
  const { rights, workspace } = useRightsState();
  const solo = workspace?.mode === 'solo';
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

  const [assignTarget, setAssignTarget] = useState<{ kind: 'sheet' } | { kind: 'row'; row: ColdCallRow } | null>(null);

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
  const [undoDnc, setUndoDnc] = useState(false);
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

  const handleMutationError = useCallback(
    (err: unknown) => {
      const msg = errorText(err, lang);
      setErrorMsg(msg);
      toast(msg, true);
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
      setUndoDnc(res.undoKind === 'dnc');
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
      applyRowUpdate(res.row);
      toast(t(lang, 'cc_unblocked'));
      await qc.invalidateQueries({ queryKey: ['coldCalls'] });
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
    ({ item }: { item: ColdCallRow }) => {
      const statusLocked = ['converted', 'existing_lead', 'need_unit', 'unit_collected'].includes(item.status);
      const canAct = item.canWork && !statusLocked;
      const blocked = item.status === 'do_not_contact';
      const canConvertLead = item.canWork && !blocked && !item.converted_lead_id && item.status !== 'existing_lead';
      const canConvertOwner = item.canWork && !blocked && !item.converted_owner_id;

      const showLeadLink = Boolean(item.converted_lead_id) && !isDataEntry && Boolean(item.converted_lead_ref);
      const sheetKind = item.sheet_kind ?? sheet?.sheet_kind ?? 'leads';
      // Older servers omit call_phone; null means no number on this row is callable any more.
      const dialPhone = item.call_phone === undefined ? item.phone_e164 : item.call_phone;

      return (
        <View
          testID={`cc-row-${item.id}`}
          style={[styles.card, elev('sm'), { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.rowHeader}>
            <View style={styles.flex}>
              <Text variant="body" weight="bold" style={{ color: colors.text }} numberOfLines={2}>
                {item.name || dialPhone}
              </Text>
              {dialPhone ? <PhoneText value={dialPhone} style={{ color: colors.muted }} /> : null}
              {item.area_or_compound ? (
                <Text variant="caption" style={{ color: colors.muted }} numberOfLines={1}>
                  {item.area_or_compound}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.badges}>
            <View testID={`cc-status-badge-${item.id}`}>
              <Pill label={t(lang, STATUS_KEY[item.status])} tone={STATUS_TONE[item.status]} />
            </View>
            <View style={styles.person}>
              {item.assignee_name ? <Avatar name={item.assignee_name} uri={item.assignee_avatar_url} hidden={item.assignee_avatar_hidden} size={28} /> : null}
              <Text variant="caption" style={{ color: colors.muted }}>{item.assignee_name ?? t(lang, 'unassigned')}</Text>
            </View>
            {item.status === 'call_back' && item.callback_at ? (
              <Pill label={`${t(lang, 'cc_call_back')}: ${rowDate(lang, item.callback_at)}`} tone="warn" />
            ) : null}
          </View>
          {item.unit_fields ? (
            <Text testID={`cc-unit-${item.id}`} variant="caption" style={{ color: colors.muted }}>
              {t(lang, 'cc_fromSheet')}: {unitSummary(item.unit_fields, lang)}
            </Text>
          ) : null}

          {item.ownerMatch?.exists ? (
            <View testID={`cc-owner-match-${item.id}`} style={[styles.crossBox, { backgroundColor: colors.cardSubtle, borderColor: colors.border }]}>
              <Text variant="caption" weight="bold" style={{ color: colors.text }}>
                {item.ownerMatch.isVip
                  ? `⭐ ${t(lang, 'cc_vipOwner')}`
                  : `🏠 ${t(lang, 'cc_alreadyOwner')}${item.ownerMatch.name ? `: ${item.ownerMatch.name}` : item.ownerMatch.code ? ` (${item.ownerMatch.code})` : ''}`}
              </Text>
            </View>
          ) : null}

          {item.crossSheet ? (
            <View testID={`cc-cross-${item.id}`} style={[styles.crossBox, { backgroundColor: colors.primarySoft, borderColor: colors.primaryLine }]}>
              <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>
                {t(lang, 'cc_inSheetsN').replace('{n}', String(item.crossSheet.count))}
                {item.crossSheet.lastStatus ? ` · ${t(lang, 'cc_lastStatus')}: ${t(lang, STATUS_KEY[item.crossSheet.lastStatus])}` : ''}
                {item.crossSheet.sheets?.length ? ` (${item.crossSheet.sheets.join(', ')})` : ''}
              </Text>
            </View>
          ) : null}

          {item.notes ? (
            <View style={[styles.noteBox, { backgroundColor: colors.cardSubtle }]}>
              <Text variant="caption" style={{ color: colors.muted }}>{item.notes}</Text>
            </View>
          ) : null}

          <View style={styles.topRow}>
            <View style={styles.flex}><Button home
              testID={`cc-call-${item.id}`}
              size="sm"
              variant="primary"
              icon="phone"
              label={t(lang, 'call')}
              disabled={!dialPhone || blocked}
              onPress={() => {
                Linking.openURL(`tel:${dialPhone}`).catch(() => toast(lang === 'ar' ? 'تعذّر فتح تطبيق الاتصال' : 'Could not open the dialer', true));
                // Back from the dialer (or cancelled), the caller logs what happened.
                if (calling && canAct) setLogRow(item);
              }}
            /></View>
          {canAct && !blocked && dialPhone && !/^\+?20(?!1)/.test(dialPhone) ? (
            <View style={styles.flex}><Button home testID={`cc-whatsapp-${item.id}`} size="sm" variant="secondary" icon="chat" label={t(lang, 'ag_whatsapp')}
              onPress={() => { Linking.openURL(`https://wa.me/${dialPhone.replace(/\D/g, '')}`).catch(() => undefined); }} /></View>
          ) : null}
          </View>
          {canAct && !blocked ? (
            <View style={[styles.sectionDivider, { borderTopColor: colors.border }]}>
              <View style={styles.actionsWrap}>
                {QUICK_OUTCOMES.filter(({ status: st }) => st === 'no_answer' || st === 'not_interested').map(({ status: st, icon }) => (
                  <Button home key={st} testID={`cc-status-${st}-${item.id}`} size="sm" variant="secondary" icon={icon}
                    label={t(lang, STATUS_KEY[st])} disabled={statusMut.isPending || !dialPhone}
                    onPress={() => statusMut.mutate({ row: item, next: st })} />
                ))}
                <PressableScale soft
                  testID={`cc-status-call_back-${item.id}`}
                  accessibilityRole="button"
                  disabled={statusMut.isPending}
                  onPress={() => openCallback(item)}
                  style={[styles.outcomeBtn, styles.outcomeInner, { borderColor: colors.primaryText, backgroundColor: colors.primarySoft }]}
                >
                  <Icon name="calendar" color={colors.primaryInk} size={14} />
                  <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{t(lang, 'cc_call_back')}</Text>
                </PressableScale>
              </View>
            </View>
          ) : null}

          <View style={[styles.sectionDivider, { borderTopColor: colors.border }]}>
            <View style={styles.footerBtns}>
              {blocked && rights.manager ? (
                <Button
                  testID={`cc-unblock-${item.id}`}
                  size="sm"
                  variant="warn"
                  icon="check"
                  label={t(lang, 'cc_unblock')}
                  loading={unblockMut.isPending}
                  onPress={() => setAsk({ title: t(lang, 'cc_unblock'), body: t(lang, 'cc_unblockAsk'), actions: [{ label: t(lang, 'cc_unblock'), variant: 'primary', testID: 'cc-unblock-confirm', onPress: () => unblockMut.mutate(item) }] })}
                />
              ) : null}
              {canConvertLead && (sheetKind !== 'owners' || !canConvertOwner) ? (
                <Button
                  testID={`cc-convert-btn-${item.id}`}
                  size="sm"
                  variant={sheetKind === 'owners' ? 'secondary' : 'tonal'}
                  icon="user-plus"
                  label={t(lang, 'cc_addAsLead')}
                  onPress={() => openConvert(item)}
                />
              ) : null}
              {canConvertOwner && (sheetKind === 'owners' || !canConvertLead) ? (
                <Button
                  testID={`cc-convert-owner-${item.id}`}
                  size="sm"
                  variant={sheetKind === 'owners' ? 'tonal' : 'secondary'}
                  icon="owners"
                  label={calling ? t(lang, 'cc_ownerNext') : t(lang, 'cc_addOwner')}
                  loading={convertOwnerMut.isPending && !convertOwnerMut.variables?.stay}
                  disabled={convertOwnerMut.isPending}
                  onPress={() => convertOwnerMut.mutate({ row: item })}
                />
              ) : null}
              {canConvertOwner && calling && sheetKind === 'owners' ? (
                <Button
                  testID={`cc-convert-owner-stay-${item.id}`}
                  size="sm"
                  variant="secondary"
                  label={t(lang, 'cc_ownerStay')}
                  loading={convertOwnerMut.isPending && Boolean(convertOwnerMut.variables?.stay)}
                  disabled={convertOwnerMut.isPending}
                  onPress={() => convertOwnerMut.mutate({ row: item, stay: true })}
                />
              ) : null}
              {showLeadLink ? (
                <Button
                  testID={`cc-lead-link-${item.id}`}
                  size="sm"
                  variant="tonal"
                  icon="leads"
                  label={`${t(lang, 'cc_openLead')} (${item.converted_lead_ref})`}
                  onPress={() => nav.navigate('Lead', { ref: item.converted_lead_ref! })}
                />
              ) : null}
              {item.canWork || (item.canAssign && !statusLocked && brokers.length > 0) ? <Button testID={`cc-more-${item.id}`} size="sm" variant="quiet" home label={t(lang, 'moreOptions')} onPress={() => setMoreRow(item)} /> : null}
            </View>
          </View>
        </View>
      );
    },
    [brokers.length, calling, colors, convertOwnerMut, elev, isDataEntry, lang, nav, openCallback, openConvert, rights.manager, sheet?.sheet_kind, statusMut, unblockMut],
  );

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={[styles.topBar, { borderBottomColor: colors.border, backgroundColor: colors.card }]}>
        {sheet?.title ? <Text weight="bold">{sheet.title}</Text> : null}
        {sheet ? <View style={styles.topRow}>
          <View style={styles.flex}>
            <Text variant="caption" style={{ color: colors.muted }}>{sheet.source_label} · {t(lang, 'cc_unworked')} ({counts?.unworked ?? 0})</Text>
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
            <Text variant="caption" style={[styles.flex, { color: colors.text }]}>{t(lang, undoDnc ? 'cc_dncSaved' : 'cc_wrongSaved')}</Text>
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

      <Sheet visible={Boolean(moreRow)} onClose={() => setMoreRow(null)} title={t(lang, 'moreOptions')} testID="cc-row-more">

        {moreRow ? (() => {
          const item = moreRow;
          const statusLocked = ['converted', 'existing_lead', 'need_unit', 'unit_collected'].includes(item.status);
          const canAct = item.canWork && !statusLocked;
          const dialPhone = item.call_phone === undefined ? item.phone_e164 : item.call_phone;
          return (
            <ScrollView contentContainerStyle={styles.modalBody}>
              {item.canWork && item.status !== 'do_not_contact' && !item.converted_owner_id && !item.converted_lead_id && item.status !== 'existing_lead' ? (
                (item.sheet_kind ?? sheet?.sheet_kind) === 'owners'
                  ? <Button home variant="secondary" label={t(lang, 'cc_addAsLead')} onPress={() => { setMoreRow(null); openConvert(item); }} />
                  : <Button home variant="secondary" label={t(lang, calling ? 'cc_ownerNext' : 'cc_addOwner')} onPress={() => { setMoreRow(null); convertOwnerMut.mutate({ row: item }); }} />
              ) : null}
              {calling && (item.sheet_kind ?? sheet?.sheet_kind) !== 'owners' && item.canWork && !item.converted_owner_id && item.status !== 'do_not_contact' ?
                <Button home variant="secondary" label={t(lang, 'cc_ownerStay')} onPress={() => { setMoreRow(null); convertOwnerMut.mutate({ row: item, stay: true }); }} /> : null}
              {item.canWork && item.status !== 'unit_collected' ? (
                <Button
                  testID={`cc-create-unit-${item.id}`}
                  size="sm"
                  variant="secondary"
                  icon="building"
                  label={t(lang, 'cc_createUnit')}
                  onPress={() => { setMoreRow(null); openCreateUnit(item); }}
                />
              ) : null}
        <PressableScale soft
          testID="cc-include-notes-toggle"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: includeNotes }}
          onPress={() => setIncludeNotes((v) => !v)}
          style={styles.notesToggleRow}
        >
          <Text variant="caption" weight="bold" style={{ color: includeNotes ? colors.primaryInk : colors.muted }}>
            {includeNotes ? '☑' : '☐'} {t(lang, 'cc_includeNotes')}
          </Text>
        </PressableScale>
              {item.canWork ? (
                <Button
                  testID={`cc-note-btn-${item.id}`}
                  size="sm"
                  variant="quiet" home
                  icon="edit"
                  label={t(lang, 'cc_quickNote')}
                  onPress={() => {
                    setMoreRow(null);
                    setInlineNote(item.notes ?? '');
                    setNoteRow(item);
                  }}
                />
              ) : null}
              {item.canAssign && !statusLocked && brokers.length > 0 ? (
                <Button
                  testID={`cc-assign-btn-${item.id}`}
                  size="sm"
                  variant="quiet" home
                  icon="team"
                  label={t(lang, 'cc_assignRow')}
                  onPress={() => { setMoreRow(null); setAssignTarget({ kind: 'row', row: item }); }}
                />
              ) : null}
              {canAct && dialPhone && item.status !== 'do_not_contact' ? <>
                <Button home variant="secondary" testID={`cc-status-wrong_number-${item.id}`} label={t(lang, 'cc_wrong_number')} disabled={statusMut.isPending}
                  onPress={() => { setMoreRow(null); statusMut.mutate({ row: item, next: 'wrong_number' }); }} />
                <Button home variant="critical" testID={`cc-status-do_not_contact-${item.id}`} label={t(lang, 'cc_do_not_contact')} disabled={statusMut.isPending}
                  onPress={() => { setMoreRow(null); setAsk({ title: t(lang, 'cc_dncAsk'), body: t(lang, 'cc_dncAskBody'), actions: [{ label: t(lang, 'cc_do_not_contact'), variant: 'danger', testID: 'cc-dnc-confirm', onPress: () => statusMut.mutate({ row: item, next: 'do_not_contact' }) }] }); }} />
              </> : null}
              {canAct && dialPhone ? (
                <Button
                  testID={`cc-removal-${item.id}`}
                  size="sm"
                  variant="quiet" home
                  icon="trash"
                  label={t(lang, 'cc_requestRemoval')}
                  loading={removalMut.isPending}
                  onPress={() => { setMoreRow(null); setAsk({ title: t(lang, 'cc_requestRemoval'), body: t(lang, 'cc_requestRemovalBody'), actions: [{ label: t(lang, 'cc_requestRemoval'), variant: 'primary', testID: 'cc-removal-confirm', onPress: () => removalMut.mutate(item) }] }); }}
                />
              ) : null}
            </ScrollView>
          );
        })() : null}
      </Sheet>
      <Sheet visible={sheetMenu} onClose={() => setSheetMenu(false)} title={t(lang, 'cc_manageSheet')} testID="cc-management-sheet">
        <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.modalBody}>
          {rights.manager ? <>
            <Button testID="cc-open-results" variant="secondary" label={t(lang, 'cc_results')} onPress={() => { setSheetMenu(false); setShowResults(true); }} />
            <Button variant="secondary" label={t(lang, 'cc_campaigns')} onPress={() => { setSheetMenu(false); setShowRuns(true); }} />
            <Button testID="cc-open-review" variant="secondary" label={t(lang, 'cc_reviewNumbers')} onPress={() => { setSheetMenu(false); setShowReview(true); }} />
            <Button testID="cc-open-blocked" variant="secondary" label={t(lang, 'cc_do_not_contact')} onPress={() => { setSheetMenu(false); setShowBlocked(true); }} />
          </> : null}
          {sheet?.canManage && brokers.length > 0 ? <Button testID="cc-assign-sheet" variant="secondary" label={t(lang, 'cc_assignSheet')} onPress={() => { setSheetMenu(false); setAssignTarget({ kind: 'sheet' }); }} /> : null}
          {sheet?.canManage ? <Button testID="cc-archive-sheet" variant="quiet" home label={t(lang, sheet.status === 'archived' ? 'cc_restoreSheet' : 'cc_archiveSheet')} onPress={() => {
            setSheetMenu(false);
            const archived = sheet.status !== 'archived';
            setAsk({ title: t(lang, archived ? 'cc_archiveSheet' : 'cc_restoreSheet'), body: t(lang, 'cc_archiveConfirm'), actions: [{ label: t(lang, 'save'), variant: 'primary', onPress: () => archiveSheetMut.mutate(archived) }] });
          }} /> : null}
        </ScrollView>
      </Sheet>
      {showRuns && sheet && rights.manager ? <ColdCallRunsSheet sheetId={sheetId} archived={sheet.status === 'archived'} lang={lang} onClose={() => setShowRuns(false)} /> : null}
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="cc-confirm-sheet" />
      {showResults && sheet ? <ColdCallResultsSheet sheetId={sheetId} lang={lang} onClose={() => setShowResults(false)} /> : null}
      {showReview && sheet ? <ColdCallReviewSheet sheetId={sheetId} lang={lang} onClose={() => setShowReview(false)} /> : null}
      {showBlocked ? <ColdCallBlockedSheet lang={lang} onClose={() => setShowBlocked(false)} /> : null}
      <Sheet visible={Boolean(logRow)} onClose={() => setLogRow(null)} title={t(lang, 'cc_logOutcome')} testID="cc-log-sheet">
        <View style={styles.modalBody}>
          {QUICK_OUTCOMES.map(({ status: st }) => (
            <Button
              key={st}
              testID={`cc-log-${st}`}
              variant={st === 'do_not_contact' ? 'danger' : 'secondary'}
              label={t(lang, STATUS_KEY[st])}
              disabled={statusMut.isPending}
              loading={statusMut.isPending && statusMut.variables?.next === st}
              onPress={() => {
                if (!logRow) return;
                const row = logRow;
                if (st === 'do_not_contact') {
                  setLogRow(null);
                  setAsk({ title: t(lang, 'cc_dncAsk'), body: t(lang, 'cc_dncAskBody'), actions: [{ label: t(lang, 'cc_do_not_contact'), variant: 'danger', testID: 'cc-dnc-confirm', onPress: () => statusMut.mutate({ row, next: st }) }] });
                } else statusMut.mutate({ row, next: st });
              }}
            />
          ))}
          <Button testID="cc-log-call_back" variant="secondary" label={t(lang, 'cc_call_back')} onPress={() => { const row = logRow; setLogRow(null); if (row) openCallback(row); }} />
          <Button variant="quiet" home label={t(lang, 'cancel')} onPress={() => setLogRow(null)} />
        </View>
      </Sheet>
      <Sheet visible={Boolean(callbackRow)} onClose={() => setCallbackRow(null)} title={t(lang, 'cc_callbackWhen')} testID="cc-callback-modal">
        <View style={styles.modalBody}>
          <DayPicker testID="cc-cb-day" today={cairoToday()} value={cbDay} onChange={setCbDay} lang={lang} />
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
          {(() => {
            const assignPending = assignRowMut.isPending || assignSheetMut.isPending;
            const activeAssignee = assignSheetMut.isPending
              ? (assignSheetMut.variables?.assigneeId ?? '__none__')
              : assignRowMut.isPending
                ? (assignRowMut.variables?.assigneeId ?? '__none__')
                : null;
            return (
              <>
                <Button
                  variant="secondary"
                  label={t(lang, 'unassigned')}
                  loading={activeAssignee === '__none__'}
                  disabled={assignPending}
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
                    loading={activeAssignee === b.id}
                    disabled={assignPending}
                    onPress={() => {
                      if (!assignTarget) return;
                      if (assignTarget.kind === 'sheet') assignSheetMut.mutate({ assigneeId: b.id });
                      else assignRowMut.mutate({ row: assignTarget.row, assigneeId: b.id });
                    }}
                  />
                ))}
              </>
            );
          })()}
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
              <PressableScale soft
                testID="cc-route-keep"
                accessibilityRole="button"
                accessibilityState={{ selected: convRoute === 'self' }}
                onPress={() => setConvRoute('self')}
                style={[styles.routeBtn, { borderColor: convRoute === 'self' ? colors.primaryText : colors.muted, backgroundColor: convRoute === 'self' ? colors.primarySoft : colors.card }]}
              >
                <Text variant="caption" weight="bold" style={{ color: convRoute === 'self' ? colors.primaryInk : colors.text }}>{t(lang, 'cc_keepForMe')}</Text>
              </PressableScale>
              {canRoundRobin ? (
                <PressableScale soft
                  testID="cc-route-rr"
                  accessibilityRole="button"
                  accessibilityState={{ selected: convRoute === 'round_robin' }}
                  onPress={() => setConvRoute('round_robin')}
                  style={[styles.routeBtn, { borderColor: convRoute === 'round_robin' ? colors.primaryText : colors.muted, backgroundColor: convRoute === 'round_robin' ? colors.primarySoft : colors.card }]}
                >
                  <Text variant="caption" weight="bold" style={{ color: convRoute === 'round_robin' ? colors.primaryInk : colors.text }}>{t(lang, 'cc_roundRobin')}</Text>
                </PressableScale>
              ) : null}
            </View>
          )}
          <Button
            testID="cc-convert-confirm"
            label={calling ? t(lang, 'cc_saveNext') : t(lang, 'cc_addAsLead')}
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
          {calling ? (
            <Button
              testID="cc-convert-stay"
              variant="secondary"
              label={t(lang, 'cc_saveStay')}
              disabled={convertMut.isPending}
              onPress={() => {
                if (!convertRow) return;
                convertMut.mutate({ row: convertRow, name: convName, notes: convNotes, routeChoice: isDataEntry ? 'round_robin' : convRoute, stay: true });
              }}
            />
          ) : null}
          <Button variant="secondary" label={t(lang, 'cancel')} onPress={() => setConvertRow(null)} />
        </View>
      </Sheet>

      <Sheet visible={Boolean(noteRow)} onClose={() => setNoteRow(null)} title={t(lang, 'cc_quickNote')}>
        <View style={styles.modalBody}>
          <Field label={t(lang, 'cc_notesPh')} value={inlineNote} onChangeText={setInlineNote} multiline />
          <Button
            testID="cc-save-note"
            label={t(lang, 'cc_saveNote')}
            loading={notesMut.isPending}
            onPress={() => {
              if (!noteRow) return;
              notesMut.mutate({ row: noteRow, notes: inlineNote });
            }}
          />
          <Button variant="secondary" label={t(lang, 'cancel')} onPress={() => setNoteRow(null)} />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  person: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  topBar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, gap: spacing.sm },
  notesToggleRow: { paddingTop: spacing.xs },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  toolsRow: { gap: spacing.xs, paddingVertical: 2 },
  queueStrip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  errorBanner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, borderWidth: 1 },
  tabsRow: { gap: spacing.xs, paddingVertical: spacing.xs },
  tabChip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: 999, borderWidth: 1 },
  list: { padding: spacing.lg },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm, marginBottom: spacing.md },
  rowHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  crossBox: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  noteBox: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md },
  sectionDivider: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: spacing.xs },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  outcomeBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.md, borderWidth: 1 },
  outcomeInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  footerBtns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quietRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  modalBody: { gap: spacing.sm, marginTop: spacing.sm },
  pickerScroll: { maxHeight: 340 },
  routeRow: { flexDirection: 'row', gap: spacing.sm },
  routeBtn: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1 },
});

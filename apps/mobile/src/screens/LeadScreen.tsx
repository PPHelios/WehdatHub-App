import { useConfirmWarning } from '../components/useConfirmWarning';
import React, { useRef, useState } from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tick } from '../haptics';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE, ApiClientError, visibleLeadStages } from '@wehdathub/shared';
import type { ApiLead, LeadDetail, LeadRequestCriteria, LeadStage } from '@wehdathub/shared';
import { api } from '../api';
import { teamOptions } from '../queries';
import { currentLang } from '../auth';
import { LeadOffers } from '../components/LeadOffers';
import { MatchReasons } from '../components/MatchReasons';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { ContactRow, waNumber } from '../components/ContactRow';
import { looksLikePhone, PhoneText } from '../components/PhoneText';
import { useConfirmAction } from '../components/ConfirmAction';
import { TimelineEntry } from '../components/TimelineEntry';
import { Pill } from '../components/Pill';
import { stageTone } from '../components/LeadCard';
import { Field } from '../components/Field';
import { SentLinkHistory } from '../components/SentLinkHistory';
import { Section, SectionGroup } from '../components/Section';
import { ActionDock } from '../components/ActionDock';
import { HubTabs } from '../components/HubTabs';
import { LeadPaymentCard } from '../components/LeadPaymentCard';
import { Sheet } from '../components/Sheet';
import { usage, useScreenLoad } from '../usage';
import { LeadActions } from '../components/LeadActions';
import { LeadHelpAskRow, LeadHelpBanner } from '../components/LeadHelpSection';
import { LeadRequestFields } from '../components/LeadRequestFields';
import { ViewingForm } from '../components/ViewingForm';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText, missingAlertText } from '../errors';
import { sourceLabel } from '../sourceLabel';
import { useAuth } from '../auth';
import { Avatar, hidesAvatar } from '../components/Avatar';
import { stageLabel, t } from '../i18n';
import { lastCallLine } from '../lastCall';
import { shareServerFile } from '../shareFile';
import { toast } from '../components/Toast';
import { ShowingReason } from '../components/ShowingReason';
import { eventText } from '../leadEvents';
import type { RootStackParams } from '../navigation';
import { isSoloWorkspace, useRights, useRightsState } from '../rights';
import { radius, spacing, useTheme } from '../theme';
import { sx } from '../sharedStyles';

type LeadTab = 'summary' | 'requests' | 'history';

function LeadRequests({ lead, canWork, initialAdding = false }: { lead: ApiLead; canWork: boolean; initialAdding?: boolean }) {
  const closed = lead.stage === 'won' || lead.stage === 'lost' || lead.stage === 'junk';
  const lang = currentLang();
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const key = ['lead', lead.ref, 'matches'];
  const q = useQuery({ queryKey: key, queryFn: () => api.leadMatches(lead.ref) });
  // The units marked for this client, up to the five a shortlist holds.
  const shortlisted = [...new Set((q.data?.requests ?? []).flatMap((r) => r.items.filter((u) => u.matchStatus === 'shortlisted').map((u) => u.code)))].slice(0, 5);
  const [criteria, setCriteria] = useState<LeadRequestCriteria>({});
  const [adding, setAdding] = useState(initialAdding);
  const [editing, setEditing] = useState<{ id: string; criteria: LeadRequestCriteria } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const refresh = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ['lead', lead.ref] }), qc.invalidateQueries({ queryKey: ['clientRequests'] })]);
  };
  const save = useMutation({
    mutationFn: () => api.addLeadRequest(lead.ref, criteria),
    onSuccess: async () => {
      setAdding(false);
      setCriteria({});
      await refresh();
    },
  });
  const update = useMutation({
    mutationFn: () => api.updateLeadRequest(lead.ref, editing!.id, editing!.criteria),
    onSuccess: async () => {
      setEditing(null);
      await refresh();
    },
  });
  const emptyCriteria = (c: LeadRequestCriteria) => !c.place?.trim() && !c.type && !c.types?.length && !c.budget?.trim() && !c.bedrooms_min?.trim() && !c.bedrooms_max?.trim();
  const runAction = async (id: string, fn: () => Promise<unknown>, okMsg?: string) => {
    if (busyKey) return;
    setBusyKey(id);
    try {
      await fn();
      if (okMsg) toast(okMsg);
      await refresh();
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setBusyKey(null);
    }
  };

  return <>
    {q.isPending ? <Loading kind="lines" label={t(lang, 'loading')} /> : null}
    {q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} /> : null}
    {q.data?.requests.length === 0 ? <Text style={{ color: colors.muted }}>{t(lang, 'noRequests')}</Text> : null}
    {canWork && shortlisted.length >= 2 ? <Button testID="lead-shortlist" variant="secondary" label={`${t(lang, 'slSend')} (${shortlisted.length})`} onPress={() => nav.navigate('Compare', { codes: shortlisted, lead: lead.ref })} /> : null}
    {q.data?.requests.map((request) => {
      const blocked = request.alertsBlocked ?? [];
      const alertsOn = request.alertsEnabled !== false && blocked.length === 0;
      const busy = Boolean(busyKey);
      return (
        <View key={request.id} style={styles.box}>
          <Text weight="bold" style={{ color: colors.text }}>{request.summary}</Text>
          <Text style={{ color: colors.muted }}>{request.total} · {t(lang, 'matchesN')}</Text>
          <Text variant="caption" style={{ color: alertsOn && !closed ? colors.primaryInk : colors.muted }}>
            {alertsOn
              ? closed
                ? (lang === 'ar' ? 'التنبيهات هتشتغل لما تفتح الليد تاني' : 'Alerts start when the lead is reopened')
                : (lang === 'ar' ? '🔔 التنبيهات شغالة' : '🔔 Alerts on')
              : blocked.length ? missingAlertText(blocked, lang) : (lang === 'ar' ? '🔕 التنبيهات متوقفة' : '🔕 Alerts paused')}
          </Text>
          {canWork ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {alertsOn ? (
                <Button size="sm" variant="secondary" label={lang === 'ar' ? 'وقّف التنبيهات' : 'Pause alerts'}
                  loading={busyKey === `pause:${request.id}`} disabled={busy}
                  onPress={() => runAction(`pause:${request.id}`, () => api.setLeadRequestAlerts(lead.ref, request.id, false))} />
              ) : !blocked.length ? (
                <Button size="sm" variant="secondary" label={lang === 'ar' ? 'شغّل التنبيهات' : 'Resume alerts'}
                  loading={busyKey === `resume:${request.id}`} disabled={busy}
                  onPress={() => runAction(`resume:${request.id}`, () => api.setLeadRequestAlerts(lead.ref, request.id, true))} />
              ) : null}
              <Button size="sm" variant="secondary" label={t(lang, 'markFulfilled')}
                loading={busyKey === `fulfil:${request.id}`} disabled={busy}
                onPress={() => runAction(`fulfil:${request.id}`, () => api.fulfilLeadRequest(lead.ref, request.id))} />
              {request.edit && editing?.id !== request.id ? (
                <Button size="sm" variant="secondary" testID={`lead-request-edit-${request.id}`} label={t(lang, 'editRequest')} disabled={busy}
                  onPress={() => { update.reset(); setEditing({ id: request.id, criteria: request.edit! }); }} />
              ) : null}
            </View>
          ) : null}
          {canWork && editing?.id === request.id ? <>
            <LeadRequestFields lang={lang} tenant={lead.kind === 'tenant'} value={editing.criteria} onChange={(criteria) => setEditing({ id: request.id, criteria })} expanded />
            {update.isError ? <Text style={{ color: colors.danger }}>{errorText(update.error, lang)}</Text> : null}
            <Button testID="lead-request-save" label={t(lang, 'save')} loading={update.isPending} disabled={emptyCriteria(editing.criteria)} onPress={() => update.mutate()} />
            <Button label={t(lang, 'cancel')} variant="secondary" disabled={update.isPending} onPress={() => setEditing(null)} />
          </> : null}
          {request.items.map((unit) => {
            const age = unit.isPrimary
              ? (lang === 'ar' ? 'سعر مطور' : 'Developer catalogue')
              : unit.updatedDaysAgo === 0
                ? (lang === 'ar' ? 'اتحدثت النهاردة' : 'Updated today')
                : unit.updatedDaysAgo != null
                  ? (lang === 'ar' ? `آخر تحديث من ${unit.updatedDaysAgo} يوم` : `Last updated ${unit.updatedDaysAgo}d ago`)
                  : '';
            const meta = [unit.priceDisplay, unit.compound || unit.area, age].filter(Boolean).join(' · ');
            return (
              <View key={unit.code} style={{ gap: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Button variant="secondary" size="sm"
                  label={unit.title ? `${unit.code} · ${unit.title}` : unit.code} onPress={() => nav.navigate('Unit', { code: unit.code })} />
                {meta ? <Text variant="caption" style={{ color: colors.muted }}>{meta}</Text> : null}
                <MatchReasons reasons={unit.reasons} lang={lang} />
                {(unit.pendingReports ?? 0) > 0 ? (
                  <Text variant="caption" style={{ color: colors.danger }}>{lang === 'ar' ? '⏳ في تحديث قيد المراجعة' : '⏳ Update pending review'}</Text>
                ) : null}
                {unit.matchStatus === 'shortlisted' ? (
                  <Text variant="caption" style={{ color: colors.primaryInk }}>{lang === 'ar' ? 'في المفضلة ✓' : 'Shortlisted ✓'}</Text>
                ) : unit.matchStatus === 'sent_to_client' ? (
                  <Text variant="caption" style={{ color: colors.muted }}>{lang === 'ar' ? 'اتبعتت للعميل ✓' : 'Sent to client ✓'}</Text>
                ) : null}
                {canWork ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    {unit.matchStatus !== 'sent_to_client' ? (
                      <Button size="sm" variant="secondary" label={lang === 'ar' ? 'اتأكدت إنها اتبعتت' : 'Confirm sent'}
                        loading={busyKey === `sent:${request.id}:${unit.code}`} disabled={busy}
                        onPress={() => runAction(`sent:${request.id}:${unit.code}`, () => api.confirmUnitShare(lead.ref, unit.code))} />
                    ) : null}
                    {unit.matchStatus === 'shortlisted' ? (
                      <Button size="sm" variant="secondary" label={lang === 'ar' ? 'إزالة من المفضلة' : 'Remove shortlist'}
                        loading={busyKey === `unshort:${request.id}:${unit.code}`} disabled={busy}
                        onPress={() => runAction(`unshort:${request.id}:${unit.code}`, () => api.setLeadMatchStatus(lead.ref, { code: unit.code, status: 'new', searchId: request.id }))} />
                    ) : (
                      <Button size="sm" variant="secondary" label={lang === 'ar' ? 'تفضيل' : 'Shortlist'}
                        loading={busyKey === `short:${request.id}:${unit.code}`} disabled={busy}
                        onPress={() => runAction(`short:${request.id}:${unit.code}`, () => api.setLeadMatchStatus(lead.ref, { code: unit.code, status: 'shortlisted', searchId: request.id }))} />
                    )}
                    <Button size="sm" variant="secondary" label={lang === 'ar' ? 'استبعاد' : 'Dismiss'}
                      loading={busyKey === `dis:${request.id}:${unit.code}`} disabled={busy}
                      onPress={() => runAction(`dis:${request.id}:${unit.code}`, async () => {
                        await api.setLeadMatchStatus(lead.ref, { code: unit.code, status: 'dismissed', searchId: request.id });
                        const before = unit.matchStatus === 'shortlisted' ? 'shortlisted' : 'new';
                        toast(lang === 'ar' ? `استبعدنا ${unit.code}` : `${unit.code} dismissed`, false, {
                          label: lang === 'ar' ? 'تراجع' : 'Undo',
                          onPress: () => { runAction(`undo:${request.id}:${unit.code}`, () => api.setLeadMatchStatus(lead.ref, { code: unit.code, status: before, searchId: request.id })); },
                        });
                      })} />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      );
    })}
    {canWork && (adding ? <>
      <LeadRequestFields lang={lang} tenant={lead.kind === 'tenant'} value={criteria} onChange={setCriteria} expanded />
      {save.isError ? <Text style={{ color: colors.danger }}>{errorText(save.error, lang)}</Text> : null}
      <Button label={t(lang, 'save')} loading={save.isPending} disabled={emptyCriteria(criteria)} onPress={() => save.mutate()} />
      <Button label={t(lang, 'cancel')} variant="secondary" disabled={save.isPending} onPress={() => { setAdding(false); setCriteria({}); save.reset(); }} />
    </> : <Button label={t(lang, 'addRequest')} variant="secondary" onPress={() => setAdding(true)} />)}
  </>;
}

export function LeadScreen({ leadRef, onHistoryNavigate }: { leadRef?: string; onHistoryNavigate?: () => void } = {}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const routeParams = useRoute<RouteProp<RootStackParams, 'Lead'>>().params;
  const routeRef = routeParams?.ref;
  const viewingAt = routeParams?.viewingAt;
  const asked = routeParams?.schedule ?? (viewingAt ? 'viewing' : undefined);
  const autoAddRequest = Boolean(routeParams?.addRequest);
  const [scheduling, setScheduling] = useState(Boolean(asked));
  const [scheduleKind, setScheduleKind] = useState<'call' | 'viewing'>(asked ?? 'call');
  const [assignNote, setAssignNote] = useState('');
  const [outcomePrompt, setOutcomePrompt] = useState<'retry' | 'interested' | 'wrong_number' | 'not_interested' | null>(null);
  const [tab, setTab] = useState<LeadTab>(autoAddRequest ? 'requests' : 'summary');
  const [seen, setSeen] = useState<LeadTab[]>([tab]);
  const [stageOpen, setStageOpen] = useState(false);
  const [logging, setLogging] = useState(false);
  const [openRequests, setOpenRequests] = useState(autoAddRequest);
  const panesY = useRef(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const jumped = useRef(!asked);
  const ref = leadRef ?? routeRef ?? '';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lead', ref], queryFn: () => api.lead(ref) });
  useScreenLoad('lead', Boolean(q.data));
  const [note, setNote] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [askLost, setAskLost] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [movedWa, setMovedWa] = useState<string | null>(null);
  const { guard, sheet: warningSheet } = useConfirmWarning(lang);
  const { workspace } = useRightsState();
  const rights = useRights();
  const meId = useAuth((s) => s.broker?.id);
  /** Asks the server for a file (client data zip, calendar entry) and opens the phone's share sheet with it. */
  const shareFile = async (get: () => Promise<Parameters<typeof shareServerFile>[0]>, failKey: 'exportFail' | 'noOpenViewing') => {
    try {
      await shareServerFile(await get());
    } catch (e) {
      toast(e instanceof ApiClientError && e.status === 429 ? t(lang, 'exportLimit') : e instanceof ApiClientError && e.status === 404 ? t(lang, failKey) : t(lang, 'exportFail'), true);
    }
  };
  const team = useQuery(teamOptions(!isSoloWorkspace(workspace) && (rights.team || rights.manager || rights.agencyOwner || rights.teamLead)));
  const { confirm, sheet: confirmSheet } = useConfirmAction();

  /** Every quick action: send it with the version the screen shows; a 409 means it changed elsewhere, so show the latest. */
  const act = useMutation<unknown, Error, (lead: ApiLead) => Promise<{ lead: ApiLead }>>({
    mutationFn: async (run) => {
      const cur = (qc.getQueryData(['lead', ref]) as LeadDetail | undefined)?.lead;
      if (!cur) throw new Error('no lead');
      return run(cur);
    },
    onSuccess: async () => {
      tick();
      setMessage(null);
      await Promise.all([qc.invalidateQueries({ queryKey: ['lead', ref] }), qc.invalidateQueries({ queryKey: ['leads'] }), qc.invalidateQueries({ queryKey: ['today'] }), qc.invalidateQueries({ queryKey: ['inbox'] }), qc.invalidateQueries({ queryKey: ['viewings'] })]);
    },
    onError: async (e) => {
      setMessage(e instanceof ApiClientError && e.status === 409 && !e.extra.warning ? t(lang, 'leadChanged') : e instanceof ApiClientError && e.code === 'past' ? t(lang, 'pastTime') : e instanceof ApiClientError && e.code === 'note_empty' ? t(lang, 'noteEmpty') : errorText(e, lang));
      await qc.invalidateQueries({ queryKey: ['lead', ref] });
    },
    onSettled: () => setBusyAction(null),
  });
  const run = (fn: (l: ApiLead) => Promise<{ lead: ApiLead }>, action?: string) => {
    if (action) setBusyAction(action);
    return act.mutateAsync(fn).then(() => true, () => false);
  };

  if (q.isPending) return <Loading kind="lines" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const { lead, timeline } = q.data;
  const isClosed = lead.stage === 'won' || lead.stage === 'lost' || lead.stage === 'junk';
  const handoverNote = timeline.find((e) => e.kind === 'assigned')?.text ?? null;
  const hasOpenFollowUp = Boolean(lead.nextFollowUpAt);
  const canWork = q.data.canWork ?? true;
  const canCollaborate = canWork || q.data.canCollaborate;
  const followUp = (at: Date) => act.mutateAsync((l) => api.leadFollowUp(l.ref, l.version, at.toISOString(), 'call')).then(() => true, () => false);
  // A moved showing: the client still has the old time, so offer the message with the new one.
  const postpone = () => {
    setMovedWa(null);
    void run(async (l) => {
      const r = await api.postponeLeadFollowUp(l.ref, l.version);
      setMovedWa(r.moved?.wa ?? null);
      return r;
    }, 'fuPostpone');
  };
  const sendMoved = movedWa ? <Button testID="lead-moved-send" label={lang === 'ar' ? 'ابعت الميعاد الجديد للعميل على واتساب' : 'Send the new time on WhatsApp'} onPress={() => { void Linking.openURL(movedWa); }} /> : null;
  // A lead with a live deal asks before it is marked Lost.
  const markLost = () => guard(ref, t(lang, 'confirmLost'), async (yes) => {
    const cur = (qc.getQueryData(['lead', ref]) as LeadDetail | undefined)?.lead;
    if (!cur) throw new Error('no lead');
    await api.leadStage(cur.ref, cur.version, 'lost', lostReason.trim(), ...(yes.confirmLiveDeal ? [yes] : []));
    tick();
    setMessage(null);
    setAskLost(false);
    setStageOpen(false);
    setLostReason('');
    await Promise.all([qc.invalidateQueries({ queryKey: ['lead', ref] }), qc.invalidateQueries({ queryKey: ['leads'] }), qc.invalidateQueries({ queryKey: ['today'] }), qc.invalidateQueries({ queryKey: ['inbox'] }), qc.invalidateQueries({ queryKey: ['viewings'] })]);
  }).catch(async (e) => {
    setMessage(e instanceof ApiClientError && e.status === 409 && !e.extra.warning ? t(lang, 'leadChanged') : errorText(e, lang));
    await qc.invalidateQueries({ queryKey: ['lead', ref] });
  });
  const openSchedule = (kind: 'call' | 'viewing') => {
    setLogging(false);
    showTab('summary');
    setScheduleKind(kind);
    setScheduling(true);
    jumped.current = false;
  };
  const dial = (phone: string) => {
    Linking.openURL(`tel:+${waNumber(phone)}`).catch(() => toast(lang === 'ar' ? 'تعذّر فتح تطبيق الاتصال' : 'Could not open the dialer', true));
  };
  const recordOutcome = async (outcome: 'no_answer' | 'busy' | 'call_later' | 'interested' | 'not_interested' | 'wrong_number') => {
    setOutcomePrompt(null);
    if (await run((l) => api.leadCalled(l.ref, l.version, outcome), outcome)) {
      setOutcomePrompt(outcome === 'no_answer' || outcome === 'busy' || outcome === 'call_later' ? 'retry' : outcome);
    } else setLogging(false);
  };
  const cancelShowing = () => confirm({
    title: t(lang, 'cancelShowingAsk'), body: lead.ref, label: t(lang, 'cancelShowing'), danger: true, done: t(lang, 'showingCancelled'),
    run: async () => {
      try {
        await api.cancelShowing(lead.ref, lead.version);
      } finally {
        await Promise.all(['lead', 'leads', 'today', 'inbox', 'viewings'].map((key) => qc.invalidateQueries({ queryKey: key === 'lead' ? [key, ref] : [key] })));
      }
    },
  });
  const cancelCall = () => confirm({
    title: t(lang, 'cancelCallAsk'), body: lead.ref, label: t(lang, 'cancelCall'), danger: true,
    run: async () => {
      try {
        const r = await api.cancelFollowUpCall(lead.ref, lead.version);
        const event = r.undoEventId;
        // One toast only: a second "cancelled" message after it would take the Undo away.
        toast(t(lang, 'callCancelled'), false, event ? { label: lang === 'ar' ? 'تراجع' : 'Undo', onPress: () => { void run((l) => api.undoLeadAction(l.ref, event), 'undo').then((ok) => { if (ok) toast(t(lang, 'callRestored')); }); } } : undefined);
      } finally {
        await Promise.all(['lead', 'leads', 'today', 'inbox', 'viewings'].map((key) => qc.invalidateQueries({ queryKey: key === 'lead' ? [key, ref] : [key] })));
      }
    },
  });
  const cancelCallButton = lead.followUpKind === 'call' ? <Button size="sm" variant="quiet" testID="lead-follow-up-cancel" label={t(lang, 'cancelCall')} disabled={act.isPending} onPress={cancelCall} /> : null;
  const completeShowing = (came: boolean, action: string) => run((l) => api.completeLeadFollowUp(l.ref, l.version, undefined, true, came), action);
  const showingButtons = (prefix: 'lead-next-showing' | 'lead-showing') => (
    <View style={styles.pair}>
      {([[true, 'came', 'العميل حضر', 'Client came'], [false, 'no-show', 'ما حضرش', 'No-show']] as const).map(([came, id, ar, en]) => (
        <View key={id} style={sx.flex1}>
          <Button size="sm" variant="secondary" testID={`${prefix}-${id}`} label={lang === 'ar' ? ar : en} loading={busyAction === `${prefix}-${id}`} disabled={act.isPending}
            onPress={() => completeShowing(came, `${prefix}-${id}`)} />
        </View>
      ))}
    </View>
  );
  const addRequestButton = lead.stage === 'won' && canWork && (lead.kind === 'buyer' || lead.kind === 'tenant') ? (
    <Button size="sm" variant="secondary" testID="lead-won-add-request" label={t(lang, 'addRequest')}
      onPress={() => { setOpenRequests(true); showTab('requests'); }} />
  ) : null;
  const next = q.data.nextAction;
  const stagePill = <Pill tone={stageTone(lead.stage)} label={stageLabel(lang, lead.stage)} testID="lead-profile-stage" />;
  const visibleStages = visibleLeadStages(workspace, { currentStage: lead.stage });
  const isSolo = Boolean(workspace?.solo || workspace?.mode === 'solo');
  const stageOptions = visibleStages.map((s) => ({ value: s, label: stageLabel(lang, s) }));

  const phone = lead.phones[0];
  const openChat = (to: string) => { usage('whatsapp_tap', true, undefined, { kind: 'lead' }); Linking.openURL(`https://wa.me/${waNumber(to)}`).catch(() => undefined); };
  const hasRequests = lead.kind === 'buyer' || lead.kind === 'tenant';
  const canAssign = q.data.canAssign ?? rights.team;
  const canManage = canWork && (rights.manager || rights.agencyOwner);
  const showTab = (id: LeadTab) => { setTab(id); setSeen((was) => (was.includes(id) ? was : [...was, id])); };
  // A visited tab stays alive behind the others, so words typed in it are not lost.
  const pane = (id: LeadTab, body: () => React.ReactNode) => (seen.includes(id) ? <View key={id} style={[styles.pane, tab !== id && styles.hidden]}>{body()}</View> : null);
  const meta = [lead.createdByName ? `${t(lang, 'addedBy')} ${lead.createdByName}` : null, lead.source ? sourceLabel(lead.source, lang) : null].filter(Boolean).join(' · ');

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
    <ScrollView ref={scroll} style={styles.flex} stickyHeaderIndices={[1]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={async () => { await q.refetch(); }} />}>
      <View testID="lead-profile" style={styles.profile}>
        <View style={styles.identity}>
          <View style={styles.flex}>
            {looksLikePhone(lead.name)
              ? <PhoneText accessibilityRole="header" value={lead.name!} variant="title" style={{ color: colors.text }} />
              : <Text accessibilityRole="header" variant="title" style={{ color: colors.text }}>{lead.name || lead.ref}</Text>}
            {meta ? <Text testID="lead-added-by" variant="caption" style={{ color: colors.muted }}>{meta}</Text> : null}
          </View>
          {lead.name && lead.name !== lead.ref ? <Pill testID="lead-ref" label={lead.ref} copy="lead_ref" /> : null}
        </View>
        {!isSolo || lead.phones.length === 1 ? (
          <View style={styles.assignee}>
            {!isSolo && lead.assignee ? <Avatar name={lead.assignee} uri={lead.assigneeAvatarUrl} size={28} hidden={hidesAvatar(lead.assigneeRole)} /> : null}
            {!isSolo ? <Text testID="lead-assignee" variant="caption" style={[styles.flex, { color: colors.muted }]}>{t(lang, 'assignedTo')}: {lead.assigneeId && lead.assigneeId === meId ? t(lang, 'you') : lead.assignee ?? t(lang, 'unassigned')}</Text> : null}
            {lead.phones.length === 1 ? <PhoneText testID={`lead-phone-${phone}`} copyable value={phone} variant="bodySm" style={{ color: colors.text }} /> : null}
          </View>
        ) : null}
        {lastCallLine(lead, lang) ? <Text testID="lead-last-call" variant="caption" style={{ color: lead.lastCallOutcome === 'no_answer' ? colors.danger : colors.muted }}>{lastCallLine(lead, lang)}</Text> : null}
        {lead.phones.length > 1 ? lead.phones.map((to) => <ContactRow key={to} phone={to} kind="lead" lang={lang} />) : null}
      </View>
      <HubTabs<LeadTab> testID="lead-tabs" active={tab} onSelect={showTab} tabs={[
        { id: 'summary', label: t(lang, 'tabSummary'), testID: 'lead-tab-summary' },
        { id: 'requests', label: hasRequests ? t(lang, 'leadTabRequests') : t(lang, 'leadOffers'), testID: 'lead-tab-requests' },
        { id: 'history', label: t(lang, 'history'), testID: 'lead-tab-history' },
      ]} />
      <View style={styles.panes} onLayout={(e) => { panesY.current = e.nativeEvent.layout.y; }}>
      {message ? <Text testID="lead-message" style={{ color: colors.danger }}>{message}</Text> : null}
      {pane('summary', () => <>
      {!isSolo ? <LeadHelpBanner lead={lead} lang={lang} onUpdated={() => { void qc.invalidateQueries({ queryKey: ['lead', lead.ref] }); }} /> : null}
      <SectionGroup testID="lead-stage-panel">
        {canCollaborate ? (
        <Section testID="sec-stage" title={t(lang, 'stage')} value={stagePill} open={stageOpen} onToggle={setStageOpen}>
          <Chips<LeadStage> options={stageOptions} value={lead.stage} onChange={async (s) => { if (s === 'lost') setAskLost(true); else if (await run((l) => api.leadStage(l.ref, l.version, s))) setStageOpen(false); }} />
          {askLost ? (
            <View style={styles.box}>
              <View style={styles.chips}>
                {([
                  ['السعر عالي عليه', 'Price too high'],
                  ['الميزانية اتغيّرت', 'Budget changed'],
                  ['اشترى من مكان تاني', 'Bought elsewhere'],
                  ['أجّل الشرا', 'Postponed purchase'],
                  ['ملقيناش حاجة مناسبة', "Couldn't find suitable property"],
                  ['مبقاش بيرد', 'Stopped responding'],
                  ['عنده مشكلة في التمويل', 'Financing issue'],
                ] as const).map(([ar, en]) => {
                  const label = lang === 'ar' ? ar : en;
                  return <Button key={en} size="sm" variant="secondary" label={label} onPress={() => setLostReason(label)} />;
                })}
              </View>
              {visibleStages.includes('future_opportunity') ? (
                <Text variant="caption" style={{ color: colors.muted }}>{lang === 'ar' ? 'لو هيأجّل الشرا بس لسه مهتم، اختار «قدام شوية» بدل «ما تمّتش».' : "If they're just postponing, use 'Future opportunity' instead of 'Lost'."}</Text>
              ) : null}
              <Field label={t(lang, 'lostReason')} value={lostReason} onChangeText={setLostReason} />
              <Button label={t(lang, 'confirmLost')} onPress={markLost} />
            </View>
          ) : null}
        </Section>
        ) : <View style={[styles.stageLine]}><Text weight="bold" style={[styles.flex, { color: colors.text }]}>{t(lang, 'stage')}</Text>{stagePill}</View>}
      </SectionGroup>
      {q.data.nextAction ? (
        <View testID="lead-next-action" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.primaryText }]}>
          <View style={styles.chips}>
            <Pill
              tone={q.data.nextAction.tone === 'muted' ? 'neutral' : q.data.nextAction.tone}
              label={q.data.nextAction.code === 'closed' ? (lang === 'ar' ? 'ملخص الإغلاق' : 'Closure') : (lang === 'ar' ? 'الخطوة الجاية' : 'Next action')}
            />
            {(q.data.nextAction.at ?? (next?.action === 'record_outcome' ? q.data.showingAt : null)) ? <Text variant="caption" style={{ color: colors.muted }}>{new Date((q.data.nextAction.at ?? q.data.showingAt)!).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</Text> : null}
          </View>
          <Text weight="bold" style={{ color: colors.text }}>{q.data.nextAction.title}</Text>
          {q.data.nextAction.reason ? <Text variant="bodySm" style={{ color: colors.muted }}>{q.data.nextAction.reason}</Text> : null}
          {canCollaborate && next?.action === 'record_outcome' ? showingButtons('lead-next-showing')
            : canCollaborate && next?.action === 'call' && lead.phones[0] ? (
              <Button size="sm" variant="secondary" testID="lead-next-call" label={lang === 'ar' ? 'اتصل بالعميل' : 'Call client'} onPress={() => dial(lead.phones[0])} />
            ) : canCollaborate && next?.action ? (
              <Button size="sm" variant="secondary" testID="lead-next-schedule"
                label={next.action === 'schedule_viewing' ? (lang === 'ar' ? 'حجز معاينة' : 'Schedule viewing') : (lang === 'ar' ? 'تحديد متابعة' : 'Schedule follow-up')}
                onPress={() => openSchedule(next.action === 'schedule_viewing' ? 'viewing' : 'call')} />
            ) : null}
          {canWork && !isClosed && next?.action === 'record_outcome' && q.data.showingAt ? (
            <Button size="sm" variant="quiet" testID="lead-showing-cancel" label={t(lang, 'cancelShowing')} disabled={act.isPending} onPress={cancelShowing} />
          ) : null}
          {addRequestButton}
        </View>
      ) : addRequestButton}
      {handoverNote ? (
        <View testID="lead-handover-note" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{lang === 'ar' ? 'ملاحظة التسليم' : 'Handover note'}</Text>
          <Text variant="bodySm" style={{ color: colors.muted }}>{handoverNote}</Text>
        </View>
      ) : null}
      {q.data.showingAt && next?.action !== 'record_outcome' ? <View testID="lead-showing-time" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'shShowingTime')}</Text>
        <Text style={{ color: colors.primaryInk }}>{new Date(q.data.showingAt).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</Text>
        {canCollaborate && !isClosed && Date.parse(q.data.showingAt) <= Date.now() ? showingButtons('lead-showing') : null}
        {canWork && !isClosed ? <Button size="sm" variant="quiet" testID="lead-showing-cancel" label={t(lang, 'cancelShowing')} disabled={act.isPending} onPress={cancelShowing} /> : null}
      </View> : null}

      <ShowingReason leadRef={lead.ref} />

      {q.data.canClaim ? <Button testID="lead-claim" label={lang === 'ar' ? 'استلم الليد' : 'Take lead'} loading={busyAction === 'claim'} disabled={act.isPending} onPress={() => run((l) => api.claimLead(l.ref, l.version), 'claim')} /> : null}
      {canCollaborate ? (isClosed ? (
          <View testID="lead-closed-note" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text variant="bodySm" style={{ color: colors.muted }}>{lang === 'ar' ? 'الليد مقفول — غيّر المرحلة فوق لو عايز تفتحه وتجدول متابعة.' : 'This lead is closed — change the stage above to reopen and schedule a follow-up.'}</Text>
          </View>
      ) : <>
        {scheduling ? (
          <View testID="fu-picker" style={styles.box} onLayout={(e) => {
            if (jumped.current) return;
            jumped.current = true;
            scroll.current?.scrollTo({ y: panesY.current + e.nativeEvent.layout.y, animated: true });
          }}>
            {lead.nextFollowUpAt ? <Text style={[{ color: colors.accentInk }, sx.fontWeight600]}>{lead.followUpKind === 'viewing' ? t(lang, 'fuViewing') : t(lang, 'fuCall')} · {new Date(lead.nextFollowUpAt).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' })}</Text> : null}
            {lead.followUpKind ? (
              <View style={styles.pair}>
                <Button fill variant="secondary" testID="lead-follow-up-done" label={lang === 'ar' ? 'خلّصت المتابعة' : 'Complete follow-up'} loading={busyAction === 'fuDone'} disabled={act.isPending} onPress={() => run((l) => api.completeLeadFollowUp(l.ref, l.version), 'fuDone')} />
                <Button fill variant="secondary" testID="lead-follow-up-postpone" label={t(lang, 'fuPostpone')} loading={busyAction === 'fuPostpone'} disabled={act.isPending} onPress={postpone} />
              </View>
            ) : null}
            {cancelCallButton}
            {sendMoved}
            <ViewingForm key={scheduleKind} lead={lead} initialAt={viewingAt} initialKind={scheduleKind} canShow={canWork} onCall={followUp} onClose={() => setScheduling(false)} />
          </View>
        ) : hasOpenFollowUp ? (
          <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[{ color: colors.accentInk }, sx.fontWeight600]}>{lead.followUpKind === 'viewing' ? t(lang, 'fuViewing') : t(lang, 'fuCall')} · {new Date(lead.nextFollowUpAt!).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'medium', timeStyle: 'short' })}</Text>
            <View style={styles.pair}>
              <Button fill variant="secondary" testID="lead-follow-up-done" label={lang === 'ar' ? 'خلّصت المتابعة' : 'Complete follow-up'} loading={busyAction === 'fuDone'} disabled={act.isPending} onPress={() => run((l) => api.completeLeadFollowUp(l.ref, l.version), 'fuDone')} />
              <Button fill variant="secondary" testID="lead-follow-up-postpone" label={t(lang, 'fuPostpone')} loading={busyAction === 'fuPostpone'} disabled={act.isPending} onPress={postpone} />
            </View>
            {cancelCallButton}
            {sendMoved}
            <Button testID="fu-pick" variant="secondary" label={lang === 'ar' ? 'إدارة المتابعة' : 'Manage follow-up'} disabled={act.isPending} onPress={() => openSchedule('call')} />
          </View>
        ) : <Button testID="fu-pick" variant="secondary" label={t(lang, 'addFollowUp')} disabled={act.isPending} onPress={() => openSchedule('call')} />}
      {Boolean(q.data.showingAt) ? <Button testID="lead-calendar" variant="secondary" label={t(lang, 'addToCalendar')} onPress={() => shareFile(() => api.leadCalendar(lead.ref), 'noOpenViewing')} /> : null}
      </>) : null}
      {rights.leads ? <SentLinkHistory key={lead.ref} leadRef={lead.ref} leadLabel={lead.name ?? undefined} onNavigate={onHistoryNavigate} /> : null}
      {(canCollaborate && !isClosed) || canAssign || rights.agencyOwner || canManage ? <SectionGroup testID="lead-rows">
        {!isSolo && canWork && !isClosed ? <LeadHelpAskRow lead={lead} lang={lang} onUpdated={() => { void qc.invalidateQueries({ queryKey: ['lead', lead.ref] }); }} /> : null}
        {canCollaborate && !isClosed ? <Section testID="sec-note" title={t(lang, 'addNote')}>
          <Field label={t(lang, 'addNote')} value={note} onChangeText={setNote} multiline />
          <Button testID="lead-note" size="sm" variant="secondary" label={t(lang, 'save')} loading={busyAction === 'note'} disabled={act.isPending} onPress={async () => { if (await run((l) => api.leadNote(l.ref, l.version, note), 'note')) setNote(''); }} />
        </Section> : null}
        {canAssign ? (
        <Section testID="sec-assign" title={t(lang, 'reassign')}>
          <Field testID="lead-assign-note" label={lang === 'ar' ? 'ملاحظة التحويل (اختياري)' : 'Assignment note (optional)'} value={assignNote} onChangeText={setAssignNote} multiline />
          <Chips<string>
            options={[...(team.data?.items ?? []).map((m) => ({ value: m.id, label: m.name })), { value: '', label: rights.teamLead ? t(lang, 'sendToManager') : t(lang, 'noOne') }]}
            value={lead.assigneeId ?? ''}
            onChange={async (id) => {
              const handover = assignNote.trim();
              if (await run((l) => (handover ? api.assignLead(l.ref, l.version, id || null, handover) : api.assignLead(l.ref, l.version, id || null)))) setAssignNote('');
            }}
          />
        </Section>
        ) : null}
        {rights.agencyOwner ? <Section testID="sec-export" title={t(lang, 'exportData')}><Button testID="lead-export" variant="secondary" label={t(lang, 'exportData')} onPress={() => shareFile(() => api.leadExport(lead.ref), 'exportFail')} /></Section> : null}
        {canManage ? <LeadActions lead={lead} /> : null}
      </SectionGroup> : null}
      </>)}
      {pane('requests', () => <>
        {hasRequests ? (
          <Section key={String(openRequests)} testID="sec-client-requests" title={t(lang, 'clientRequests')} startOpen>
            <LeadRequests lead={lead} canWork={canWork} initialAdding={openRequests} />
          </Section>
        ) : null}
        <Section testID="sec-offers" title={t(lang, 'leadOffers')} startOpen>
          <LeadOffers leadRef={lead.ref} canWork={canWork} lang={lang} onStage={(stage) => { void run((x) => api.leadStage(x.ref, x.version, stage), `stage-${stage}`); }} />
        </Section>
        {hasRequests ? <LeadPaymentCard leadRef={lead.ref} canWork={canWork && !isClosed} lang={lang} /> : null}
      </>)}
      {pane('history', () => <View testID="lead-history" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {timeline.length ? timeline.map((event, index) => (
          <TimelineEntry key={event.id} at={event.at} title={eventText(event, lang)} actor={event.by}
            lang={lang} first={index === 0} last={index === timeline.length - 1} />
        )) : <Text style={{ color: colors.muted }}>{lang === 'ar' ? 'مفيش نشاط لسه.' : 'No activity yet.'}</Text>}
      </View>)}
      </View>
      {warningSheet}
      {confirmSheet}
    </ScrollView>
    <ActionDock testID="lead-dock">
      {phone ? <Button testID="lead-dock-call" stacked icon="phone" label={t(lang, 'call')} onPress={() => { usage('call_tap', true, undefined, { kind: 'lead' }); dial(phone); }} /> : null}
      {phone ? <Button testID="lead-dock-whatsapp" stacked icon="chat" variant="secondary" label={t(lang, 'leadWhatsapp')} onPress={() => openChat(phone)} /> : null}
      {canCollaborate && !isClosed ? <Button testID="lead-log-call" stacked icon="check" variant="secondary" label={t(lang, 'leadLogCall')} onPress={() => { setOutcomePrompt(null); setLogging(true); }} /> : null}
    </ActionDock>
    <Sheet visible={logging} onClose={() => setLogging(false)} locked={act.isPending} testID="lead-log-sheet" title={t(lang, 'leadHowCall')}>
      {outcomePrompt ? null : <View style={styles.outcomes}>
        <View style={styles.outcome}><Button testID="lead-called" label={t(lang, 'iCalled')} loading={busyAction === 'called'} disabled={act.isPending} onPress={async () => { await run((l) => api.leadCalled(l.ref, l.version), 'called'); setLogging(false); }} /></View>
        {([
          ['no_answer', 'ما ردش', 'No answer'],
          ['busy', 'مشغول', 'Busy'],
          ['call_later', 'كلّمني بعدين', 'Call later'],
          ['interested', 'مهتم', 'Interested'],
          ['not_interested', 'مش مهتم', 'Not interested'],
          ['wrong_number', 'رقم غلط', 'Wrong number'],
        ] as const).map(([outcome, ar, en]) => (
          <View key={outcome} style={styles.outcome}><Button testID={`lead-outcome-${outcome}`} variant="secondary" label={lang === 'ar' ? ar : en} loading={busyAction === outcome} disabled={act.isPending} onPress={() => recordOutcome(outcome)} /></View>
        ))}
      </View>}
        {outcomePrompt ? (
          <View testID="lead-outcome-next" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>
              {outcomePrompt === 'retry' ? (lang === 'ar' ? 'حدّد ميعاد للمحاولة التانية' : 'Schedule another try')
                : outcomePrompt === 'interested' ? (lang === 'ar' ? 'العميل مهتم، حدّد الخطوة الجاية' : 'Client is interested: plan the next step')
                  : outcomePrompt === 'wrong_number' ? (lang === 'ar' ? 'تحب تنقل الليد لـ «غير صالح»؟' : 'Move this lead to Junk?')
                    : (lang === 'ar' ? 'تحب تسجّل سبب إن العميل مش مهتم؟' : 'Record why the client is not interested?')}
            </Text>
            <View style={styles.chips}>
              {outcomePrompt === 'interested' ? (
                <Button size="sm" testID="lead-outcome-next-viewing" label={lang === 'ar' ? 'حجز معاينة' : 'Schedule viewing'} onPress={() => openSchedule('viewing')} />
              ) : null}
              {outcomePrompt === 'retry' || outcomePrompt === 'interested' ? (
                <Button size="sm" testID="lead-outcome-next-call" label={lang === 'ar' ? 'تحديد ميعاد مكالمة' : 'Schedule call'} onPress={() => openSchedule('call')} />
              ) : outcomePrompt === 'wrong_number' ? (
                <Button size="sm" testID="lead-outcome-mark-junk" label={stageLabel(lang, 'junk')} loading={busyAction === 'junk'} disabled={act.isPending}
                  onPress={async () => { if (await run((l) => api.leadStage(l.ref, l.version, 'junk'), 'junk')) setLogging(false); }} />
              ) : (
                <Button size="sm" testID="lead-outcome-mark-lost" label={lang === 'ar' ? 'اختار سبب الإغلاق' : 'Set lost reason'} onPress={() => { setAskLost(true); setStageOpen(true); showTab('summary'); setLogging(false); scroll.current?.scrollTo({ y: 0, animated: true }); }} />
              )}
              <Button size="sm" variant="secondary" testID="lead-outcome-later" label={lang === 'ar' ? 'بعدين' : 'Later'} onPress={() => setLogging(false)} />
            </View>
          </View>
        ) : null}

    </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: spacing.sm },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs, gap: spacing.xs },
  assignee: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  content: { flexGrow: 1 },
  profile: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.sm },
  panes: { padding: spacing.lg, gap: spacing.md },
  pane: { gap: spacing.md },
  hidden: { display: 'none' },
  stageLine: { flexDirection: 'row', alignItems: 'center', padding: spacing.md },
  outcomes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  outcome: { flexGrow: 1, flexBasis: '45%' },
  panel: { padding: spacing.md, gap: spacing.sm, borderWidth: 1, borderRadius: radius.card },
  flex: { flex: 1 },
  box: { gap: spacing.sm },
});

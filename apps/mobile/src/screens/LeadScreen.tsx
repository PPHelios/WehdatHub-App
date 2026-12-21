import React, { useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { tick } from '../haptics';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE, ApiClientError, LEAD_STAGES } from '@wehdathub/shared';
import type { ApiLead, LeadDetail, LeadRequestCriteria, LeadStage } from '@wehdathub/shared';
import { api } from '../api';
import { teamOptions } from '../queries';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { ContactRow } from '../components/ContactRow';
import { looksLikePhone, PhoneText } from '../components/PhoneText';
import { TimelineEntry } from '../components/TimelineEntry';
import { Pill } from '../components/Pill';
import { stageTone } from '../components/LeadCard';
import { Field } from '../components/Field';
import { Section } from '../components/Section';
import { LeadActions } from '../components/LeadActions';
import { LeadRequestFields } from '../components/LeadRequestFields';
import { ViewingForm } from '../components/ViewingForm';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { sourceLabel } from '../sourceLabel';
import { useAuth } from '../auth';
import { Avatar, hidesAvatar } from '../components/Avatar';
import { stageLabel, t } from '../i18n';
import { lastCallLine } from '../lastCall';
import { shareServerFile } from '../shareFile';
import { toast } from '../components/Toast';
import { eventText } from '../leadEvents';
import type { RootStackParams } from '../navigation';
import { useRights } from '../rights';
import { radius, spacing, useTheme } from '../theme';
import { sx } from '../sharedStyles';

function missingAlertText(missing: string[], lang: 'ar' | 'en') {
  if (missing.includes('location')) return lang === 'ar' ? '🔕 اختار الكمبوند أو المنطقة الفرعية عشان نفعّل التنبيهات.' : '🔕 Choose a compound or subarea to turn on alerts.';
  if (missing.includes('budget')) return lang === 'ar' ? '🔕 حدّد أقصى ميزانية عشان نبلغك بالوحدات المناسبة.' : '🔕 Set a maximum budget to get notified of matching units.';
  if (missing.includes('property_type')) return lang === 'ar' ? '🔕 اختار نوع الوحدة عشان نفعّل التنبيهات.' : '🔕 Pick at least one unit type to turn on alerts.';
  if (missing.includes('listing_type')) return lang === 'ar' ? '🔕 حدّد بيع أو إيجار عشان نفعّل التنبيهات.' : '🔕 Choose buy or rent to turn on alerts.';
  return lang === 'ar' ? '🔕 التنبيهات واقفة لحد ما تكمل المطلوب.' : '🔕 Alerts off until required details are set.';
}

function LeadRequests({ lead, canWork, initialAdding = false }: { lead: ApiLead; canWork: boolean; initialAdding?: boolean }) {
  const lang = currentLang();
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const key = ['lead', lead.ref, 'matches'];
  const q = useQuery({ queryKey: key, queryFn: () => api.leadMatches(lead.ref) });
  const [criteria, setCriteria] = useState<LeadRequestCriteria>({});
  const [adding, setAdding] = useState(initialAdding);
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
    {q.isPending ? <Loading label={t(lang, 'loading')} /> : null}
    {q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} /> : null}
    {q.data?.requests.length === 0 ? <Text style={{ color: colors.muted }}>{t(lang, 'noRequests')}</Text> : null}
    {q.data?.requests.map((request) => {
      const blocked = request.alertsBlocked ?? [];
      const alertsOn = request.alertsEnabled !== false && blocked.length === 0;
      const busy = Boolean(busyKey);
      return (
        <View key={request.id} style={styles.box}>
          <Text weight="bold" style={{ color: colors.text }}>{request.summary}</Text>
          <Text style={{ color: colors.muted }}>{request.total} · {t(lang, 'matchesN')}</Text>
          <Text style={{ color: alertsOn ? colors.primaryInk : colors.muted, fontSize: 12 }}>
            {alertsOn
              ? (lang === 'ar' ? '🔔 التنبيهات شغالة' : '🔔 Alerts on')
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
            </View>
          ) : null}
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
                {meta ? <Text style={{ color: colors.muted, fontSize: 12 }}>{meta}</Text> : null}
                {(unit.pendingReports ?? 0) > 0 ? (
                  <Text style={{ color: colors.danger, fontSize: 12 }}>{lang === 'ar' ? '⏳ في تحديث قيد المراجعة' : '⏳ Update pending review'}</Text>
                ) : null}
                {unit.matchStatus === 'shortlisted' ? (
                  <Text style={{ color: colors.primaryInk, fontSize: 12 }}>{lang === 'ar' ? 'في المفضلة ✓' : 'Shortlisted ✓'}</Text>
                ) : unit.matchStatus === 'sent_to_client' ? (
                  <Text style={{ color: colors.muted, fontSize: 12 }}>{lang === 'ar' ? 'اتبعتت للعميل ✓' : 'Sent to client ✓'}</Text>
                ) : null}
                {canWork ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                    <Button size="sm" variant="secondary" label={lang === 'ar' ? 'اتأكدت إنها اتبعتت' : 'Confirm sent'}
                      loading={busyKey === `sent:${unit.code}`} disabled={busy}
                      onPress={() => runAction(`sent:${unit.code}`, () => api.confirmUnitShare(lead.ref, unit.code))} />
                    {unit.matchStatus === 'shortlisted' ? (
                      <Button size="sm" variant="secondary" label={lang === 'ar' ? 'إزالة من المفضلة' : 'Remove shortlist'}
                        loading={busyKey === `unshort:${unit.code}`} disabled={busy}
                        onPress={() => runAction(`unshort:${unit.code}`, () => api.setLeadMatchStatus(lead.ref, { code: unit.code, status: 'new', searchId: request.id }))} />
                    ) : (
                      <Button size="sm" variant="secondary" label={lang === 'ar' ? 'تفضيل' : 'Shortlist'}
                        loading={busyKey === `short:${unit.code}`} disabled={busy}
                        onPress={() => runAction(`short:${unit.code}`, () => api.setLeadMatchStatus(lead.ref, { code: unit.code, status: 'shortlisted', searchId: request.id }))} />
                    )}
                    <Button size="sm" variant="secondary" label={lang === 'ar' ? 'استبعاد' : 'Dismiss'}
                      loading={busyKey === `dis:${unit.code}`} disabled={busy}
                      onPress={() => runAction(`dis:${unit.code}`, () => api.setLeadMatchStatus(lead.ref, { code: unit.code, status: 'dismissed', searchId: request.id }))} />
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
      <Button label={t(lang, 'save')} loading={save.isPending} disabled={!criteria.place?.trim() && !criteria.type && !criteria.types?.length && !criteria.budget?.trim()} onPress={() => save.mutate()} />
      <Button label={t(lang, 'cancel')} variant="secondary" disabled={save.isPending} onPress={() => { setAdding(false); setCriteria({}); save.reset(); }} />
    </> : <Button label={t(lang, 'addRequest')} variant="secondary" onPress={() => setAdding(true)} />)}
  </>;
}

export function LeadScreen({ leadRef }: { leadRef?: string } = {}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const routeParams = useRoute<RouteProp<RootStackParams, 'Lead'>>().params;
  const routeRef = routeParams?.ref;
  const viewingAt = routeParams?.viewingAt;
  const asked = routeParams?.schedule ?? (viewingAt ? 'viewing' : undefined);
  const autoAddRequest = Boolean(routeParams?.addRequest);
  const [scheduling, setScheduling] = useState(Boolean(asked));
  const scroll = useRef<ScrollViewInstance>(null);
  const jumped = useRef(!asked);
  const ref = leadRef ?? routeRef ?? '';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lead', ref], queryFn: () => api.lead(ref) });
  const [note, setNote] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [askLost, setAskLost] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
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
  const team = useQuery(teamOptions(rights.team));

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
      setMessage(e instanceof ApiClientError && e.status === 409 ? t(lang, 'leadChanged') : e instanceof ApiClientError && e.code === 'past' ? t(lang, 'pastTime') : e instanceof ApiClientError && e.code === 'note_empty' ? t(lang, 'noteEmpty') : errorText(e, lang));
      await qc.invalidateQueries({ queryKey: ['lead', ref] });
    },
    onSettled: () => setBusyAction(null),
  });
  const run = (fn: (l: ApiLead) => Promise<{ lead: ApiLead }>, action?: string) => {
    if (action) setBusyAction(action);
    return act.mutateAsync(fn).then(() => true, () => false);
  };

  if (q.isPending) return <Loading label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const { lead, timeline } = q.data;
  const isClosed = lead.stage === 'won' || lead.stage === 'lost' || lead.stage === 'junk';
  const handoverNote = timeline.find((e) => e.kind === 'assigned' && e.text)?.text ?? null;
  const hasOpenFollowUp = Boolean(lead.nextFollowUpAt);
  const canWork = q.data.canWork ?? true;
  const canCollaborate = canWork || q.data.canCollaborate;
  const followUp = (at: Date) => act.mutateAsync((l) => api.leadFollowUp(l.ref, l.version, at.toISOString(), 'call')).then(() => true, () => false);
  const stageOptions = LEAD_STAGES.map((s) => ({ value: s, label: stageLabel(lang, s) }));

  return (
    <ScrollView ref={scroll} style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={async () => { await q.refetch(); }} />}>
      {canCollaborate ? (
        <View testID="lead-stage-panel" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text accessibilityRole="header" variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'stage')}</Text>
          <Chips<LeadStage> options={stageOptions} value={lead.stage} onChange={(s) => (s === 'lost' ? setAskLost(true) : run((l) => api.leadStage(l.ref, l.version, s)))} />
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
              <Text variant="caption" style={{ color: colors.muted }}>{lang === 'ar' ? 'لو هيأجّل الشرا بس لسه مهتم، اختار «قدام شوية» بدل «ما تمّتش».' : "If they're just postponing, use 'Future opportunity' instead of 'Lost'."}</Text>
              <Field label={t(lang, 'lostReason')} value={lostReason} onChangeText={setLostReason} />
              <Button label={t(lang, 'confirmLost')} onPress={async () => { if (await run((l) => api.leadStage(l.ref, l.version, 'lost', lostReason.trim()))) { setAskLost(false); setLostReason(''); } }} />
            </View>
          ) : null}
        </View>
      ) : null}
      <View testID="lead-profile" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.identity}>
          <View style={styles.flex}>
            {looksLikePhone(lead.name)
              ? <PhoneText accessibilityRole="header" value={lead.name!} variant="title" style={{ color: colors.text }} />
              : <Text accessibilityRole="header" variant="title" style={{ color: colors.text }}>{lead.name || lead.ref}</Text>}
            <View style={styles.chips}>
              <Pill tone={stageTone(lead.stage)} label={stageLabel(lang, lead.stage)} testID="lead-profile-stage" />
              {lead.name && lead.name !== lead.ref ? <Pill testID="lead-ref" label={lead.ref} copy="lead_ref" /> : null}
            </View>
            {lead.createdByName || lead.source ? (
              <Text testID="lead-added-by" variant="caption" style={[styles.caption, { color: colors.muted }]}>
                {[lead.createdByName ? `${t(lang, 'addedBy')} ${lead.createdByName}` : null, lead.source ? sourceLabel(lead.source, lang) : null].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
            <View style={styles.assignee}>
              {lead.assignee ? <Avatar name={lead.assignee} uri={lead.assigneeAvatarUrl} size={28} hidden={hidesAvatar(lead.assigneeRole)} /> : null}
              <Text testID="lead-assignee" variant="caption" style={[styles.caption, { color: colors.muted }]}>{t(lang, 'assignedTo')}: {lead.assigneeId && lead.assigneeId === meId ? t(lang, 'you') : lead.assignee ?? t(lang, 'unassigned')}</Text>
            </View>
            {lastCallLine(lead, lang) ? <Text testID="lead-last-call" variant="caption" style={[styles.caption, { color: lead.lastCallOutcome === 'no_answer' ? colors.danger : colors.muted }]}>{lastCallLine(lead, lang)}</Text> : null}
          </View>
        </View>
        {lead.phones.map((phone) => <ContactRow key={phone} phone={phone} kind="lead" lang={lang} />)}
      </View>
      {q.data.nextAction ? (
        <View testID="lead-next-action" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.chips}>
            <Pill
              tone={q.data.nextAction.tone === 'muted' ? 'neutral' : q.data.nextAction.tone}
              label={q.data.nextAction.code === 'closed' ? (lang === 'ar' ? 'ملخص الإغلاق' : 'Closure') : (lang === 'ar' ? 'الخطوة الجاية' : 'Next action')}
            />
            {q.data.nextAction.at ? <Text variant="caption" style={{ color: colors.muted }}>{new Date(q.data.nextAction.at).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</Text> : null}
          </View>
          <Text weight="bold" style={{ color: colors.text }}>{q.data.nextAction.title}</Text>
          {q.data.nextAction.reason ? <Text variant="bodySm" style={{ color: colors.muted }}>{q.data.nextAction.reason}</Text> : null}
          {canCollaborate && q.data.nextAction.action ? (
            <Button
              size="sm"
              variant="secondary"
              label={q.data.nextAction.action === 'schedule_viewing' || q.data.nextAction.action === 'record_outcome' ? (lang === 'ar' ? 'فتح المواعيد' : 'Open schedule') : (lang === 'ar' ? 'تحديد متابعة' : 'Schedule follow-up')}
              onPress={() => setScheduling(true)}
            />
          ) : null}
        </View>
      ) : null}
      {handoverNote ? (
        <View testID="lead-handover-note" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{lang === 'ar' ? 'ملاحظة التسليم' : 'Handover note'}</Text>
          <Text variant="bodySm" style={{ color: colors.muted }}>{handoverNote}</Text>
        </View>
      ) : null}
      {q.data.showingAt ? <View testID="lead-showing-time" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'shShowingTime')}</Text>
        <Text style={{ color: colors.primaryInk }}>{new Date(q.data.showingAt).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</Text>
        {canCollaborate && !isClosed && Date.parse(q.data.showingAt) <= Date.now() ? (
          <Button variant="secondary" label={t(lang, 'shCompleteShowing')} loading={busyAction === 'completeShowing'} disabled={act.isPending}
            onPress={() => run((l) => api.completeLeadFollowUp(l.ref, l.version), 'completeShowing')} />
        ) : null}
      </View> : null}
      {message ? <Text testID="lead-message" style={{ color: colors.danger }}>{message}</Text> : null}

      {q.data.canClaim ? <Button testID="lead-claim" label={lang === 'ar' ? 'استلم الليد' : 'Take lead'} loading={busyAction === 'claim'} disabled={act.isPending} onPress={() => run((l) => api.claimLead(l.ref, l.version), 'claim')} /> : null}
      {canCollaborate ? <>
        {!isClosed ? <>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={sx.flex1}><Button testID="lead-called" label={t(lang, 'iCalled')} loading={busyAction === 'called'} disabled={act.isPending} onPress={() => run((l) => api.leadCalled(l.ref, l.version), 'called')} /></View>
          <View style={sx.flex1}><Button testID="lead-no-answer" variant="secondary" label={t(lang, 'noAnswerMark')} loading={busyAction === 'no_answer'} disabled={act.isPending} onPress={() => run((l) => api.leadCalled(l.ref, l.version, 'no_answer'), 'no_answer')} /></View>
        </View>
        <View style={styles.chips}>
          {([
            ['busy', 'مشغول', 'Busy'],
            ['call_later', 'كلّمني بعدين', 'Call later'],
            ['interested', 'مهتم', 'Interested'],
            ['not_interested', 'مش مهتم', 'Not interested'],
            ['wrong_number', 'رقم غلط', 'Wrong number'],
          ] as const).map(([outcome, ar, en]) => (
            <Button key={outcome} testID={`lead-outcome-${outcome}`} size="sm" variant="secondary" label={lang === 'ar' ? ar : en} loading={busyAction === outcome} disabled={act.isPending} onPress={() => run((l) => api.leadCalled(l.ref, l.version, outcome), outcome)} />
          ))}
        </View>

        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Field label={t(lang, 'addNote')} value={note} onChangeText={setNote} multiline />
          <Button testID="lead-note" size="sm" variant="secondary" label={t(lang, 'save')} loading={busyAction === 'note'} disabled={act.isPending} onPress={async () => { if (await run((l) => api.leadNote(l.ref, l.version, note), 'note')) setNote(''); }} />
        </View>

        {scheduling ? (
          <View testID="fu-picker" style={styles.box} onLayout={(e) => {
            if (jumped.current) return;
            jumped.current = true;
            scroll.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: true });
          }}>
            {lead.nextFollowUpAt ? <Text style={[{ color: colors.accentInk }, sx.fontWeight600]}>{lead.followUpKind === 'viewing' ? t(lang, 'fuViewing') : t(lang, 'fuCall')} · {new Date(lead.nextFollowUpAt).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</Text> : null}
            {lead.followUpKind ? (
              <View style={styles.pair}>
                <View style={sx.flex1}><Button variant="secondary" testID="lead-follow-up-done" label={lang === 'ar' ? 'خلّصت المتابعة' : 'Complete follow-up'} loading={busyAction === 'fuDone'} disabled={act.isPending} onPress={() => run((l) => api.completeLeadFollowUp(l.ref, l.version), 'fuDone')} /></View>
                <View style={sx.flex1}><Button variant="secondary" testID="lead-follow-up-postpone" label={t(lang, 'fuPostpone')} loading={busyAction === 'fuPostpone'} disabled={act.isPending} onPress={() => run((l) => api.postponeLeadFollowUp(l.ref, l.version), 'fuPostpone')} /></View>
              </View>
            ) : null}
            <ViewingForm lead={lead} initialAt={viewingAt} initialKind={asked ?? 'call'} canShow={canWork} onCall={followUp} onClose={() => setScheduling(false)} />
          </View>
        ) : hasOpenFollowUp ? (
          <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[{ color: colors.accentInk }, sx.fontWeight600]}>{lead.followUpKind === 'viewing' ? t(lang, 'fuViewing') : t(lang, 'fuCall')} · {new Date(lead.nextFollowUpAt!).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
            <View style={styles.pair}>
              <View style={sx.flex1}><Button variant="secondary" testID="lead-follow-up-done" label={lang === 'ar' ? 'خلّصت المتابعة' : 'Complete follow-up'} loading={busyAction === 'fuDone'} disabled={act.isPending} onPress={() => run((l) => api.completeLeadFollowUp(l.ref, l.version), 'fuDone')} /></View>
              <View style={sx.flex1}><Button variant="secondary" testID="lead-follow-up-postpone" label={t(lang, 'fuPostpone')} loading={busyAction === 'fuPostpone'} disabled={act.isPending} onPress={() => run((l) => api.postponeLeadFollowUp(l.ref, l.version), 'fuPostpone')} /></View>
            </View>
            <Button testID="fu-pick" variant="secondary" label={lang === 'ar' ? 'إدارة المتابعة' : 'Manage follow-up'} disabled={act.isPending} onPress={() => setScheduling(true)} />
          </View>
        ) : <Button testID="fu-pick" variant="secondary" label={t(lang, 'addFollowUp')} disabled={act.isPending} onPress={() => setScheduling(true)} />}
        </> : (
          <View testID="lead-closed-note" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text variant="bodySm" style={{ color: colors.muted }}>{lang === 'ar' ? 'الليد مقفول — غيّر المرحلة فوق لو عايز تفتحه وتجدول متابعة.' : 'This lead is closed — change the stage above to reopen and schedule a follow-up.'}</Text>
          </View>
        )}

      </> : null}
      {(q.data.canAssign ?? rights.team) ? (
        <Section testID="sec-assign" title={t(lang, 'reassign')}>
          <Chips<string>
            options={[...(team.data?.items ?? []).map((m) => ({ value: m.id, label: m.name })), { value: '', label: rights.teamLead ? t(lang, 'sendToManager') : t(lang, 'noOne') }]}
            value={lead.assigneeId ?? ''}
            onChange={(id) => run((l) => api.assignLead(l.ref, l.version, id || null))}
          />
        </Section>
      ) : null}
      {canCollaborate && !isClosed && Boolean(q.data.showingAt) ? <Button testID="lead-calendar" variant="secondary" label={t(lang, 'addToCalendar')} onPress={() => shareFile(() => api.leadCalendar(lead.ref), 'noOpenViewing')} /> : null}
      {rights.agencyOwner ? <Button testID="lead-export" variant="secondary" label={t(lang, 'exportData')} onPress={() => shareFile(() => api.leadExport(lead.ref), 'exportFail')} /> : null}
      {canWork && (rights.manager || rights.agencyOwner) ? <LeadActions lead={lead} /> : null}

      {lead.kind === 'buyer' || lead.kind === 'tenant' ? (
        <Section testID="sec-client-requests" title={t(lang, 'clientRequests')}>
          <LeadRequests lead={lead} canWork={canWork} initialAdding={autoAddRequest} />
        </Section>
      ) : null}
      <Section testID="sec-history" title={t(lang, 'history')}>
        {timeline.length ? timeline.map((event, index) => (
          <TimelineEntry key={event.id} at={event.at} title={eventText(event, lang)} actor={event.by}
            lang={lang} first={index === 0} last={index === timeline.length - 1} />
        )) : <Text style={{ color: colors.muted }}>{lang === 'ar' ? 'مفيش نشاط لسه.' : 'No activity yet.'}</Text>}
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', gap: spacing.sm },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs, gap: spacing.xs },
  caption: { marginTop: spacing.xs },
  assignee: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  content: { padding: spacing.lg, gap: spacing.md },
  panel: { padding: spacing.md, gap: spacing.sm, borderWidth: 1, borderRadius: radius.card },
  flex: { flex: 1 },
  box: { gap: spacing.sm },
});

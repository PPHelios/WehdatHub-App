import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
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
import { ViewingForm, viewingInstant } from '../components/ViewingForm';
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

type FollowUp = { at: Date; kind: 'call' | 'viewing' };
const FU_HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

/** Any day (the next two weeks) and hour for the follow-up, as a call or a viewing: the same day and hour chips as a viewing. */
export function FollowUpPicker({ onSave, children }: { onSave: (f: FollowUp) => Promise<boolean | void> | void; children?: React.ReactNode }) {
  const lang = currentLang();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FollowUp['kind']>('call');
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState(10);
  if (!open) return <Button testID="fu-pick" variant="secondary" label={t(lang, 'addFollowUp')} onPress={() => setOpen(true)} />;
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return { value: String(i), label: i === 0 ? t(lang, 'today') : d.toLocaleDateString(lang === 'ar' ? AR_LOCALE : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) };
  });
  const save = async () => {
    const saved = await onSave({ at: new Date(viewingInstant(day, hour)), kind });
    if (saved !== false) setOpen(false);
  };
  return (
    <View testID="fu-picker" style={styles.box}>
      {children}
      <Chips<FollowUp['kind']> testID="fu-kind" options={[{ value: 'call', label: t(lang, 'fuCall') }, { value: 'viewing', label: t(lang, 'fuViewing') }]} value={kind} onChange={setKind} />
      <Chips testID="fu-day" options={days} value={String(day)} onChange={(v) => setDay(Number(v))} />
      <Chips testID="fu-hour" options={FU_HOURS.map((h) => ({ value: String(h), label: `${h}:00` }))} value={String(hour)} onChange={(v) => setHour(Number(v))} />
      <Button testID="fu-save" label={t(lang, 'save')} onPress={save} />
      <Button variant="secondary" label={t(lang, 'cancel')} onPress={() => setOpen(false)} />
    </View>
  );
}

function LeadRequests({ lead, canWork }: { lead: ApiLead; canWork: boolean }) {
  const lang = currentLang();
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const key = ['lead', lead.ref, 'matches'];
  const q = useQuery({ queryKey: key, queryFn: () => api.leadMatches(lead.ref) });
  const [criteria, setCriteria] = useState<LeadRequestCriteria>({});
  const [adding, setAdding] = useState(false);
  const save = useMutation({
    mutationFn: () => api.addLeadRequest(lead.ref, criteria),
    onSuccess: async () => {
      setAdding(false);
      setCriteria({});
      await Promise.all([qc.invalidateQueries({ queryKey: ['lead', lead.ref] }), qc.invalidateQueries({ queryKey: ['clientRequests'] })]);
    },
  });

  return <>
    {q.isPending ? <Loading label={t(lang, 'loading')} /> : null}
    {q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} /> : null}
    {q.data?.requests.length === 0 ? <Text style={{ color: colors.muted }}>{t(lang, 'noRequests')}</Text> : null}
    {q.data?.requests.map((request) => (
      <View key={request.id} style={styles.box}>
        <Text weight="bold" style={{ color: colors.text }}>{request.summary}</Text>
        <Text style={{ color: colors.muted }}>{request.total} · {t(lang, 'matchesN')}</Text>
        {request.items.map((unit) => <Button key={unit.code} variant="secondary" size="sm"
          label={unit.title ? `${unit.code} · ${unit.title}` : unit.code} onPress={() => nav.navigate('Unit', { code: unit.code })} />)}
      </View>
    ))}
    {canWork && (adding ? <>
      <LeadRequestFields lang={lang} tenant={lead.kind === 'tenant'} value={criteria} onChange={setCriteria} expanded />
      {save.isError ? <Text style={{ color: colors.danger }}>{errorText(save.error, lang)}</Text> : null}
      <Button label={t(lang, 'save')} loading={save.isPending} disabled={!criteria.place?.trim() && !criteria.type && !criteria.budget?.trim()} onPress={() => save.mutate()} />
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
  const ref = leadRef ?? routeRef ?? '';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lead', ref], queryFn: () => api.lead(ref) });
  const [note, setNote] = useState('');
  const [lostReason, setLostReason] = useState('');
  const [askLost, setAskLost] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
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
  });
  const run = (fn: (l: ApiLead) => Promise<{ lead: ApiLead }>) => act.mutateAsync(fn).then(() => true, () => false);

  if (q.isPending) return <Loading label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const { lead, timeline } = q.data;
  const canWork = q.data.canWork ?? true;
  const canCollaborate = canWork || q.data.canCollaborate;
  const followUp = (f: FollowUp) => act.mutateAsync((l) => api.leadFollowUp(l.ref, l.version, f.at.toISOString(), f.kind)).then(() => true, () => false);
  const stageOptions = LEAD_STAGES.map((s) => ({ value: s, label: stageLabel(lang, s) }));

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={async () => { await q.refetch(); }} />}>
      {canCollaborate ? (
        <View testID="lead-stage-panel" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text accessibilityRole="header" variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'stage')}</Text>
          <Chips<LeadStage> options={stageOptions} value={lead.stage} onChange={(s) => (s === 'lost' ? setAskLost(true) : run((l) => api.leadStage(l.ref, l.version, s)))} />
          {askLost ? (
            <View style={styles.box}>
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
      {q.data.showingAt ? <View testID="lead-showing-time" style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'shShowingTime')}</Text>
        <Text style={{ color: colors.primaryInk }}>{new Date(q.data.showingAt).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</Text>
        {canCollaborate && lead.followUpKind === 'viewing' && Date.parse(q.data.showingAt) <= Date.now() ? (
          <Button variant="secondary" label={t(lang, 'shCompleteShowing')} loading={act.isPending}
            onPress={() => run((l) => api.completeLeadFollowUp(l.ref, l.version))} />
        ) : null}
      </View> : null}
      {message ? <Text testID="lead-message" style={{ color: colors.danger }}>{message}</Text> : null}

      {q.data.canClaim ? <Button testID="lead-claim" label={lang === 'ar' ? 'استلم الليد' : 'Take lead'} loading={act.isPending} onPress={() => run((l) => api.claimLead(l.ref, l.version))} /> : null}
      {canCollaborate ? <>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={sx.flex1}><Button testID="lead-called" label={t(lang, 'iCalled')} loading={act.isPending} onPress={() => run((l) => api.leadCalled(l.ref, l.version))} /></View>
          <View style={sx.flex1}><Button testID="lead-no-answer" variant="secondary" label={t(lang, 'noAnswerMark')} loading={act.isPending} onPress={() => run((l) => api.leadCalled(l.ref, l.version, 'no_answer'))} /></View>
        </View>

        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Field label={t(lang, 'addNote')} value={note} onChangeText={setNote} multiline />
          <Button testID="lead-note" size="sm" variant="secondary" label={t(lang, 'save')} onPress={async () => { if (await run((l) => api.leadNote(l.ref, l.version, note))) setNote(''); }} />
        </View>

        <FollowUpPicker onSave={followUp}>
          {lead.nextFollowUpAt ? <Text style={[{ color: colors.accentInk }, sx.fontWeight600]}>{lead.followUpKind === 'viewing' ? t(lang, 'fuViewing') : t(lang, 'fuCall')} · {new Date(lead.nextFollowUpAt).toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</Text> : null}
          {lead.followUpKind ? <Button variant="secondary" testID="lead-follow-up-done" label={lang === 'ar' ? 'تمت المتابعة' : 'Complete follow-up'} loading={act.isPending} onPress={() => run((l) => api.completeLeadFollowUp(l.ref, l.version))} /> : null}
        </FollowUpPicker>

        {canWork ? (
          <Section testID="sec-viewing" title={t(lang, 'addViewing')} startOpen={Boolean(viewingAt)}>
            <ViewingForm lead={lead} initialAt={viewingAt} />
          </Section>
        ) : null}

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
      {canCollaborate && lead.followUpKind === 'viewing' ? <Button testID="lead-calendar" variant="secondary" label={t(lang, 'addToCalendar')} onPress={() => shareFile(() => api.leadCalendar(lead.ref), 'noOpenViewing')} /> : null}
      {rights.agencyOwner ? <Button testID="lead-export" variant="secondary" label={t(lang, 'exportData')} onPress={() => shareFile(() => api.leadExport(lead.ref), 'exportFail')} /> : null}
      {canWork && (rights.manager || rights.agencyOwner) ? <LeadActions lead={lead} /> : null}

      {lead.kind === 'buyer' || lead.kind === 'tenant' ? (
        <Section testID="sec-client-requests" title={t(lang, 'clientRequests')}>
          <LeadRequests lead={lead} canWork={canWork} />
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
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.xs, gap: spacing.xs },
  caption: { marginTop: spacing.xs },
  assignee: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  content: { padding: spacing.lg, gap: spacing.md },
  panel: { padding: spacing.md, gap: spacing.sm, borderWidth: 1, borderRadius: radius.card },
  flex: { flex: 1 },
  box: { gap: spacing.sm },
});

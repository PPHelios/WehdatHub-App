import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, visibleLeadStages } from '@wehdathub/shared';
import type { LeadStage, LeadUpdateInput } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { stageLabel, t } from '../i18n';
import { useRightsState } from '../rights';
import { manyClients, newRequestId, type LeadCommand } from '../leadCommand';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { CommandExamples } from './CommandExamples';
import { Field } from './Field';
import { LeadPicker } from './LeadPicker';
import { ViewingForm } from './ViewingForm';
import { ErrorView, Loading } from './StateViews';

const STAGES: LeadStage[] = ['contacted', 'interested', 'viewing', 'negotiation', 'reservation', 'won', 'lost', 'future_opportunity', 'junk'];

/** One command being handled. A null `command` asks the server to read the words. `forced`: the broker said it is an update. */
export type LeadAction = { id: string; text: string; command: LeadCommand | null; forced?: boolean };

/** The confirm card: nothing is saved before the broker presses Confirm. Missing parts are picked by tapping. */
export function SearchLeadAction({ action, onClose, onSearch }: { action: LeadAction; onClose: () => void; onSearch: () => void }) {
  const lang = currentLang();
  const { workspace } = useRightsState();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const { text, command, forced } = action;
  const many = manyClients(text);

  const read = useQuery({
    queryKey: ['lead-command', action.id],
    queryFn: () => api.leadCommand({ text }),
    enabled: !command && !many,
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnReconnect: false, refetchOnWindowFocus: false,
  });
  const answer = read.data?.kind === 'command' ? read.data : null;
  const isSearch = read.data?.kind === 'search' && !forced;
  const searched = useRef(false);
  useEffect(() => {
    if (isSearch && !searched.current) { searched.current = true; onSearch(); }
  }, [isSearch, onSearch]);
  const readDone = Boolean(read.data || read.isError);
  useEffect(() => { if (readDone) qc.invalidateQueries({ queryKey: ['search-credits'] }); }, [qc, readDone]);

  const reading = !command && !many && (read.isPending || isSearch);
  const change = command ?? answer?.change ?? null;
  // Nothing usable was read (AI off, out of credits, or unclear): the same card, filled by taps.
  const byTaps = !(change?.stage || change?.note || answer?.change.followUp || answer?.change.contacted);
  const [stagePick, setStage] = useState<LeadStage>();
  const [noteText, setNote] = useState('');
  const [reasonText, setReason] = useState('');
  const [followPick, setFollow] = useState<LeadUpdateInput['followUp']>();
  const stage = stagePick ?? change?.stage;
  const note = (byTaps ? noteText.trim() : change?.note) || undefined;
  const lostReason = stage === 'lost' ? change?.lostReason || reasonText.trim() || undefined : undefined;
  // The save was refused for its follow-up: drop that one and let the broker pick again.
  const [refused, setRefused] = useState<'follow_up_past' | 'unit_not_found'>();
  const problem = many ? 'multiple_clients' as const : refused ?? answer?.problem;
  const followUp = followPick ?? (problem ? undefined : answer?.change.followUp);
  const contacted = answer?.change.contacted;

  const candidates = answer?.candidates ?? [];
  const [pickedRef, setPickedRef] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [rejected, setRejected] = useState(false);
  // A name is never guessed. A code in the words is used when the server could not read them.
  const codeInText = read.isError ? /\bL-\d{1,8}\b/i.exec(text)?.[0].toUpperCase() : undefined;
  const ref = pickedRef ?? (rejected ? undefined : command?.ref ?? (candidates.length === 1 ? candidates[0].ref : codeInText));

  const detail = useQuery({ queryKey: ['lead', ref], queryFn: () => api.lead(ref!), enabled: Boolean(ref) });
  // One id per distinct save: pressing Confirm again after a lost answer repeats it.
  const ids = useRef(new Map<string, string>());
  const submit = useMutation({
    mutationFn: () => {
      const body = {
        stage, note, lostReason,
        ...(contacted !== undefined ? { contacted } : {}),
        ...(followUp ? { followUp } : {}),
      };
      const key = JSON.stringify([ref, body]);
      const requestId = ids.current.get(key) ?? newRequestId();
      ids.current.set(key, requestId);
      return api.leadUpdate(ref!, {
        version: detail.data!.lead.version, ...body, requestId, text,
        ...(answer?.readToken ? { readToken: answer.readToken } : {}),
      });
    },
    onSuccess: async () => {
      await Promise.all(['leads', 'lead', 'dashboard', 'today', 'search-credits'].map((key) => qc.invalidateQueries({ queryKey: [key] })));
    },
    onError: async (e) => {
      if (e instanceof ApiClientError && (e.code === 'follow_up_past' || e.code === 'unit_not_found')) { setRefused(e.code); setFollow(undefined); }
      await detail.refetch();
    },
  });
  const lead = detail.data?.lead;
  const allowed = Boolean(detail.data?.canWork || detail.data?.canCollaborate);
  const ready = Boolean(stage || note || followUp || contacted) && !(stage === 'lost' && !lostReason);
  const row = (value: string) => <Text style={{ color: colors.text }}>{value}</Text>;

  // Saved: say so here, like the reminder and booking confirms; the broker leaves with Done, nothing navigates on its own.
  if (submit.isSuccess) return <View style={styles.content}>
    <Text testID="sla-saved" accessibilityRole="alert" style={{ color: colors.text }}>{t(lang, 'rulesSaved')}</Text>
    <Button testID="sla-done" label={t(lang, 'doneSelect')} onPress={onClose} />
  </View>;

  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{t(lang, 'slaTitle')}</Text>
    <Text testID="sla-heard" style={{ color: colors.muted }}>{t(lang, 'slaHeard')}: {text}</Text>
    {reading ? <Loading label={t(lang, 'loading')} /> : null}
    {read.isError ? <Text testID="sla-read-error" style={{ color: colors.danger }}>{errorText(read.error, lang)}</Text> : null}
    {problem ? <Text style={{ color: colors.danger }}>{t(lang, problem === 'multiple_clients' ? 'slaOne' : problem === 'follow_up_past' ? 'slaPast' : problem === 'time_missing' ? 'slaTime' : 'slaNoUnit')}</Text> : null}
    {!reading && problem !== 'multiple_clients' ? <>
      {byTaps ? <><Text style={{ color: colors.muted }}>{t(lang, 'slaHelp')}</Text><CommandExamples lang={lang} /></> : null}
      {!ref ? (!rejected && candidates.length > 1
        ? candidates.map((c) => <Button key={c.ref} testID={`sla-candidate-${c.ref}`} variant="secondary" label={`${c.name} · ${c.ref}`} onPress={() => setPickedRef(c.ref)} />)
        : <LeadPicker initial={command?.target ?? answer?.name ?? ''} onPick={(picked) => setPickedRef(picked.ref)} />) : null}
      {ref && detail.isPending ? <Loading label={t(lang, 'loading')} /> : null}
      {detail.isError ? <ErrorView message={errorText(detail.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => detail.refetch()} /> : null}
      {lead ? <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.text }]}>{lead.name || lead.ref}</Text>
        <Text style={{ color: colors.muted }}>{lead.ref}</Text>
        {byTaps ? <>
          <Text style={{ color: colors.muted }}>{t(lang, 'slaPickStage')}</Text>
          <Chips<LeadStage> testID="sla-stage" options={visibleLeadStages(workspace, { currentStage: stage ?? lead.stage }).filter((s): s is LeadStage => STAGES.includes(s)).map((s) => ({ value: s, label: stageLabel(lang, s) }))} value={stage ?? ''} onChange={setStage} />
          <Field testID="sla-note" label={t(lang, 'addNote')} value={noteText} onChangeText={setNote} multiline maxLength={1000} hint={noteText.length >= 1000 ? t(lang, 'noteAtMax') : undefined} />
        </> : null}
        {stage ? row(`${t(lang, 'stage')} · ${stageLabel(lang, lead.stage)} → ${stageLabel(lang, stage)}`) : null}
        {note && !byTaps ? row(`${t(lang, 'addNote')} · ${note}`) : null}
        {contacted ? row(t(lang, 'slaContacted')) : null}
        {followUp ? row(`${t(lang, followUp.kind === 'viewing' ? 'fuViewing' : 'fuCall')} · ${rowDate(lang, followUp.at)}${followUp.unitCode ? ` · ${followUp.unitCode}` : ''}`) : null}
        {stage === 'lost' && change?.lostReason ? row(`${t(lang, 'lostReason')} · ${change.lostReason}`) : null}
        {stage === 'lost' && !change?.lostReason ? <Field testID="sla-reason" label={t(lang, 'lostReason')} value={reasonText} onChangeText={setReason} maxLength={200} /> : null}
        {byTaps || problem ? (picking
          ? <ViewingForm lead={lead} initialKind="call" onClose={() => setPicking(false)}
              onCall={(at) => { submit.reset(); setFollow({ at: at.toISOString(), kind: 'call' }); return true; }}
              onShowing={(at) => { submit.reset(); setFollow({ at: at.toISOString(), kind: 'viewing' }); }} />
          : <Button testID="fu-pick" variant="secondary" label={t(lang, 'addFollowUp')} onPress={() => setPicking(true)} />) : null}
        {!allowed ? <Text style={{ color: colors.danger }}>{t(lang, 'slaNoPerm')}</Text> : null}
        {submit.isError && !refused ? <Text style={{ color: colors.danger }}>{submit.error instanceof ApiClientError && submit.error.status === 409 ? t(lang, 'leadChanged') : errorText(submit.error, lang)}</Text> : null}
        {allowed ? <Button testID="sla-confirm" label={t(lang, 'slaConfirm')} loading={submit.isPending} disabled={!ready || detail.isFetching} onPress={() => submit.mutate()} /> : null}
      </View> : null}
      {ref && !command?.ref ? <Button variant="secondary" label={t(lang, 'slaChoose')} disabled={submit.isPending} onPress={() => { submit.reset(); setPickedRef(undefined); setRejected(true); }} /> : null}
    </> : null}
    <Button testID="sla-search" variant="secondary" label={t(lang, 'slaSearchInstead')} disabled={submit.isPending} onPress={onSearch} />
    <Button variant="secondary" label={t(lang, 'cancel')} disabled={submit.isPending} onPress={onClose} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, paddingBottom: 90, gap: spacing.md },
  title: { fontSize: typeScale.title.fontSize, fontWeight: '700' },
  card: { padding: spacing.lg, gap: spacing.md, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card },
});

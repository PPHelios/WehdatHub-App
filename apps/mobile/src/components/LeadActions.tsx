import React, { useState } from 'react';
import { AppText as Text } from './AppText';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { AR_LOCALE, ApiClientError } from '@wehdathub/shared';
import type { ApiLead, LeadMergeSide } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { sx } from '../sharedStyles';
import { useTheme } from '../theme';
import { Button } from './Button';
import { Field } from './Field';
import { Section } from './Section';
import { ChoiceSheet } from './Sheet';
import type { ChoiceAsk } from './Sheet';
import { toast, toastError } from './Toast';

/** Merge a duplicate or erase the client. The server decides who may. */
export function LeadActions({ lead }: { lead: ApiLead }) {
  const lang = currentLang();
  const { colors } = useTheme();
  const nav = useNavigation();
  const qc = useQueryClient();
  const [other, setOther] = useState('');
  const [mergeConfirm, setMergeConfirm] = useState('');
  const [digits, setDigits] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const running = React.useRef(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  // A merge choice waits on the sheet; closing it without a choice cancels the merge.
  const pending = React.useRef<((v: 'keep' | 'drop' | null) => void) | null>(null);
  const closeSheet = () => {
    setAsk(null);
    const resolve = pending.current;
    pending.current = null;
    // The sheet closes before it runs the pressed choice, so a cancel is settled a moment later.
    if (resolve) setTimeout(() => resolve(null), 0);
  };
  const choose = (title: string, keepLabel: string, dropLabel: string, key: string) => new Promise<'keep' | 'drop' | null>((resolve) => {
    pending.current = resolve;
    setAsk({ title, actions: [
      { label: keepLabel, variant: 'primary', testID: `merge-${key}-keep`, onPress: () => resolve('keep') },
      { label: dropLabel, testID: `merge-${key}-drop`, onPress: () => resolve('drop') },
    ] });
  });
  const followUpLabel = (side: LeadMergeSide) => {
    const kind = t(lang, side.followUpKind === 'viewing' ? 'mergeShowing' : 'mergeCall');
    const when = side.nextFollowUpAt ? new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(side.nextFollowUpAt)) : '';
    return `${kind}${when ? ` · ${when}` : ''} (${side.ref})`;
  };

  const mergeError = (e: unknown) => {
    const code = e instanceof ApiClientError ? e.code : undefined;
    return code === 'confirm' ? t(lang, 'mergeConfirm') : code === 'same' ? t(lang, 'mergeSame') : code === 'not_found' ? t(lang, 'leadNotFound') : errorText(e, lang);
  };
  // The refused-by-the-rules codes get this screen's own sentence; anything else (offline, busy, server) says what really happened.
  const guard = async (fn: () => Promise<void>, action: 'merge' | 'erase') => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      const code = e instanceof ApiClientError ? e.code : undefined;
      if (action === 'erase' && code !== 'confirm') await qc.invalidateQueries({ queryKey: ['lead', lead.ref] });
      const message = code === 'confirm' ? t(lang, action === 'erase' ? 'eraseFail' : 'mergeConfirm')
        : action === 'merge' && code === 'same' ? t(lang, 'mergeSame')
        : action === 'merge' && code === 'not_found' ? t(lang, 'leadNotFound')
        : errorText(e, lang);
      setMsg(toastError(message));
    } finally {
      setBusy(false);
      running.current = false;
    }
  };
  // The preview and the choices come first, outside the saving state, so the choice sheet stays usable.
  const choosing = React.useRef(false);
  const merge = async () => {
    if (choosing.current || running.current) return;
    choosing.current = true;
    let choices: { keepVersion: number; dropVersion: number; assigneeChoice?: 'keep' | 'drop'; followUpChoice?: 'keep' | 'drop' } | null = null;
    try {
      // Where both records have a broker or an open follow-up, the manager picks which stays (server services/leadMerge.js).
      const preview = await api.leadMergePreview(lead.ref, other.trim());
      choices = { keepVersion: preview.keep.version, dropVersion: preview.drop.version };
      if (preview.conflicts.includes('assignee')) {
        const pick = await choose(t(lang, 'mergeWhoHolds'), preview.keep.assignedBrokerName || preview.keep.ref, preview.drop.assignedBrokerName || preview.drop.ref, 'assignee');
        choices = pick ? { ...choices, assigneeChoice: pick } : null;
      }
      if (choices && preview.conflicts.includes('follow_up')) {
        const pick = await choose(t(lang, 'mergeWhichFollowUp'), followUpLabel(preview.keep), followUpLabel(preview.drop), 'follow-up');
        choices = pick ? { ...choices, followUpChoice: pick } : null;
      }
    } catch (e) {
      setMsg(toastError(mergeError(e)));
    } finally {
      choosing.current = false;
    }
    const picked = choices;
    if (!picked) return;
    await guard(async () => {
      await api.leadMerge(lead.ref, other.trim(), mergeConfirm.trim(), picked);
      setOther(''); setMergeConfirm(''); toast(t(lang, 'merged'));
      await qc.invalidateQueries({ queryKey: ['lead', lead.ref] }); await qc.invalidateQueries({ queryKey: ['leads'] });
    }, 'merge');
  };
  const erase = () =>
    setAsk({
      title: t(lang, 'eraseLead'),
      actions: [{
        label: t(lang, 'eraseLead'),
        variant: 'danger',
        onPress: () => { guard(async () => { await api.leadErase(lead.ref, digits.trim()); toast(t(lang, 'erased')); await qc.invalidateQueries({ queryKey: ['leads'] }); nav.goBack(); }, 'erase'); },
      }],
    });

  return (
    <>
      <Section testID="sec-merge" title={t(lang, 'mergeLead')}>
        <Field testID="merge-other" label={t(lang, 'mergeOther')} value={other} onChangeText={setOther} autoCapitalize="characters" />
        <Field testID="merge-confirm" label={t(lang, 'mergeConfirm')} value={mergeConfirm} onChangeText={setMergeConfirm} autoCapitalize="characters" />
        <Button testID="lead-merge" label={t(lang, 'mergeLead')} variant="secondary" loading={busy} disabled={!other.trim() || !mergeConfirm.trim()} onPress={() => { merge(); }} />
      </Section>
      <Section testID="sec-erase" title={t(lang, 'eraseLead')}>
        <Field label={t(lang, 'eraseConfirm')} value={digits} onChangeText={setDigits} keyboardType="number-pad" />
        <Button testID="lead-erase" label={t(lang, 'eraseLead')} variant="danger" disabled={busy || digits.trim().length < 4} onPress={erase} />
      </Section>
      {msg ? <Text testID="lead-actions-message" style={[{ color: colors.danger }, sx.padding12]}>{msg}</Text> : null}
      <ChoiceSheet ask={ask} onClose={closeSheet} cancelLabel={t(lang, 'cancel')} testID="lead-erase-sheet" />
    </>
  );
}

import React, { useState } from 'react';
import { AppText as Text } from './AppText';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
import type { ApiLead } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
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
  const merge = () => guard(async () => { await api.leadMerge(lead.ref, other.trim(), mergeConfirm.trim()); setOther(''); setMergeConfirm(''); toast(t(lang, 'merged')); await qc.invalidateQueries({ queryKey: ['lead', lead.ref] }); await qc.invalidateQueries({ queryKey: ['leads'] }); }, 'merge');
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
        <Field label={t(lang, 'mergeOther')} value={other} onChangeText={setOther} autoCapitalize="characters" />
        <Field label={t(lang, 'mergeConfirm')} value={mergeConfirm} onChangeText={setMergeConfirm} autoCapitalize="characters" />
        <Button testID="lead-merge" label={t(lang, 'mergeLead')} variant="secondary" loading={busy} disabled={!other.trim() || !mergeConfirm.trim()} onPress={merge} />
      </Section>
      <Section testID="sec-erase" title={t(lang, 'eraseLead')}>
        <Field label={t(lang, 'eraseConfirm')} value={digits} onChangeText={setDigits} keyboardType="number-pad" />
        <Button testID="lead-erase" label={t(lang, 'eraseLead')} variant="danger" disabled={busy || digits.trim().length < 4} onPress={erase} />
      </Section>
      {msg ? <Text testID="lead-actions-message" style={{ color: colors.danger }}>{msg}</Text> : null}
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="lead-erase-sheet" />
    </>
  );
}

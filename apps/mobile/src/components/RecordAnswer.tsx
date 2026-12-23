import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ShortlistAnswer } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { toast } from './Toast';

const ANSWERS = { like: 'slLike', no: 'slNo', viewing: 'slViewing' } as const;
const REASONS = { price: 'slPrice', installment: 'slInstallment', location: 'slLocation', size: 'slSize', delivery: 'slDelivery', other: 'slOther' } as const;

/** What the client said by phone or in a chat, written down on a shortlist. */
export function RecordAnswer({ id, codes, onSaved }: { id: string; codes: string[]; onSaved: () => void }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState(codes[0] ?? '');
  const [reason, setReason] = useState<ShortlistAnswer['reason']>(null);
  const [busy, setBusy] = useState(false);
  if (!open) return <Button size="sm" variant="quiet" testID={`record-${id}`} label={t(lang, 'slRecord')} onPress={() => setOpen(true)} />;
  const save = async (answer: ShortlistAnswer['answer']) => {
    setBusy(true);
    try {
      await api.recordShortlistAnswer(id, code, answer, answer === 'no' ? reason : null);
      setOpen(false);
      onSaved();
    } catch (e) {
      toast(errorText(e, lang), true);
    }
    setBusy(false);
  };
  return (
    <View style={styles.body}>
      <Chips testID="record-code" options={codes.map((c) => ({ value: c, label: c }))} value={code} onChange={(v) => setCode(v || (codes[0] ?? ''))} />
      <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'slReason')}</Text>
      <Chips testID="record-reason" options={Object.entries(REASONS).map(([value, key]) => ({ value, label: t(lang, key) }))} value={reason ?? ''} onChange={(v) => setReason((v ?? null) as ShortlistAnswer['reason'])} />
      {(Object.keys(ANSWERS) as ShortlistAnswer['answer'][]).map((a) => <Button key={a} size="sm" variant="secondary" testID={`record-${a}`} label={t(lang, ANSWERS[a])} disabled={busy} onPress={() => { void save(a); }} />)}
    </View>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.sm } });

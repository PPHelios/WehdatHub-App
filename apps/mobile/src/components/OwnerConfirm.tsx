import React, { useState } from 'react';
import { Linking } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Pill } from './Pill';
import { Section } from './Section';
import { SwitchRow } from './UnitSections';
import { toast } from './Toast';

/** "Ask the owner" on the unit page: send the private link, and decide on the owner's answer. */
export function OwnerConfirm({ code, mode }: { code: string; mode?: 'pending' | 'controls' }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['unit', code, 'owner-confirm'], queryFn: () => api.ownerConfirm(code), retry: false });
  const [showPrice, setShowPrice] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      toast(errorText(e, lang), true);
    }
    await qc.invalidateQueries({ queryKey: ['unit', code] });
    setBusy(false);
  };
  const pending = q.data?.pending;
  const showPending = mode !== 'controls' && Boolean(pending);
  const showControls = mode !== 'pending' && Boolean(q.data?.can);
  if (!showPending && !showControls) return null;
  const controls = showControls ? (
    <>
      <Button testID="owner-phone" icon="phone" label={t(lang, 'ocPhone')} disabled={busy} onPress={() => { void run(async () => { await api.confirmOwnerByPhone(code); toast(t(lang, 'ocPhoneDone')); }); }} />
      <SwitchRow testID="owner-show-price" label={t(lang, 'ocShowPrice')} value={showPrice} onChange={setShowPrice} />
      <Button testID="ask-owner" icon="send" variant="secondary" label={t(lang, 'ocAsk')} loading={busy} onPress={() => { void run(async () => { const out = await api.ownerLink(code, showPrice); await Linking.openURL(out.whatsapp); }); }} />
    </>
  ) : null;
  if (mode === 'controls') return controls;
  // An answer that waits for a decision opens by itself.
  return (
    <Section key={String(Boolean(pending))} testID="sec-owner-confirm" title={t(lang, 'ocAsk')} value={pending ? <Pill tone="warn" label={t(lang, 'ocAnswered')} /> : undefined} startOpen={Boolean(pending)}>
        {showPending && pending ? (
          <>
            <Text testID="owner-answer" weight="bold" style={{ color: colors.text }}>{`${t(lang, 'ocAnswered')}: ${t(lang, `oc_${pending.answer}`)}${pending.newPrice ? ` · ${pending.newPrice.toLocaleString('en-US')}` : ''}`}</Text>
            <Button size="sm" testID="owner-approve" label={t(lang, 'ocApprove')} loading={busy} onPress={() => { void run(() => api.decideOwnerAnswer(code, pending.id, true)); }} />
            <Button size="sm" variant="quiet" testID="owner-refuse" label={t(lang, 'ocRefuse')} disabled={busy} onPress={() => { void run(() => api.decideOwnerAnswer(code, pending.id, false)); }} />
          </>
        ) : null}
        {controls}
    </Section>
  );
}

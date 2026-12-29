import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ApiLead, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { useRights } from '../rights';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { Field } from './Field';
import { Section } from './Section';
import { Sheet } from './Sheet';
import { toast } from './Toast';

type Recipient = 'team_lead' | 'manager' | 'owner';

const toLabel = (to: Recipient, lang: Lang) =>
  t(lang, to === 'owner' ? 'helpToOwner' : to === 'team_lead' ? 'helpToTeamLead' : 'helpToManager');

/** Open "Needs help" banner pinned at the top of the Lead Summary tab. */
export function LeadHelpBanner({ lead, lang, onUpdated }: { lead: ApiLead; lang: Lang; onUpdated: () => void }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ['lead-help', lead.ref],
    queryFn: () => api.leadHelpRequests(lead.ref),
    staleTime: 15_000,
  });
  const items = q.data?.items ?? [];
  if (!items.length) return null;

  const canHandle = items.some((x) => !x.mine);
  const markDone = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await api.leadHandleHelp(lead.ref, lead.version, reply.trim() || undefined);
      setReply('');
      toast(t(lang, 'helpMarkedDone'));
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['lead-help', lead.ref] }),
        qc.invalidateQueries({ queryKey: ['open-help-requests'] }),
      ]);
      onUpdated();
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View testID="lead-help-banner" style={[styles.banner, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
      <Text variant="body" weight="bold" style={{ color: colors.primaryInk }}>{t(lang, 'helpTitle')}</Text>
      {items.map((r) => (
        <View key={r.id} style={styles.item}>
          <Text variant="bodySm" style={{ color: colors.text }}>{r.note}</Text>
          <Text variant="caption" style={{ color: colors.muted }}>{`${r.by || ''} · ${toLabel(r.to, lang)}`.trim()}</Text>
        </View>
      ))}
      {canHandle ? (
        <View style={styles.handleBox}>
          <Field testID="lead-help-reply" label={t(lang, 'helpReplyOpt')} value={reply} onChangeText={setReply} />
          <Button testID="lead-help-done" size="sm" label={t(lang, 'helpDone')} loading={busy} onPress={() => { void markDone(); }} />
        </View>
      ) : null}
    </View>
  );
}

/** Collapsed "Ask for help" row inside Summary's action group, opening a compact request sheet. */
export function LeadHelpAskRow({ lead, lang, onUpdated }: { lead: ApiLead; lang: Lang; onUpdated: () => void }) {
  const qc = useQueryClient();
  const rights = useRights();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<Recipient>('manager');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ['lead-help', lead.ref],
    queryFn: () => api.leadHelpRequests(lead.ref),
    staleTime: 15_000,
  });
  const hasMine = (q.data?.items ?? []).some((x) => x.mine);
  if (hasMine) return null;

  const send = async () => {
    const note = text.trim();
    if (busy || !note) return;
    setBusy(true);
    try {
      await api.leadAskHelp(lead.ref, lead.version, to, note);
      setText('');
      setOpen(false);
      toast(t(lang, 'helpSent'));
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['lead-help', lead.ref] }),
        qc.invalidateQueries({ queryKey: ['open-help-requests'] }),
      ]);
      onUpdated();
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section testID="sec-ask-help" title={t(lang, 'helpAsk')}>
        <Button testID="lead-ask-help-open" size="sm" variant="secondary" label={rights.agencyOwner ? (lang === 'ar' ? 'اطلب متابعة من الفريق' : 'Ask team for help') : t(lang, 'helpAskManager')} onPress={() => setOpen(true)} />
      </Section>
      <Sheet visible={open} onClose={() => setOpen(false)} locked={busy} testID="lead-help-sheet" title={t(lang, 'helpAsk')}>
        <View style={styles.sheet}>
          <Chips<Recipient>
            value={to}
            onChange={setTo}
            options={[
              { value: 'team_lead', label: t(lang, 'helpChipTeamLead') },
              { value: 'manager', label: t(lang, 'helpChipManager') },
              { value: 'owner', label: t(lang, 'helpChipOwner') },
            ]}
          />
          <Field testID="lead-help-note" label={t(lang, 'helpNeedLabel')} value={text} onChangeText={setText} multiline />
          <Button testID="lead-help-send" label={t(lang, 'helpSend')} loading={busy} disabled={!text.trim()} onPress={() => { void send(); }} />
        </View>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  banner: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  item: { gap: 2 },
  handleBox: { gap: spacing.xs, paddingTop: spacing.xs },
  sheet: { gap: spacing.md },
});

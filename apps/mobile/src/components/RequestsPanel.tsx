import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { toast } from './Toast';

export type RequestKind = 'approvals' | 'owner-names';
const SHOWN = 3;

export function ageLabel(iso: string | null | undefined, lang: Lang): string | undefined {
  if (!iso) return undefined;
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (!Number.isFinite(mins)) return undefined;
  if (mins < 1) return lang === 'ar' ? 'حالًا' : 'Just now';
  if (mins < 60) return lang === 'ar' ? (mins === 1 ? 'من دقيقة' : mins === 2 ? 'من دقيقتين' : `من ${mins} ${mins <= 10 ? 'دقايق' : 'دقيقة'}`) : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return lang === 'ar' ? (hrs === 1 ? 'من ساعة' : hrs === 2 ? 'من ساعتين' : `من ${hrs} ${hrs <= 10 ? 'ساعات' : 'ساعة'}`) : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return lang === 'ar' ? (days === 1 ? 'من يوم' : days === 2 ? 'من يومين' : `من ${days} ${days <= 10 ? 'أيام' : 'يوم'}`) : `${days}d ago`;
}

interface Item { id: number; title: string; detail: string }

/** The longest-waiting requests under their home tile, answered in place; the rest are on their own screen. */
export function RequestsPanel({ kind, lang, onSeeAll }: { kind: RequestKind; lang: Lang; onSeeAll: () => void }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const access = kind === 'approvals';
  const [busy, setBusy] = useState<number | null>(null);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const list = useQuery({
    queryKey: access ? ['accessRequests', 'home'] : ['ownerRenames'],
    queryFn: async (): Promise<{ items: unknown[]; total?: number }> => (access ? api.accessRequests('pending', 0) : api.ownerRenames()),
  });
  const items: Item[] = access
    ? ((list.data?.items ?? []) as Awaited<ReturnType<typeof api.accessRequests>>['items']).map((r) => ({ id: r.id, title: `${r.broker_name} · ${r.code}`, detail: ageLabel(r.created_at, lang) ?? '' }))
    : ((list.data?.items ?? []) as Awaited<ReturnType<typeof api.ownerRenames>>['items']).map((r) => ({
      id: r.id, title: `${r.code} · ${r.old_value || '—'} ${lang === 'ar' ? '←' : '→'} ${r.new_value}`,
      detail: [r.requested_by_name, ageLabel(r.created_at, lang)].filter(Boolean).join(' · '),
    }));
  const total = list.data?.total ?? items.length;

  const answer = async (id: number, ok: boolean) => {
    setBusy(id);
    try {
      await (access ? api.answerAccess(id, ok) : api.decideRename(id, ok));
    } catch (error) {
      toast(errorText(error, lang), true);
    }
    await Promise.all([
      qc.invalidateQueries({ queryKey: [access ? 'accessRequests' : 'ownerRenames'] }),
      qc.invalidateQueries({ queryKey: ['today'] }),
    ]);
    setBusy(null);
  };
  // Approving access shows a broker the owner's private details: confirm first.
  const approve = (id: number) => (access
    ? setAsk({ title: t(lang, 'hr_approveAsk'), body: t(lang, 'hr_approveBody'), actions: [{ label: lang === 'ar' ? 'موافقة' : 'Approve', variant: 'primary', testID: `home-approve-confirm-${id}`, onPress: () => { void answer(id, true); } }] })
    : void answer(id, true));

  if (list.isPending) return <ActivityIndicator accessibilityLabel={t(lang, 'loading')} color={colors.spinner} />;
  if (list.isError && !list.data) return <Button home label={t(lang, 'sh_retry')} variant="secondary" size="sm" onPress={() => { void list.refetch(); }} />;
  return (
    <View style={styles.list}>
      {items.slice(0, SHOWN).map((r) => (
        <View key={r.id} testID={`home-request-${r.id}`} style={styles.item}>
          <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{r.title}</Text>
          {r.detail ? <Text variant="caption" style={{ color: colors.muted }}>{r.detail}</Text> : null}
          <View style={styles.row}>
            <View style={styles.grow}><Button home testID={`home-approve-${r.id}`} size="sm" label={lang === 'ar' ? 'موافقة' : 'Approve'} disabled={busy !== null} loading={busy === r.id} onPress={() => approve(r.id)} /></View>
            <View style={styles.grow}><Button home testID={`home-decline-${r.id}`} size="sm" variant="critical" label={lang === 'ar' ? 'رفض' : 'Reject'} disabled={busy !== null} onPress={() => { void answer(r.id, false); }} /></View>
          </View>
        </View>
      ))}
      {total > SHOWN ? <Button home testID={`home-requests-all-${kind}`} size="md" variant="quiet" label={t(lang, 'homeSeeAllN').replace('{n}', String(total))} onPress={onSeeAll} /> : null}
      <ChoiceSheet home ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="home-approve-sheet" />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  item: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 96 },
});

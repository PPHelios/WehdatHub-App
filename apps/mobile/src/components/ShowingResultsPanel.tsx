import React, { useState } from 'react';
import { Expandable } from './Expandable';
import { PressableScale } from './PressableScale';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { AR_LOCALE, type ApiViewing, type HomeScope, type Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { toast } from './Toast';

const SHOWN = 3;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "Came / didn't come" on a past showing: one confirm, then straight to the next step. Render `sheet` once. */
export function useShowingResult(lang: Lang, home = false) {
  const nav = useNavigation<any>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const queries = useQueryClient();
  const [busy, setBusy] = useState<{ id: string; came: boolean } | null>(null);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);

  const record = async (v: ApiViewing, came: boolean) => {
    setBusy({ id: v.id, came });
    let saved = false;
    try {
      const { lead } = await api.lead(v.leadRef);
      const note = t(lang, came ? 'sr_noteCame' : 'sr_noteNoShow');
      if (UUID_RE.test(v.id)) {
        await api.recordViewingOutcome(v.id, came ? 'attended' : 'no_show', note, lead.version);
      } else {
        // Fallback when the row comes from a viewing follow-up without a booking UUID.
        await api.completeLeadFollowUp(v.leadRef, lead.version, note, true, came);
      }
      saved = true;
    } catch (e) {
      toast(errorText(e, lang), true);
    }
    for (const key of ['viewings', 'today', 'leads', 'lead', 'inbox']) queries.invalidateQueries({ queryKey: [key] });
    setBusy(null);
    if (saved) nav.navigate('Lead', { ref: v.leadRef, schedule: came ? 'call' : 'viewing' });
  };
  // Closing a showing has no undo here, so one tap never does it.
  const when = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' });
  const confirm = (v: ApiViewing, came: boolean) => setAsk({
    title: t(lang, came ? 'sr_askCame' : 'sr_askNoShow').replace('{name}', v.leadName ?? v.leadRef),
    body: [v.leadRef, when.format(new Date(v.startsAt)), t(lang, came ? 'sr_bodyCame' : 'sr_bodyNoShow')].join(' · '),
    actions: [{ label: t(lang, came ? 'sr_came' : 'sr_noShow'), variant: 'primary', testID: 'showing-confirm', onPress: () => { void record(v, came); } }],
  });

  const buttons = (v: ApiViewing) => (
    <View style={styles.row}>
      <View style={styles.grow}><Button home={home} testID={`showing-came-${v.leadRef}`} size="sm" label={t(lang, 'sr_came')} disabled={busy !== null} loading={busy !== null && busy.id === v.id && busy.came} onPress={() => confirm(v, true)} /></View>
      <View style={styles.grow}><Button home={home} testID={`showing-noshow-${v.leadRef}`} size="sm" variant={home ? 'secondary' : 'warn'} label={t(lang, 'sr_noShow')} disabled={busy !== null} loading={busy !== null && busy.id === v.id && !busy.came} onPress={() => confirm(v, false)} /></View>
    </View>
  );
  const sheet = <ChoiceSheet home={home} ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="showing-sheet" />;
  return { buttons, sheet, when };
}

/** Home's late showings card: the total in the header, the first one until opened, the whole list behind "see all". */
export function ShowingResultsPanel({ scope, lang, total, onSeeAll }: { scope: HomeScope; lang: Lang; total: number; onSeeAll: () => void }) {
  const { colors } = useTheme();
  const nav = useNavigation<any>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [open, setOpen] = useState(false);
  const { buttons, sheet, when } = useShowingResult(lang, true);
  // Under 'today' so pull-to-refresh reloads it; the total in the key reloads it when Home's count moves.
  const list = useQuery({ queryKey: ['today', 'showings', scope, total], queryFn: () => api.viewings({ homeQueue: 'overdue', scope, limit: SHOWN }), placeholderData: keepPreviousData });
  const items = list.data?.items ?? [];

  const row = (v: ApiViewing) => (
    <View key={v.id || v.leadRef} testID={`home-showing-${v.leadRef}`} style={[styles.item, { borderColor: colors.border }]}>
      <PressableScale soft accessibilityRole="button" onPress={() => nav.navigate('Lead', { ref: v.leadRef })}>
        <Text weight="bold" style={{ color: colors.text }}>{v.leadName ?? v.leadRef}</Text>
        <Text variant="bodySm" style={{ color: colors.muted }}>{[when.format(new Date(v.startsAt)), v.brokerName].filter(Boolean).join(' · ')}</Text>
      </PressableScale>
      {buttons(v)}
    </View>
  );

  return (
    <Card testID="home-showings" style={styles.list}>
      <PressableScale soft testID="home-showings-toggle" accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={styles.head}>
        <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.title, { color: colors.text }]}>{t(lang, 'sr_title')} · {total}</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
      </PressableScale>
      {list.isPending ? <ActivityIndicator accessibilityLabel={t(lang, 'loading')} color={colors.spinner} /> : null}
      {list.isError && !list.data ? <Button home label={t(lang, 'sh_retry')} variant="secondary" size="sm" onPress={() => { void list.refetch(); }} /> : null}
      {items.slice(0, 1).map(row)}
      {items.length > 1 ? <Expandable open={open}><View style={styles.list}>{items.slice(1, SHOWN).map(row)}</View></Expandable> : null}
      {list.data ? <Button home testID="home-showings-all" size="md" variant="quiet" label={t(lang, 'homeSeeAllN').replace('{n}', String(total))} onPress={onSeeAll} /> : null}
      {sheet}
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  head: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { flexShrink: 1 },
  item: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 132 },
});

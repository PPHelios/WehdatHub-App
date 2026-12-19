import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AR_LOCALE, type ApiViewing, type HomeScope, type Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { toast } from './Toast';

const SHOWN = 3;

/** Past showings with no result, under their home tile: came or didn't, then straight to the next step. */
export function ShowingResultsPanel({ scope, lang, onSeeAll }: { scope: HomeScope; lang: Lang; onSeeAll: () => void }) {
  const { colors } = useTheme();
  const nav = useNavigation<any>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const queries = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const list = useQuery({ queryKey: ['viewings', 'home-overdue', scope], queryFn: () => api.viewings({ homeQueue: 'overdue', scope }) });
  const items = list.data?.items ?? [];
  const when = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' });

  const record = async (v: ApiViewing, came: boolean) => {
    setBusy(v.leadRef);
    let saved = false;
    try {
      const { lead } = await api.lead(v.leadRef);
      // Rescheduled or closed since the list loaded: never close a showing that is still ahead.
      if (lead.followUpKind !== 'viewing' || !lead.nextFollowUpAt || new Date(lead.nextFollowUpAt).getTime() > Date.now()) {
        toast(t(lang, 'sr_changed'), true);
      } else {
        // The note first: if the second step fails the showing is still listed, so the result is never lost.
        const noted = await api.leadNote(v.leadRef, lead.version, t(lang, came ? 'sr_noteCame' : 'sr_noteNoShow'));
        await api.completeLeadFollowUp(v.leadRef, noted.lead.version);
        saved = true;
      }
    } catch (e) {
      toast(errorText(e, lang), true);
    }
    for (const key of ['viewings', 'today', 'leads', 'lead']) queries.invalidateQueries({ queryKey: [key] });
    setBusy(null);
    if (saved) nav.navigate('Lead', { ref: v.leadRef, schedule: came ? 'call' : 'viewing' });
  };
  // Closing a showing has no undo here, so one tap never does it.
  const confirm = (v: ApiViewing, came: boolean) => setAsk({
    title: t(lang, came ? 'sr_askCame' : 'sr_askNoShow').replace('{name}', v.leadName ?? v.leadRef),
    body: t(lang, came ? 'sr_bodyCame' : 'sr_bodyNoShow'),
    actions: [{ label: t(lang, came ? 'sr_came' : 'sr_noShow'), variant: 'primary', testID: 'showing-confirm', onPress: () => { void record(v, came); } }],
  });

  if (list.isPending) return <ActivityIndicator accessibilityLabel={t(lang, 'loading')} color={colors.spinner} />;
  if (list.isError && !list.data) return <Button label={t(lang, 'sh_retry')} variant="tonal" size="sm" onPress={() => { void list.refetch(); }} />;
  return (
    <View style={styles.list}>
      {items.slice(0, SHOWN).map((v) => (
        <View key={v.leadRef} testID={`home-showing-${v.leadRef}`} style={styles.item}>
          <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{v.leadName ?? v.leadRef}</Text>
          <Text variant="caption" style={{ color: colors.muted }}>{[when.format(new Date(v.startsAt)), v.brokerName].filter(Boolean).join(' · ')}</Text>
          <View style={styles.row}>
            <View style={styles.grow}><Button testID={`showing-came-${v.leadRef}`} size="sm" label={t(lang, 'sr_came')} disabled={busy !== null} loading={busy === v.leadRef} onPress={() => confirm(v, true)} /></View>
            <View style={styles.grow}><Button testID={`showing-noshow-${v.leadRef}`} size="sm" variant="warn" label={t(lang, 'sr_noShow')} disabled={busy !== null} onPress={() => confirm(v, false)} /></View>
          </View>
        </View>
      ))}
      <Button testID="home-showings-all" size="sm" variant="tonal" label={t(lang, 'seeAllN').replace('{n}', String(items.length))} onPress={onSeeAll} />
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="showing-sheet" />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  item: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  grow: { flexGrow: 1, flexBasis: 0, minWidth: 96 },
});

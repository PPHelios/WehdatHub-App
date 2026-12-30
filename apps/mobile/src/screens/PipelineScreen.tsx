import React, { useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { visibleLeadStages } from '@wehdathub/shared';
import type { LeadTab } from '@wehdathub/shared';
import { api } from '../api';
import { teamOptions } from '../queries';
import { currentLang } from '../auth';
import { isSoloWorkspace, useRightsState } from '../rights';
import { FilterPicker } from '../components/FilterPicker';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { stageLabel, t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { radius, spacing, useTheme } from '../theme';

const EXTRA: [LeadTab, 'tabDue' | 'tabOverdue' | 'tabNoStep'][] = [['due_today', 'tabDue'], ['overdue', 'tabOverdue'], ['no_next_step', 'tabNoStep']];

/** Every stage at once, with how many leads are in it. Managers and team leads can look at one broker; tap a row to open that list. */
export function PipelineScreen() {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const { rights, workspace } = useRightsState();
  const [broker, setBroker] = useState('');
  const team = useQuery(teamOptions(!isSoloWorkspace(workspace) && (rights.team || rights.manager || rights.agencyOwner || rights.teamLead)));
  const counts = useQuery({ queryKey: ['leads', 'counts', { broker }], queryFn: () => api.leadCounts(undefined, broker || undefined) });
  if (counts.isPending) return <Loading kind="lines" label={t(lang, 'loading')} />;
  if (counts.isError && !counts.data) return <ErrorView message={errorText(counts.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await counts.refetch(); }} />;
  const n = counts.data.counts;
  const open = (tab: LeadTab) => nav.navigate('LeadsList', { tab, broker: broker || undefined });
  const row = (tab: LeadTab, label: string, warn = false) => (
    <PressableScale soft key={tab} testID={`pipe-${tab}`} accessibilityRole="button" onPress={() => open(tab)} style={[styles.row, elev('md'), { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text variant="body" style={{ color: colors.text }}>{label}</Text>
      <Text variant="heading" weight="bold" style={{ color: warn && (n[tab] ?? 0) > 0 ? colors.danger : colors.accentInk }}>{n[tab] ?? 0}</Text>
    </PressableScale>
  );
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={counts.isRefetching} onRefresh={async () => { await counts.refetch(); }} />}>
      {team.data && team.data.items.length > 1 ? (
        <View style={styles.filterBar}>
          <FilterPicker<string>
            testID="pipe-broker"
            label={lang === 'ar' ? 'البروكر' : 'Broker'}
            options={[{ value: '', label: t(lang, 'pipelineAll') }, ...team.data.items.map((m) => ({ value: m.id, label: m.name }))]}
            value={broker}
            onChange={setBroker}
          />
        </View>
      ) : null}
      {visibleLeadStages(workspace, { includeJunk: (n.junk ?? 0) > 0 }).map((s) => row(s, stageLabel(lang, s)))}
      {EXTRA.map(([tab, key]) => row(tab, t(lang, key), tab !== 'no_next_step'))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.sm },
  filterBar: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.xs },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.md, borderRadius: radius.card, borderWidth: 1 },
});

import React from 'react';
import { PressableScale } from './PressableScale';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { visibleLeadStages } from '@wehdathub/shared';
import type { LeadStage, LeadTab, Lang } from '@wehdathub/shared';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { stageLabel, t } from '../i18n';
import { isSoloWorkspace, useRights, useRightsState } from '../rights';

export type CockpitTone = 'neutral' | 'primary' | 'warn' | 'critical' | 'ok';

export interface CockpitTile {
  key: string;
  label: string;
  count?: number;
  tone: CockpitTone;
  onPress: () => void;
}

export function LeadsCockpit({
  lang,
  counts,
  refreshing,
  onRefresh,
  onSelectTab,
  onOpenColdCalls,
  onOpenOwners,
}: {
  lang: Lang;
  counts?: Record<string, number>;
  refreshing: boolean;
  onRefresh: () => void;
  onSelectTab: (tab: LeadTab) => void;
  onOpenColdCalls: () => void;
  onOpenOwners: () => void;
}) {
  const { colors, elev } = useTheme();
  const { workspace } = useRightsState();
  const rights = useRights();
  const solo = isSoloWorkspace(workspace);
  const n = (k: string) => counts?.[k] ?? 0;
  const shownStages = new Set<LeadStage>(visibleLeadStages(workspace, { includeJunk: n('junk') > 0 }));

  const stageTiles: CockpitTile[] = (
    [
      { key: 'new', tone: 'primary' },
      { key: 'contacted', tone: 'primary' },
      { key: 'interested', tone: 'primary' },
      { key: 'viewing', tone: 'primary' },
      { key: 'negotiation', tone: 'primary' },
      { key: 'reservation', tone: 'primary' },
      { key: 'won', tone: 'ok' },
      { key: 'future_opportunity', tone: 'neutral' },
      { key: 'lost', tone: 'neutral' },
      { key: 'junk', tone: 'neutral' },
    ] as const
  )
    .filter(({ key }) => shownStages.has(key))
    .map(({ key, tone }) => ({ key, label: stageLabel(lang, key), count: n(key), tone, onPress: () => onSelectTab(key) }));

  const tiles: CockpitTile[] = [
    ...stageTiles,
    { key: 'overdue', label: t(lang, 'tabOverdue'), count: n('overdue'), tone: n('overdue') > 0 ? 'critical' : 'neutral', onPress: () => onSelectTab('overdue') },
    { key: 'due_today', label: t(lang, 'tabDue'), count: n('due_today'), tone: 'primary', onPress: () => onSelectTab('due_today') },
    ...(!solo ? [{ key: 'rotation', label: t(lang, 'tabRotation'), count: n('rotation'), tone: (n('rotation') > 0 ? 'critical' : 'neutral') as CockpitTone, onPress: () => onSelectTab('rotation') }] : []),
    { key: 'no_answer', label: t(lang, 'tabNoAnswer'), count: n('no_answer'), tone: n('no_answer') > 0 ? 'warn' : 'neutral', onPress: () => onSelectTab('no_answer') },
    { key: 'after_viewing', label: t(lang, 'tabAfterViewing'), count: n('after_viewing'), tone: n('after_viewing') > 0 ? 'warn' : 'neutral', onPress: () => onSelectTab('after_viewing') },
    { key: 'coldCalls', label: t(lang, 'coldCalls'), tone: 'primary', onPress: onOpenColdCalls },
    ...(rights.owners ? [{ key: 'owners', label: t(lang, 'owners'), tone: 'neutral' as const, onPress: onOpenOwners }] : []),
  ];

  const toneColors = (tone: CockpitTone, hasCount: boolean) => {
    if (tone === 'critical' && hasCount) return { bg: colors.badSoft, border: colors.danger, num: colors.badInk };
    if (tone === 'warn' && hasCount) return { bg: colors.warnSoft, border: colors.warn, num: colors.warnInk };
    if (tone === 'ok') return { bg: colors.okSoft, border: colors.ok, num: colors.ok };
    if (tone === 'primary') return { bg: colors.card, border: colors.primaryLine, num: colors.primaryInk };
    return { bg: colors.cardSubtle, border: colors.border, num: colors.text };
  };

  return (
    <ScrollView
      testID="leads-cockpit"
      style={styles.flex}
      contentContainerStyle={styles.grid}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {tiles.map((tile) => {
        const tc = toneColors(tile.tone, (tile.count ?? 0) > 0);
        return (
          <PressableScale soft
            key={tile.key}
            testID={`cockpit-tile-${tile.key}`}
            accessibilityRole="button"
            onPress={tile.onPress}
            style={[
              styles.tile,
              elev('sm'),
              { backgroundColor: tc.bg, borderColor: tc.border },
            ]}
          >
            <Text variant="display" style={{ color: tc.num }} numberOfLines={1}>
              {tile.count === undefined ? '→' : tile.count}
            </Text>
            <Text variant="caption" weight="bold" style={[styles.label, { color: colors.text }]} numberOfLines={2}>
              {tile.label}
            </Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, padding: spacing.md, paddingBottom: 100 },
  tile: {
    flexBasis: '31%',
    flexGrow: 1,
    minHeight: 104,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  label: { textAlign: 'center' },
});

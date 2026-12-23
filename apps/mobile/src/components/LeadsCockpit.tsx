import React from 'react';
import { PressableScale } from './PressableScale';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';
import type { LeadTab } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { stageLabel, t } from '../i18n';
import { useRights } from '../rights';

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
  const rights = useRights();
  const n = (k: string) => counts?.[k] ?? 0;

  const tiles: CockpitTile[] = [
    { key: 'new', label: stageLabel(lang, 'new'), count: n('new'), tone: 'primary', onPress: () => onSelectTab('new') },
    { key: 'contacted', label: stageLabel(lang, 'contacted'), count: n('contacted'), tone: 'primary', onPress: () => onSelectTab('contacted') },
    { key: 'interested', label: stageLabel(lang, 'interested'), count: n('interested'), tone: 'primary', onPress: () => onSelectTab('interested') },
    { key: 'viewing', label: stageLabel(lang, 'viewing'), count: n('viewing'), tone: 'primary', onPress: () => onSelectTab('viewing') },
    { key: 'negotiation', label: stageLabel(lang, 'negotiation'), count: n('negotiation'), tone: 'primary', onPress: () => onSelectTab('negotiation') },
    { key: 'reservation', label: stageLabel(lang, 'reservation'), count: n('reservation'), tone: 'primary', onPress: () => onSelectTab('reservation') },
    { key: 'won', label: stageLabel(lang, 'won'), count: n('won'), tone: 'ok', onPress: () => onSelectTab('won') },
    { key: 'future_opportunity', label: stageLabel(lang, 'future_opportunity'), count: n('future_opportunity'), tone: 'neutral', onPress: () => onSelectTab('future_opportunity') },
    { key: 'lost', label: stageLabel(lang, 'lost'), count: n('lost'), tone: 'neutral', onPress: () => onSelectTab('lost') },
    { key: 'junk', label: stageLabel(lang, 'junk'), count: n('junk'), tone: 'neutral', onPress: () => onSelectTab('junk') },
    { key: 'overdue', label: t(lang, 'tabOverdue'), count: n('overdue'), tone: n('overdue') > 0 ? 'critical' : 'neutral', onPress: () => onSelectTab('overdue') },
    { key: 'due_today', label: t(lang, 'tabDue'), count: n('due_today'), tone: 'primary', onPress: () => onSelectTab('due_today') },
    { key: 'rotation', label: t(lang, 'tabRotation'), count: n('rotation'), tone: n('rotation') > 0 ? 'critical' : 'neutral', onPress: () => onSelectTab('rotation') },
    { key: 'no_answer', label: t(lang, 'tabNoAnswer'), count: n('no_answer'), tone: n('no_answer') > 0 ? 'warn' : 'neutral', onPress: () => onSelectTab('no_answer') },
    { key: 'after_viewing', label: t(lang, 'tabAfterViewing'), count: n('after_viewing'), tone: n('after_viewing') > 0 ? 'warn' : 'neutral', onPress: () => onSelectTab('after_viewing') },
    { key: 'coldCalls', label: t(lang, 'coldCalls'), tone: 'primary', onPress: onOpenColdCalls },
    ...(rights.owners ? [{ key: 'owners', label: t(lang, 'owners'), tone: 'neutral' as const, onPress: onOpenOwners }] : []),
  ];

  const toneColors = (tone: CockpitTone, hasCount: boolean) => {
    if (tone === 'critical' && hasCount) return { bg: `${colors.danger}18`, border: colors.danger, num: colors.danger };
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

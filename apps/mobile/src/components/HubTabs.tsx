import React, { useRef } from 'react';
import { PressableScale } from './PressableScale';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { AppText as Text } from './AppText';
import { spacing, typeScale, useTheme } from '../theme';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { CoachMark } from './CoachMark';
import { useSelectionHighlight } from './SelectionHighlight';

export interface HubTabItem<T extends string> {
  id: T;
  label: string;
  count?: number | string;
  testID?: string;
}

interface HubTabsProps<T extends string> {
  tabs: readonly HubTabItem<T>[];
  active: T;
  onSelect: (tab: T) => void;
  testID?: string;
}

// Place calls third among visible tabs, including when Pipeline is hidden.
export function orderLeadTabs<T extends { id: string }>(tabs: readonly T[]): readonly T[] {
  const calls = tabs.find(tab => tab.id === 'coldcalls' || tab.id === 'coldCalls');
  if (!calls || tabs[2] === calls) return tabs;
  const ordered = tabs.filter(tab => tab !== calls);
  ordered.splice(2, 0, calls);
  return ordered;
}

/**
 * Section tabs for a hub or a long screen. Not a filter: no outline, text with a green underline on the open tab.
 * Filters are <FilterChip>; actions are <Button>.
 */
export function HubTabs<T extends string>({ tabs, active, onSelect, testID }: HubTabsProps<T>) {
  const { colors, fills } = useTheme();
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const { measure, highlight } = useSelectionHighlight(active, fills.action, 2, 0, 'hub-tab-underline');
  // The sliding underline sits along the bottom of the measured tab, inset like the still one.
  const underlineOf = (id: T) => ({ nativeEvent: { layout: { x, y, width, height } } }: LayoutChangeEvent) =>
    measure(id)({ nativeEvent: { layout: { x: x + spacing.xs, y: y + height - UNDERLINE, width: width - 2 * spacing.xs, height: UNDERLINE } } } as LayoutChangeEvent);

  return (
    <View ref={box} collapsable={false} style={[styles.box, { backgroundColor: colors.bg, borderBottomColor: colors.border }]} testID={testID}>
      <CoachMark id="hubTabs" targetRef={box} text={t(currentLang(), 'coachTabs')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {highlight}
        {tabs.map((tab) => {
          const selected = tab.id === active;
          return (
            <PressableScale soft
              key={tab.id}
              testID={tab.testID ?? `hub-tab-${tab.id}`}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onSelect(tab.id)}
              onLayout={underlineOf(tab.id)}
              style={styles.tab}
            >
              {/* A tab name stays on one line: Android otherwise drops the last word of some Arabic names to a hidden second line. */}
              <Text numberOfLines={1} ellipsizeMode="clip" style={[styles.label, { color: selected ? colors.primaryInk : colors.muted }]}>{tab.label.replace(/ /g, '\u00A0')}</Text>
              {tab.count !== undefined ? (
                <Text testID={`hub-tab-count-${tab.id}`} style={[styles.count, { color: selected ? colors.primaryInk : colors.muted }]}>
                  ({tab.count})
                </Text>
              ) : null}
              <View style={[styles.underline, selected && !highlight ? fills.action : null]} />
            </PressableScale>
          );
        })}
      </ScrollView>
    </View>
  );
}

const UNDERLINE = 3;

const styles = StyleSheet.create({
  box: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  row: {
    paddingHorizontal: spacing.md,
    alignItems: 'stretch',
    gap: spacing.lg,
  },
  tab: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  label: {
    paddingHorizontal: 4,
    fontSize: typeScale.bodySm.fontSize,
    fontWeight: '700',
  },
  count: {
    fontSize: typeScale.caption.fontSize,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  // The open tab's underline; closed tabs keep the bar empty so the row height does not change.
  underline: {
    position: 'absolute',
    start: spacing.xs,
    end: spacing.xs,
    bottom: 0,
    height: UNDERLINE,
    borderRadius: 2,
  },
});

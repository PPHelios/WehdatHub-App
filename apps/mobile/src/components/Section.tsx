import React, { createContext, useContext, useState } from 'react';
import { Expandable } from './Expandable';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { Chevron } from './Icon';
import { currentLang } from '../auth';
import { radius, spacing, typeScale, useTheme } from '../theme';

const Grouped = createContext(false);

/** One card whose Sections are its rows, with a thin line between them: a long page reads as a short list. */
export function SectionGroup({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Grouped.Provider value>
      <View testID={testID} style={[styles.box, styles.group, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <View style={styles.rows}>{children}</View>
      </View>
    </Grouped.Provider>
  );
}

/**
 * A collapsible part of a long page: the title is always visible, the body opens on tap. `value` is a short answer shown beside the
 * title (text, or a Pill). Pass `open` and `onToggle` when something else on the page opens it too.
 */
export function Section({ title, value, testID, startOpen = false, open: openProp, onToggle, children }: {
  title: string; value?: React.ReactNode; testID?: string; startOpen?: boolean; open?: boolean; onToggle?: (open: boolean) => void; children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const grouped = useContext(Grouped);
  const [own, setOwn] = useState(startOpen);
  const open = openProp ?? own;
  const toggle = () => { setOwn(!open); onToggle?.(!open); };
  return (
    <View style={[grouped ? styles.row : styles.box, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={toggle}
        style={({ pressed }) => [styles.head, { backgroundColor: pressed ? colors.primarySoft : grouped ? colors.card : colors.cardSubtle }]}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {typeof value === 'string' ? <Text variant="bodySm" numberOfLines={1} style={[styles.value, { color: colors.muted }]}>{value}</Text> : value}
        <Chevron rtl={currentLang() === 'ar'} color={colors.muted} expanded={open} />
      </Pressable>
      {/* A Section inside a row is a card again. */}
      <Expandable open={open}><Grouped.Provider value={false}><View style={[styles.body, grouped && styles.rowBody]}>{children}</View></Grouped.Provider></Expandable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.sm, overflow: 'hidden' },
  group: { borderRadius: radius.card },
  // The first row's line hides behind the card's own edge.
  rows: { marginTop: -StyleSheet.hairlineWidth },
  row: { borderTopWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, padding: spacing.md, minHeight: 52 },
  title: { flex: 1, fontSize: typeScale.body.fontSize, fontWeight: '700' },
  value: { maxWidth: '55%' },
  body: { padding: spacing.lg, gap: spacing.md },
  rowBody: { paddingTop: spacing.xs, paddingHorizontal: spacing.md },
});

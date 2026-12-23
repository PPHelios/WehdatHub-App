import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useKeyboardVisible } from './KeyboardLift';
import { MAX_WIDTH } from '../layout';
import { elevation, spacing, useTheme } from '../theme';

/** The page's main actions, always at the bottom and in equal widths. It steps aside while the person types. */
export function ActionDock({ children, testID }: { children: React.ReactNode; testID?: string }) {
  const { colors } = useTheme();
  const typing = useKeyboardVisible();
  const items = React.Children.toArray(children);
  if (typing || !items.length) return null;
  return (
    <View testID={testID} style={[styles.dock, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
      <View style={styles.row}>{items.map((child, i) => <View key={i} style={styles.item}>{child}</View>)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { ...elevation.md, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, alignItems: 'center' },
  row: { width: '100%', maxWidth: MAX_WIDTH, flexDirection: 'row', gap: spacing.sm },
  item: { flex: 1 },
});

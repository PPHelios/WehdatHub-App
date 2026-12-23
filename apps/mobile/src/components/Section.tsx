import React, { useState } from 'react';
import { Expandable } from './Expandable';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { Chevron } from './Icon';
import { currentLang } from '../auth';
import { radius, spacing, typeScale, useTheme } from '../theme';

/** A collapsible part of a long page: the title is always visible, the body opens on tap. */
export function Section({ title, testID, startOpen = false, children }: { title: string; testID?: string; startOpen?: boolean; children: React.ReactNode }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(startOpen);
  return (
    <View style={[styles.box, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Pressable testID={testID} accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [styles.head, { backgroundColor: pressed ? colors.primarySoft : colors.cardSubtle }]}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <Chevron rtl={currentLang() === 'ar'} color={colors.muted} expanded={open} />
      </Pressable>
      <Expandable open={open}><View style={styles.body}>{children}</View></Expandable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.sm, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, minHeight: 48 },
  title: { flex: 1, fontSize: typeScale.body.fontSize, fontWeight: '700' },
  body: { padding: spacing.lg, gap: spacing.md },
});

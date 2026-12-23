import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { spacing, typeScale, useTheme } from '../theme';
import { sx } from '../sharedStyles';

/** One message in place of the whole app: a title, a line under it and what to do. */
export function MessageScreen({ title, hint, testID, children }: { title: string; hint: string; testID: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]} testID={testID}>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[{ color: colors.muted }, sx.textAlignCenter]}>{hint}</Text>
      <View style={styles.action}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  title: { fontSize: typeScale.title.fontSize, fontWeight: '800', textAlign: 'center' },
  action: { alignSelf: 'stretch' },
});

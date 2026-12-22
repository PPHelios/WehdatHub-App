import React from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';

interface Props {
  label: string;
  value?: string | number | null;
  testID?: string;
}

/** Clean label + value row for detail and review screens. */
export function InfoRow({ label, value, testID }: Props) {
  const { colors } = useTheme();
  const display = value === null || value === undefined || value === '' ? '—' : String(value);
  return (
    <View style={styles.row}>
      <Text variant="bodySm" style={[styles.label, { color: colors.muted }]}>{label}</Text>
      <View style={styles.value}>
        <Text testID={testID} variant="body" style={{ color: colors.text }}>{display}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  label: { maxWidth: '100%' },
  value: { flexGrow: 1, flexBasis: '52%', alignItems: 'flex-end' },
});

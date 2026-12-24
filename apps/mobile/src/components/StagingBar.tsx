import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from './AppText';
import { currentLang, useAuth } from '../auth';
import { isStaging } from '../config';
import { t } from '../i18n';
import { switchServer } from '../switchServer';
import { spacing, useTheme } from '../theme';

/** The coloured bar of the staging server, signed in or not, with the way back. */
export function StagingBar({ onMain }: { onMain: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  useAuth((s) => s.status); // a server change passes through 'loading', which draws this again
  if (!isStaging()) return null;
  return (
    <Pressable testID="staging-bar" accessibilityRole="button" onPress={() => { void switchServer(false, onMain); }} style={[styles.bar, { backgroundColor: colors.warnSoft, borderColor: colors.warnInk, paddingBottom: insets.bottom || spacing.xs }]}>
      <Text variant="caption" weight="bold" style={[styles.text, { color: colors.warnInk }]}>{t(currentLang(), 'stagingBar')}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { borderTopWidth: 2, paddingTop: spacing.xs, paddingHorizontal: spacing.md },
  text: { textAlign: 'center' },
});

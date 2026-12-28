import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { enter } from '../motion';
import { leaveSample, useInSample } from '../sample';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';

/** On every page of the sample office: what this is, and the way back. With `topInset` it also takes the space under the status bar, so the page below doesn't add it again. */
export function SampleFrame({ topInset, children }: { topInset: boolean; children: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const on = useInSample();
  const lang = currentLang();
  // The same tree inside and outside the sample, so opening it doesn't remount the page under the person.
  return (
    <>
      {on ? (
        <Animated.View entering={enter()} testID="sample-bar" accessibilityRole="summary" style={[styles.bar, { backgroundColor: colors.badSoft, borderBottomColor: colors.danger, paddingTop: topInset ? insets.top : 0 }]}>
          <View style={styles.row}>
            <Text variant="bodySm" weight="bold" style={[styles.text, { color: colors.badInk }]}>{t(lang, 'sampleBar')}</Text>
            <Button testID="sample-leave" size="sm" variant="critical" label={t(lang, 'sampleLeave')} onPress={leaveSample} />
          </View>
        </Animated.View>
      ) : null}
      <SafeAreaInsetsContext.Provider value={on && topInset ? { ...insets, top: 0 } : insets}>{children}</SafeAreaInsetsContext.Provider>
    </>
  );
}

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, minHeight: 44 },
  text: { flex: 1 },
});

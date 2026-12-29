import React from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet, View } from 'react-native';
import type { Lang } from '@wehdathub/shared';
import { t } from '../i18n';
import { commandExamples } from '../leadCommand';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';

/** "Lead commands": what to type or say. With `onPick`, tapping one puts it in the box (nothing is sent). */
export function CommandExamples({ lang, name, onPick }: { lang: Lang; name?: string; onPick?: (text: string) => void }) {
  const { colors } = useTheme();
  return (
    <View testID="command-examples" style={styles.box}>
      <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'slaCommands')}</Text>
      {commandExamples(lang, name).map((example) => onPick
        ? <PressableScale soft key={example} accessibilityRole="button" onPress={() => onPick(example)} style={styles.tap}><Text style={{ color: colors.primaryInk }}>{example}</Text></PressableScale>
        : <Text key={example} style={{ color: colors.text }}>{example}</Text>)}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: spacing.xs }, tap: { minHeight: 44, justifyContent: 'center' } });

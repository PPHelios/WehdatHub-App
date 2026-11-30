import React from 'react';
import { StyleSheet } from 'react-native';
import { currentLang } from '../auth';
import { copy, type CopyKind } from '../clipboard';
import { t, type StringKey } from '../i18n';
import { useTheme } from '../theme';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';

/** A quiet 44 pt copy icon that sits beside a main button or a value. `label` overrides the spoken name («انسخ …»). */
export function CopyButton({ text, kind, label, testID }: { text: string; kind: CopyKind; label?: string; testID?: string }) {
  const { colors } = useTheme();
  return (
    <PressableScale haptic={false} testID={testID} accessibilityRole="button" accessibilityLabel={label ?? t(currentLang(), `cp_${kind}` as StringKey)} hitSlop={4} style={styles.button} onPress={() => { copy(text, kind); }}>
      <Icon name="copy" color={colors.primaryInk} size={20} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});

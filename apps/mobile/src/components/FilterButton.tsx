import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { Sheet } from './Sheet';

/** The one button beside a list's search box that holds its filters, with how many are on. */
export function FilterButton({ count, onPress, testID }: { count: number; onPress: () => void; testID?: string }) {
  const { colors, fills } = useTheme();
  const on = count > 0;
  return (
    <PressableScale soft testID={testID} accessibilityRole="button" accessibilityLabel={on ? `${t(currentLang(), 'filters')} (${count})` : t(currentLang(), 'filters')} accessibilityState={{ selected: on }} onPress={onPress}
      style={[styles.button, { backgroundColor: colors.card, borderColor: on ? colors.primary : colors.fieldBorder }, on && fills.action]}>
      <Icon name="funnel" size={20} color={on ? colors.onPrimary : colors.primaryInk} />
      {on ? <Text variant="caption" weight="bold" style={{ color: colors.onPrimary }}>{count}</Text> : null}
    </PressableScale>
  );
}

/** The filters themselves, in a sheet over the list. The list follows each choice; the button only closes. */
export function FilterSheet({ visible, onClose, onClear, children, testID }: { visible: boolean; onClose: () => void; /** Given while a filter is on. */ onClear?: () => void; children: React.ReactNode; testID?: string }) {
  const lang = currentLang();
  return (
    <Sheet visible={visible} onClose={onClose} title={t(lang, 'filters')} testID={testID}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      <View style={styles.actions}>
        {onClear ? <View style={styles.action}><Button testID="f-clear" variant="secondary" label={t(lang, 'clearFilters')} onPress={onClear} /></View> : null}
        <View style={styles.action}><Button testID="f-show" label={t(lang, 'showResults')} onPress={onClose} /></View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 48, minHeight: 48, flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.md },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: spacing.md },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
});

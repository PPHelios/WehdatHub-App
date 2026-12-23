import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AR_LOCALE } from '@wehdathub/shared';
import { currentLang } from '../auth';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Chevron, Icon, type IconName } from './Icon';

export function HomeRow({ title, detail, value, icon, featured, subtle, urgent, onPress, expanded, chevron = true, testID, number, children }: {
  /** Shown in the round mark instead of an icon, for an ordered list. */
  number?: number;
  title: string; detail?: string | null; value?: string; icon?: IconName; featured?: boolean; subtle?: boolean; urgent?: boolean;
  onPress?: () => void; expanded?: boolean; chevron?: boolean; testID?: string; children?: React.ReactNode;
}) {
  const { colors, fills } = useTheme();
  const ink = featured ? colors.onPrimary : colors.text;
  // The featured card is always the green gradient, so its text is light in both modes.
  const detailInk = featured ? 'rgba(255,255,255,0.86)' : colors.muted;
  const content = <>
    {icon ? <View style={[styles.icon, { backgroundColor: featured ? 'rgba(255,255,255,0.125)' : colors.primarySoft }]}>
      <Icon name={icon} size={18} color={featured ? colors.onPrimary : colors.primaryInk} />
    </View> : number ? <View style={[styles.icon, { backgroundColor: urgent ? colors.badSoft : colors.primarySoft }]}>
      <Text weight="bold" style={{ color: urgent ? colors.danger : colors.primaryInk }}>{number.toLocaleString(currentLang() === 'ar' ? AR_LOCALE : 'en-GB')}</Text>
    </View> : null}
    <View style={styles.copy}>
      <Text style={[styles.title, subtle && styles.titleSubtle, { color: ink }]}>{title}</Text>
      {detail ? <Text style={{ color: detailInk }}>{detail}</Text> : null}
    </View>
    {value ? <Text style={[styles.value, { color: featured ? colors.onPrimary : urgent ? colors.danger : colors.primaryInk }]}>{value}</Text> : null}
    {onPress && chevron ? <Chevron rtl={currentLang() === 'ar'} expanded={expanded} color={detailInk} /> : null}
  </>;
  return (
    <View style={[styles.card, { borderColor: featured ? colors.primary : colors.border, backgroundColor: subtle ? colors.cardSubtle : colors.card }, featured && fills.action]}>
      {onPress
        ? <Pressable testID={testID} accessibilityRole="button" accessibilityState={expanded === undefined ? undefined : { expanded }}
            onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>{content}</Pressable>
        : <View testID={testID} style={styles.row}>{content}</View>}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, padding: spacing.md },
  pressed: { opacity: 0.75 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: typeScale.body.fontSize, fontWeight: '700' },
  titleSubtle: { fontWeight: '600' },
  value: { fontSize: typeScale.heading.fontSize, fontWeight: '800', fontVariant: ['tabular-nums'] },
  actions: { paddingHorizontal: spacing.md, paddingBottom: spacing.md },
});

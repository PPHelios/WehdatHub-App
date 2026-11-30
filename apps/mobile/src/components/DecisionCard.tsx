import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { enter } from '../motion';
import { radius, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { sx } from '../sharedStyles';

export type DecisionUrgency = 'high' | 'medium' | 'low';
interface Action { label: string; onPress: () => void; testID?: string }

/** Highlight standalone numbers in a card description so the count stands out without repeating a badge. */
function HighlightedCopy({ text, baseColor, accentColor }: { text: string; baseColor: string; accentColor: string }) {
  const parts = text.split(/(\d+)/g);
  return (
    <Text variant="bodySm" style={{ color: baseColor }}>
      {parts.map((part, i) => (/^\d+$/.test(part)
        ? <Text key={i} variant="bodySm" weight="bold" style={{ color: accentColor, fontVariant: ['tabular-nums'] }}>{part}</Text>
        : part))}
    </Text>
  );
}

/** One thing that needs a decision: urgency dot + label, optional age, title, one-line why, and inline quick actions. Whole card is tappable. */
export function DecisionCard({ testID, urgency, label, value, title, why, icon, primary, secondary, extra, index = 0 }: {
  testID: string; urgency: DecisionUrgency; label: string; value?: string; title: string; why?: string; icon: IconName;
  primary: Action; secondary?: Action; extra?: React.ReactNode; index?: number;
}) {
  const { colors } = useTheme();
  const dot = urgency === 'high' ? colors.danger : urgency === 'medium' ? colors.warn : colors.muted;
  const numColor = urgency === 'high' ? colors.badInk : urgency === 'medium' ? colors.warnInk : colors.primaryInk;
  const button = (a: Action, main: boolean) => (
    <PressableScale testID={a.testID} onPress={a.onPress} accessibilityLabel={`${a.label}: ${title}`}
      style={[styles.btn, main ? { backgroundColor: colors.primary } : [{ borderColor: colors.border }, sx.borderWidth1]]}>
      <Text variant="bodySm" weight="bold" style={{ color: main ? colors.onPrimary : colors.primaryInk }}>{a.label}</Text>
    </PressableScale>
  );
  if (urgency === 'low') {
    return (
      <Animated.View entering={enter(index)}>
        <Card variant="elevated" testID={primary.testID ?? testID} onPress={primary.onPress} style={styles.compact}>
          <View style={[styles.tile, { backgroundColor: colors.primarySoft }]}><Icon name={icon} size={18} color={colors.primaryInk} /></View>
          <View style={styles.copy}>
            <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{title}</Text>
            {why ? <HighlightedCopy text={why} baseColor={colors.muted} accentColor={numColor} /> : null}
          </View>
          {value ? <Text variant="caption" weight="bold" style={{ color: colors.muted }}>{value}</Text> : null}
        </Card>
      </Animated.View>
    );
  }
  return (
    <Animated.View entering={enter(index)}>
      <Card variant="elevated" testID={primary.testID ?? testID} onPress={primary.onPress} style={styles.card}>
        <View style={styles.meta}>
          <View style={[styles.iconBadge, { backgroundColor: urgency === 'high' ? colors.badSoft : colors.warnSoft }]}>
            <Icon name={icon} size={14} color={numColor} />
          </View>
          <View style={[styles.dot, { backgroundColor: dot }]} />
          <Text variant="caption" weight="bold" style={[styles.label, { color: colors.muted }]}>{label}</Text>
          {value ? <Text variant="caption" weight="bold" style={{ color: numColor, fontVariant: ['tabular-nums'] }}>{value}</Text> : null}
        </View>
        <Text variant="body" weight="bold" style={{ color: colors.text }}>{title}</Text>
        {why ? <HighlightedCopy text={why} baseColor={colors.muted} accentColor={numColor} /> : null}
        {secondary || extra ? (
          <View style={styles.actions}>
            {secondary ? button(secondary, false) : null}
            {extra}
          </View>
        ) : null}
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs },
  compact: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  tile: { width: 36, height: 36, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  iconBadge: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 7, height: 7, borderRadius: 4 },
  label: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  btn: { minHeight: 38, paddingHorizontal: spacing.md, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});

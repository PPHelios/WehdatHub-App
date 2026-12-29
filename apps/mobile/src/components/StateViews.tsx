import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useBusy } from '../busy';
import { enter } from '../motion';
import { AppText as Text } from './AppText';
import { spacing, typeScale, useTheme } from '../theme';
import { Button } from './Button';
import { SkeletonCard, SkeletonLines, SkeletonPerson, SkeletonRow } from './Skeleton';
import { Icon } from './Icon';
import type { IconName } from './Icon';

/** The shape of what is coming: units or files with a picture (rows), a page with a big picture (cards), people and messages (people), plain text (lines). */
type LoadingShape = 'rows' | 'cards' | 'people' | 'lines';
const SHAPES: Record<LoadingShape, { Item: () => React.ReactElement; count: number }> = {
  rows: { Item: SkeletonRow, count: 3 }, cards: { Item: SkeletonCard, count: 3 }, people: { Item: SkeletonPerson, count: 6 }, lines: { Item: SkeletonLines, count: 1 },
};

function Placeholders({ kind }: { kind: LoadingShape }) {
  const { Item, count } = SHAPES[kind];
  return (
    <View style={styles.blocks}>
      {Array.from({ length: count }, (_, i) => i).map((i) => <View key={i} testID="loading-placeholder" importantForAccessibility={i ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={i > 0}><Item /></View>)}
    </View>
  );
}

export function Loading({ label, kind = 'spinner' }: { label?: string; kind?: 'spinner' | LoadingShape }) {
  const { colors } = useTheme();
  const { busy } = useBusy();
  return (
    <View style={kind === 'spinner' ? styles.center : kind === 'lines' ? styles.inline : styles.top} accessibilityLiveRegion="polite">
      {kind !== 'spinner' ? <Placeholders kind={kind} /> : null}
      {kind === 'spinner' && !busy ? <ActivityIndicator color={colors.spinner} size="large" /> : null}
      {label ? <Text style={[styles.text, { color: colors.muted }]}>{label}</Text> : null}
    </View>
  );
}

/** Every failure shows what happened and a way forward (Retry and, where it helps, a second action). */
export function ErrorView({ message, retryLabel, onRetry, altLabel, onAlt }: { message: string; retryLabel: string; onRetry: () => void | Promise<unknown>; altLabel?: string; onAlt?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.center}>
      <Text style={[styles.text, { color: colors.danger }]}>{message}</Text>
      <View style={styles.actions}>
        <Button label={retryLabel} onPress={onRetry} />
        {altLabel && onAlt ? <Button label={altLabel} onPress={onAlt} variant="secondary" /> : null}
      </View>
    </View>
  );
}

/** An empty list always has an icon, and an action when the user has a next step. */
export function EmptyView({ title, hint, actionLabel, onAction, actionVariant = 'secondary', icon, secondaryAction }: { title: string; hint?: string; actionLabel?: string; onAction?: () => void; actionVariant?: 'primary' | 'secondary'; icon: IconName; secondaryAction?: { label: string; onPress: () => void } }) {
  const { colors } = useTheme();
  const hasAction = Boolean(actionLabel && onAction);
  return (
    <Animated.View entering={enter()} style={styles.center}>
      <View testID="empty-icon" style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}><Icon name={icon} color={colors.primaryInk} size={28} /></View>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      {hint ? <Text style={[styles.text, { color: colors.muted }]}>{hint}</Text> : null}
      {hasAction || secondaryAction ? (
        <View style={styles.actions}>
          {hasAction && actionLabel && onAction ? <Button testID="empty-action" label={actionLabel} onPress={onAction} variant={actionVariant} /> : null}
          {secondaryAction ? <Button label={secondaryAction.label} onPress={secondaryAction.onPress} variant="quiet" /> : null}
        </View>
      ) : null}
    </Animated.View>
  );
}

/** The empty side of a list with its item beside it, before anything is picked. */
export function PickHint({ icon, text }: { icon: IconName; text: string }) {
  const { colors } = useTheme();
  return (
    <View testID="pick-hint" style={styles.center}>
      <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}><Icon name={icon} color={colors.primaryInk} size={28} /></View>
      <Text style={[styles.text, { color: colors.muted }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  // Placeholders start where the real content will, so nothing jumps when it arrives.
  top: { flex: 1, padding: spacing.lg, gap: spacing.md },
  inline: { alignSelf: 'stretch' },
  title: { fontSize: typeScale.heading.fontSize, fontWeight: '700', textAlign: 'center' },
  text: { fontSize: typeScale.body.fontSize, textAlign: 'center' },
  iconCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  blocks: { alignSelf: 'stretch', gap: spacing.md },
  actions: { alignSelf: 'center', width: '100%', maxWidth: 420, gap: spacing.sm, marginTop: spacing.sm },
});

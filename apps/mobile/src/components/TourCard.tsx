import React, { useEffect, useMemo } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StackActions } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { track } from '../analytics';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { enter, exit } from '../motion';
import { navigationRef, type RootStackParams } from '../navigation';
import { meOptions } from '../queries';
import { leaveSample, useInSample } from '../sample';
import { spacing, useTheme } from '../theme';
import { sideEdges, usePair } from '../layout';
import { OPEN } from '../targets';
import { useTour } from '../tour';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Card } from './Card';
import { useKeyboardVisible } from './KeyboardLift';
import { useToastStore } from './Toast';

/** Opens the step's page, with Home behind it. Right after the office opens the pages are still being drawn, so it waits for them. */
function show(target: string): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const go = (tries: number) => {
    if (!navigationRef.isReady()) {
      if (tries > 0) timer = setTimeout(() => go(tries - 1), 150);
      return;
    }
    if ((navigationRef.getRootState()?.routes.length ?? 0) > 1) navigationRef.dispatch(StackActions.popToTop());
    OPEN[target](navigationRef as unknown as NativeStackNavigationProp<RootStackParams>);
  };
  timer = setTimeout(() => go(20), 0);
  return () => clearTimeout(timer);
}

/** The tour of the sample office: a small card above the bottom bar. The page behind it stays usable. */
export function TourCard() {
  const inSample = useInSample();
  const index = useTour((s) => s.index);
  const tour = useQuery(meOptions(inSample)).data?.tour;
  const steps = useMemo(() => (tour ?? []).filter((s) => OPEN[s.target]), [tour]);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const edges = sideEdges(insets);
  const keyboard = useKeyboardVisible();
  const pair = usePair(); // with two panes it stands at the far side, clear of the menu and the list
  const at = inSample && index !== null && steps.length ? Math.min(index, steps.length - 1) : null;
  const step = at === null ? null : steps[at];
  const stepId = step?.id;
  const target = step?.target;
  const title = step?.title;

  useEffect(() => (target ? show(target) : undefined), [stepId, target]);
  useEffect(() => {
    if (at === null || !title) return;
    AccessibilityInfo.announceForAccessibility?.(title);
    track('tour_step', { step: at + 1 });
  }, [at, title]);
  // A message shown meanwhile stands above the card, not behind it.
  const visible = step !== null && !keyboard;
  useEffect(() => {
    if (!visible) useToastStore.setState({ lift: 0 });
    return () => useToastStore.setState({ lift: 0 });
  }, [visible]);

  if (at === null || !step || keyboard) return null;
  const lang = currentLang();
  const last = at === steps.length - 1;
  const count = t(lang, 'tourCount').replace('{n}', String(at + 1)).replace('{total}', String(steps.length));
  const done = (leave: boolean) => {
    track('tour_done');
    useTour.getState().stop();
    if (leave) leaveSample();
  };
  return (
    <Animated.View entering={enter()} exiting={exit} pointerEvents="box-none" accessibilityViewIsModal={false} style={[styles.wrap, { bottom: insets.bottom + 88, start: spacing.lg + edges.start, end: spacing.lg + edges.end }, pair && styles.far]}
      onLayout={(e) => useToastStore.setState({ lift: e.nativeEvent.layout.height + spacing.sm })}>
      <Card variant="elevated" testID="tour-card" style={styles.card}>
        <View style={styles.head} accessible accessibilityLabel={count}>
          <Text variant="caption" weight="bold" style={{ color: colors.muted }}>{count}</Text>
          <View style={styles.dots}>
            {steps.map((s, i) => <View key={s.id} style={[styles.dot, i === at && styles.dotOn, { backgroundColor: i === at ? colors.primary : colors.border }]} />)}
          </View>
        </View>
        <Animated.View key={step.id} entering={enter()} accessibilityLiveRegion="polite">
          <Text variant="heading" style={{ color: colors.text }}>{step.title}</Text>
          <Text variant="body" style={{ color: colors.muted }}>{step.text}</Text>
        </Animated.View>
        <Button testID="tour-next" size="sm" label={t(lang, last ? 'tourStartMine' : 'tourNext')} onPress={() => (last ? done(true) : useTour.getState().next())} />
        <View style={styles.quiet}>
          {at > 0 ? <Button testID="tour-back" size="sm" variant="quiet" label={t(lang, 'tourBack')} onPress={() => useTour.getState().back()} /> : <View />}
          {last
            ? <Button testID="tour-keep" size="sm" variant="quiet" label={t(lang, 'tourKeepLooking')} onPress={() => done(false)} />
            : <Button testID="tour-skip" size="sm" variant="quiet" label={t(lang, 'tourSkip')} onPress={() => useTour.getState().stop()} />}
        </View>
      </Card>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', alignItems: 'center' },
  far: { alignItems: 'flex-end' },
  card: { width: '100%', maxWidth: 520, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 16 },
  quiet: { flexDirection: 'row', justifyContent: 'space-between' },
});

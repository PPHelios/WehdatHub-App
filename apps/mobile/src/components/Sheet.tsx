import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { usePhoneInsets } from '../offline';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { useKeyboardLift } from './KeyboardLift';
import { ToastHost } from './Toast';
import { DURATION, SPRING } from '../motion';
import { MAX_WIDTH, sideEdges } from '../layout';
import { elevation, spacing, useTheme } from '../theme';

const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 800;
/** The page behind stays visible, dimmed. */
const DIM = 0.5;

/** Shared bottom sheet: fading backdrop, spring-up panel, drag down to dismiss, Android back and backdrop tap close it. Reduced motion: fade only. */
let open = 0;
/** True while any sheet is up. */
export const sheetOpen = () => open > 0;

export function Sheet({ visible, onClose, title, children, testID, locked = false }: { visible: boolean; onClose: () => void; title?: string; children?: React.ReactNode; testID?: string; /** Something is being saved: it cannot be dragged or tapped away until that ends. */ locked?: boolean }) {
  const { colors } = useTheme();
  const insets = usePhoneInsets();
  const edges = sideEdges(insets);
  const { height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const kb = useKeyboardLift();
  const [mounted, setMounted] = useState(visible);
  const y = useSharedValue(reduce ? 0 : height);
  const fade = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      fade.value = withTiming(1, { duration: DURATION.base });
      y.value = reduce ? 0 : withSpring(0, SPRING);
      return undefined;
    }
    fade.value = withTiming(0, { duration: DURATION.fast });
    if (!reduce) y.value = withTiming(height, { duration: DURATION.base });
    const id = setTimeout(() => setMounted(false), DURATION.base);
    return () => clearTimeout(id);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps -- shared values are stable; only `visible` starts a transition

  useEffect(() => {
    if (!visible) return undefined;
    open += 1;
    return () => { open -= 1; };
  }, [visible]);

  const close = () => { if (!locked) onClose(); };
  const pan = Gesture.Pan()
    .enabled(!locked)
    .onUpdate((e) => { y.value = Math.max(0, e.translationY); })
    .onEnd((e) => {
      if (e.translationY > DISMISS_DISTANCE || e.velocityY > DISMISS_VELOCITY) runOnJS(close)();
      else y.value = withSpring(0, SPRING);
    });

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: reduce ? fade.value : 1 }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: fade.value * DIM }));

  if (!mounted && !visible) return null;
  return (
    <Modal transparent statusBarTranslucent visible animationType="none" onRequestClose={close}>
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]}>
          <Pressable testID={testID ? `${testID}-backdrop` : 'sheet-backdrop'} accessibilityRole="button" accessibilityLabel={title ?? 'Close'} style={styles.fill} onPress={close} />
        </Animated.View>
        <View style={[styles.bottom, { paddingBottom: kb.lift }]} onLayout={kb.onLayout} pointerEvents="box-none">
            <Animated.View testID={testID} style={[styles.panel, { paddingStart: spacing.lg + edges.start, paddingEnd: spacing.lg + edges.end }, { backgroundColor: colors.bg, borderColor: colors.border, paddingBottom: insets.bottom + spacing.lg }, panelStyle]}>
              <GestureDetector gesture={pan}>
                <View collapsable={false} style={styles.header}>
                  <View style={[styles.handle, { backgroundColor: colors.border }]} />
                  {title ? <Text variant="heading" style={{ color: colors.text }}>{title}</Text> : null}
                </View>
              </GestureDetector>
              {children}
            </Animated.View>
        </View>
        {/* The app's own toast sits under this modal, so a sheet shows its own. */}
        <ToastHost />
      </GestureHandlerRootView>
    </Modal>
  );
}

/** What a ChoiceSheet shows: a title, an optional line, and the buttons (a cancel button is added). */
export type ChoiceAsk = { title: string; body?: string; actions: { label: string; onPress: () => void | Promise<unknown>; variant?: 'primary' | 'secondary' | 'danger'; testID?: string; render?: (press: () => void | Promise<unknown>) => React.ReactNode }[] };

const askKey = (a: ChoiceAsk | null) => (a ? [a.title, a.body, ...a.actions.map((x) => x.testID ?? x.label)].join('|') : '');

/** Confirm sheet that replaces Alert.alert: each action runs, then the sheet closes (after an async one finishes), unless the action put another ask in its place. */
export function ChoiceSheet({ ask, onClose, cancelLabel, testID = 'choice-sheet', home }: { home?: boolean; ask: ChoiceAsk | null; onClose: () => void; cancelLabel: string; testID?: string }) {
  const { colors } = useTheme();
  const last = React.useRef(ask);
  if (ask) last.current = ask;
  const shown = ask ?? last.current;
  // Closed from an effect so that an ask the action has just set is seen first.
  const [done, setDone] = React.useState<{ key: string } | null>(null);
  React.useEffect(() => {
    if (done && done.key === askKey(ask)) onClose();
  // Only a finished press may close; a later ask or onClose must not.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  return (
    <Sheet visible={Boolean(ask)} onClose={onClose} title={shown?.title} testID={testID}>
      {shown?.body ? <Text variant="bodySm" style={{ color: colors.muted }}>{shown.body}</Text> : null}
      {/* Scrolls when the list is longer than the panel (a big team). */}
      <ScrollView style={styles.actions} contentContainerStyle={styles.actionList}>
        {shown?.actions.map((a, i) => {
          const press = () => {
            const key = askKey(shown);
            const close = () => setDone({ key });
            const out = a.onPress();
            if (out && typeof (out as Promise<unknown>).then === 'function') return Promise.resolve(out).finally(close);
            close();
            return undefined;
          };
          return a.render
            ? <React.Fragment key={a.testID ?? i}>{a.render(press)}</React.Fragment>
            : <Button home={home} key={a.testID ?? i} testID={a.testID ?? `${testID}-action-${i}`} variant={a.variant ?? 'secondary'} label={a.label} onPress={press} />;
        })}
      </ScrollView>
      <Button home={home} testID={`${testID}-cancel`} variant="quiet" label={cancelLabel} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  actions: { flexGrow: 0, flexShrink: 1 },
  actionList: { gap: spacing.md },
  backdrop: { backgroundColor: elevation.lg.shadowColor, opacity: 0 },
  bottom: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  header: { gap: spacing.md },
  // A readable width in the middle on a tablet; the whole width on a phone.
  panel: { maxHeight: '92%', width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: spacing.xl, borderTopRightRadius: spacing.xl, paddingTop: spacing.sm, gap: spacing.md },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: spacing.xs },
});

import React, { useEffect } from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from 'react-native-reanimated';
import HapticFeedback from 'react-native-haptic-feedback';
import { AppText as Text } from './AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { sideEdges } from '../layout';
import { DURATION } from '../motion';
import { radius, spacing, useTheme } from '../theme';

/**
 * The app's one message style for a result or an error, the same as the website's toast (web/static/app.js): a short line
 * above the bottom bar, where the person's thumb and eyes already are, not at the top of the screen. An error stays 6 s,
 * a result 4 s; a tap closes it. Pop-up alerts are kept for "are you sure?" questions only.
 */
type ToastAction = { label: string; onPress: () => void };
type ToastState = { text: string | null; bad: boolean; n: number; action?: ToastAction; /** Room taken by a card above the bottom bar, so the message stands above it. */ lift: number };
export const useToastStore = create<ToastState>(() => ({ text: null, bad: false, n: 0, lift: 0 }));

/** Shows `text` as the toast; `bad` for an error, `action` for one button beside it (Undo). Callable from anywhere. */
export function toast(text: string, bad = false, action?: ToastAction): void {
  const t = String(text || '').trim();
  if (!t) return;
  useToastStore.setState((s) => ({ text: t, bad, action, n: s.n + 1 }));
}

/**
 * An action's error: shown in the toast (where the person is looking) and returned, so the screen can also keep it next to
 * the form it belongs to: setError(toastError(errorText(e, lang))).
 */
export function toastError<T extends string | null | undefined>(text: T): T {
  if (text) toast(text, true);
  return text;
}

export function ToastHost() {
  const { colors, elev, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const edges = sideEdges(insets);
  const { text, bad, n, action, lift } = useToastStore();
  useEffect(() => {
    if (!text) return undefined;
    try { HapticFeedback.trigger('impactLight', { enableVibrateFallback: false }); } catch { /* haptics are optional */ }
    const id = setTimeout(() => useToastStore.setState({ text: null }), bad || action ? 6000 : 4000);
    return () => clearTimeout(id);
  }, [text, bad, n, action]);
  if (!text) return null;
  return (
    <Animated.View
      key={n}
      entering={FadeInDown.duration(DURATION.base).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(DURATION.fast).reduceMotion(ReduceMotion.System)}
      style={[styles.box, elev('lg'), { bottom: insets.bottom + 88 + lift, start: spacing.lg + edges.start, end: spacing.lg + edges.end, backgroundColor: bad ? colors.danger : scheme === 'dark' ? colors.cardSubtle : colors.text, borderColor: bad ? colors.danger : colors.border, borderWidth: scheme === 'dark' && !bad ? 1 : 0 }]}
    >
      <PressableScale soft testID="toast" accessibilityRole="alert" accessibilityLabel={text.replace(/\s*✓\s*/g, ' ').trim()} accessibilityLiveRegion="polite" onPress={() => useToastStore.setState({ text: null })} style={styles.press}>
        <Text style={{ color: bad ? colors.onDanger : scheme === 'dark' ? colors.text : colors.bg, fontWeight: '600', textAlign: 'center' }}>{text}</Text>
      </PressableScale>
      {action ? (
        <PressableScale soft testID="toast-action" accessibilityRole="button" onPress={() => { useToastStore.setState({ text: null }); action.onPress(); }} style={styles.press}>
          <Text style={{ color: bad ? colors.onDanger : scheme === 'dark' ? colors.text : colors.bg, fontWeight: '700', textAlign: 'center', textDecorationLine: 'underline' }}>{action.label}</Text>
        </PressableScale>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', borderRadius: radius.md },
  press: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
});

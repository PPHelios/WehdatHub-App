import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { PressableScale } from './PressableScale';
import { Icon, type IconName } from './Icon';
import { useBusy } from '../busy';
import { MAX_WIDTH } from '../layout';
import { buttonHeight, buttonRadius, radius, spacing, typeScale, useTheme } from '../theme';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'whatsapp' | 'warn' | 'critical' | 'tonal' | 'raised';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface Props {
  label: string;
  onPress: () => void | Promise<unknown>;
  loading?: boolean;
  disabled?: boolean;
  variant?: ButtonVariant;
  /** sm 44, md 48 (default), lg 56. */
  size?: ButtonSize;
  testID?: string;
  /** 0 to 1: a fill that moves across the button while a long action runs. */
  progress?: number;
  /** A line icon before the label (in place of an emoji in the text). */
  icon?: IconName;
  /** Set on a button that opens and closes something under it. */
  expanded?: boolean;
  /** Compact Home actions keep the same hit area with less visual weight. */
  home?: boolean;
  /** The icon above a small label, for three actions side by side (ActionDock). */
  stacked?: boolean;
  /** Share width and match sibling height inside a row. */
  fill?: boolean;
}

/** Every button shows a spinner while its action runs and ignores taps until it ends (no double submits). */
export function Button({ label, onPress, loading = false, disabled = false, variant = 'primary', size = 'md', testID, progress, icon, expanded, home, stacked, fill: flexFill }: Props) {
  const { colors, elev, fills } = useTheme();
  const busy = useRef(false);
  const alive = useRef(true);
  const [running, setRunning] = useState(false);
  const [down, setDown] = useState(false); // held: the raised buttons lose their shadow, like the website's press
  useEffect(() => () => { alive.current = false; }, []);
  const { busy: anyBusy, begin } = useBusy();
  const spin = loading || running;
  // A button whose screen passes `loading` also locks the rest of the screen while it is loading.
  useEffect(() => (loading ? begin() : undefined), [loading, begin]);
  // Another call is running (not this one): this button cannot be pressed, and it does not spin.
  const blocked = spin || disabled || anyBusy;
  // Filled buttons (primary, danger) carry an "on" colour; secondary has an edge; quiet is a soft button.
  const filled = variant === 'primary' || variant === 'danger';
  const wa = variant === 'whatsapp';
  const fill = variant === 'danger' ? colors.danger : colors.primary;
  // Soft tones, no edge or shadow: green is an ordinary action, amber needs a follow-up, red is late or refuses.
  const soft = variant === 'warn' ? [colors.warnSoft, colors.warnInk] : variant === 'critical' ? [colors.badSoft, colors.badInk] : variant === 'tonal' ? [colors.primarySoft, colors.primaryInk] : null;
  const ink = soft ? soft[1] : wa ? colors.onWhatsapp : filled ? (variant === 'danger' ? colors.onDanger : colors.onPrimary) : variant === 'quiet' ? colors.primaryInk : colors.text;
  // Keep outlined actions distinct even when the fill matches the surrounding card.
  const outline = variant === 'tonal' || (home && variant === 'quiet') ? colors.primaryText
    : soft ? ink : variant === 'secondary' || variant === 'raised' ? colors.muted
    : variant === 'quiet' ? colors.primaryLine : wa ? colors.whatsapp : variant === 'primary' ? colors.primaryHi : fill;
  const handle = async () => {
    if (blocked || busy.current) return;
    busy.current = true;
    const end = begin();
    setRunning(true); // the spinner shows while any action that calls the server is running, even when the screen passes no `loading`
    try {
      await onPress();
    } finally {
      busy.current = false;
      end();
      if (alive.current) setRunning(false);
    }
  };
  return (
    <PressableScale
      haptic={!blocked}
      sink
      onPressIn={() => { if (!blocked) setDown(true); }}
      onPressOut={() => setDown(false)}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ busy: spin, disabled: blocked, ...(expanded === undefined ? null : { expanded }) }}
      disabled={blocked}
      onPress={handle}
      style={[
        styles.base,
        (variant === 'primary' || variant === 'raised' || wa) && !down ? elev('sm') : null,
        { minHeight: buttonHeight[size], backgroundColor: soft ? soft[0] : wa ? colors.whatsapp : filled ? fill : variant === 'secondary' ? colors.cardSubtle : variant === 'raised' ? colors.card : variant === 'quiet' ? colors.primarySoft : 'transparent', borderColor: outline, opacity: blocked ? 0.6 : 1 },
        variant === 'primary' && !home && fills.action,
        home && styles.home,
        stacked && styles.stacked,
        flexFill && styles.flex,
        home && variant === 'secondary' && { backgroundColor: colors.card },
      ]}
    >
      {progress !== undefined ? <View testID="button-progress" pointerEvents="none" style={[styles.fill, { width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`, backgroundColor: filled ? ink : colors.primary }]} /> : null}
      {spin && progress === undefined ? <ActivityIndicator testID="button-spinner" color={filled ? ink : colors.spinner} /> : null}
      {icon && !spin ? <Icon name={icon} color={ink} size={size === 'sm' ? 16 : 18} /> : null}
      <Text numberOfLines={stacked ? 1 : undefined} style={[styles.label, home && !filled && styles.secondaryLabel, { color: ink, fontSize: stacked ? typeScale.caption.fontSize : size === 'sm' ? 14 : 16, lineHeight: Math.ceil((stacked ? typeScale.caption.fontSize : size === 'sm' ? 14 : 16) * 1.5) }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { maxWidth: MAX_WIDTH, overflow: 'hidden', borderRadius: buttonRadius, borderWidth: 1, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  home: { borderRadius: radius.md, paddingHorizontal: spacing.sm, gap: spacing.xs },
  stacked: { flexDirection: 'column', minHeight: buttonHeight.lg, gap: 2, paddingHorizontal: spacing.xs },
  flex: { flex: 1 },
  secondaryLabel: { fontWeight: '400' },
  label: { flexShrink: 1, fontSize: typeScale.body.fontSize, fontWeight: '700', textAlign: 'center', paddingHorizontal: 2 },
  fill: { position: 'absolute', start: 0, top: 0, bottom: 0, opacity: 0.22 },
});

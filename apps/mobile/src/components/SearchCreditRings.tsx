import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useQuery } from '@tanstack/react-query';
import type { Lang, SearchCredits } from '@wehdathub/shared';
import { t } from '../i18n';
import { api } from '../api';
import { useAuth } from '../auth';
import { useRights } from '../rights';
import { SPRING } from '../motion';
import { useTheme } from '../theme';

const LANG_AR: Lang = 'ar';
const LANG_EN: Lang = 'en';
const STROKE = 7;
const GAP = 4;
/** Gap in points at each side where the two halves meet (or where a single ring ends). */
const SEAM = 8;
/** The ring sits outside the button: this far past each edge. */
const OUTSET = GAP + STROKE;
const DEFAULT_SIZE = 48 + 2 * OUTSET;
const FILL_MS = 900;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function useSearchCredits() {
  const broker = useAuth((state) => state.broker);
  return useQuery({ queryKey: ['search-credits', broker?.id, broker?.role], queryFn: () => api.searchCredits(), enabled: Boolean(broker?.id), staleTime: 60000 });
}

type CreditColors = { creditOk: string; warn: string; danger: string };

/** Credit health colour from the quota ratio: healthy (>40%), warning (15-40%), low (<15%). Pass the theme's colors. */
export function creditRatioColor(ratio: number, c: CreditColors): string {
  if (ratio <= 0.15) return c.danger;
  if (ratio <= 0.4) return c.warn;
  return c.creditOk;
}

type Meter = NonNullable<SearchCredits['personal']>;

/** Share of the quota left, 0 to 1. No limit means unlimited: a full ring. */
function ratioOf(m: Meter | null | undefined): number {
  if (!m) return 0;
  if (m.limit === null) return 1;
  return m.limit && m.remaining !== null ? Math.max(0, Math.min(1, m.remaining / m.limit)) : 0;
}

/**
 * One arc of the ring, drawn as a dash along the circle's path. The path starts at 3 o'clock and runs clockwise, so
 * `start` and `len` are distances along it. The filled part grows from `start`, or from the far end when `fromEnd`.
 * Fills from 0 to `ratio` once the ring has landed.
 */
function Arc({ size, start, len, rotation, ratio, fromEnd = false, color, track, reduced }: { size: number; start: number; len: number; rotation: number; ratio: number; fromEnd?: boolean; color: string; track: string; reduced: boolean }) {
  const r = (size - STROKE) / 2;
  const c = size / 2;
  const circ = Math.PI * 2 * r;
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) p.value = withDelay(250, withTiming(1, { duration: FILL_MS, easing: Easing.out(Easing.cubic) }));
  }, [reduced, p]);
  const props = useAnimatedProps(() => {
    const filled = len * ratio * p.value;
    const from = fromEnd ? start + len - filled : start;
    return { strokeDasharray: `${filled} ${circ}`, strokeDashoffset: -from };
  });
  const common = { cx: c, cy: c, r, fill: 'none', strokeWidth: STROKE, strokeLinecap: 'round', rotation, originX: c, originY: c } as const;
  return (
    <>
      <Circle {...common} stroke={track} strokeDasharray={[len, circ]} strokeDashoffset={-start} />
      {ratio > 0 ? <AnimatedCircle {...common} stroke={color} animatedProps={props} /> : null}
    </>
  );
}

/**
 * Credits ring around the voice button. Everyone sees one full ring for their own credits, starting at 12 o'clock.
 * A manager or owner who also has an agency meter sees two halves with a gap at each side: the top half is their own
 * credits, the bottom half the agency total. The rights are checked here, not only the data.
 */
export function SearchCreditRings({ data, loading = false, error = false, ar = false }: { data?: SearchCredits | null; loading?: boolean; error?: boolean; ar?: boolean }) {
  const { colors } = useTheme();
  const rights = useRights();
  const reduced = useReducedMotion();
  const [size, setSize] = useState(DEFAULT_SIZE);
  const neutral = loading || error || !data;
  const personalMeter = data?.personal;
  const agencyMeter = data?.agency;
  const split = !neutral && Boolean(personalMeter && agencyMeter) && (rights.manager || rights.agencyOwner);
  const circ = Math.PI * (size - STROKE);
  const fullLen = circ - SEAM;
  const halfLen = circ / 2 - SEAM;

  // On mount the ring starts 10px out toward the top-end corner, larger and invisible, then springs in.
  const land = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) land.value = withSpring(1, SPRING);
  }, [reduced, land]);
  const landStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, land.value * 2),
    transform: [{ translateX: 10 * (1 - land.value) }, { translateY: -10 * (1 - land.value) }, { scale: 1 + 0.25 * (1 - land.value) }],
  }));

  const lang: Lang = ar ? LANG_AR : LANG_EN;
  let accessibilityLabel: string;
  if (loading) {
    accessibilityLabel = t(lang, 'scLoading');
  } else if (error || !personalMeter) {
    accessibilityLabel = t(lang, 'scUnavailable');
  } else if (personalMeter.limit === null) {
    accessibilityLabel = t(lang, 'scUnlimited');
  } else {
    const pText = ar
      ? `رصيد البحث ${personalMeter.remaining ?? 0} من ${personalMeter.limit}`
      : `Personal search credits: ${personalMeter.remaining ?? 0} of ${personalMeter.limit} remaining`;
    const aText = agencyMeter && agencyMeter.limit !== null
      ? (ar ? ` · رصيد الشركة ${agencyMeter.remaining ?? 0} من ${agencyMeter.limit}` : ` · Agency credits: ${agencyMeter.remaining ?? 0} of ${agencyMeter.limit}`)
      : '';
    accessibilityLabel = `${pText}${aText}`;
  }

  return (
    <Animated.View
      testID="search-credit-rings"
      pointerEvents="none"
      style={[styles.wrap, landStyle]}
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setSize(e.nativeEvent.layout.width || DEFAULT_SIZE)}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {split ? (
          <>
            {/* Top half: own credits, filled from the left end (9 o'clock). */}
            <Arc size={size} start={circ / 2 + SEAM / 2} len={halfLen} rotation={0} ratio={ratioOf(personalMeter)} color={creditRatioColor(ratioOf(personalMeter), colors)} track={colors.border} reduced={reduced} />
            {/* Bottom half: agency total, filled from the left end too, so it runs back from 9 o'clock. */}
            <Arc size={size} start={SEAM / 2} len={halfLen} fromEnd rotation={0} ratio={ratioOf(agencyMeter)} color={creditRatioColor(ratioOf(agencyMeter), colors)} track={colors.border} reduced={reduced} />
          </>
        ) : (
          <Arc size={size} start={0} len={fullLen} rotation={-90} ratio={neutral ? 0 : ratioOf(personalMeter)} color={creditRatioColor(ratioOf(personalMeter), colors)} track={colors.border} reduced={reduced} />
        )}
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: -OUTSET,
    left: -OUTSET,
    right: -OUTSET,
    bottom: -OUTSET,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

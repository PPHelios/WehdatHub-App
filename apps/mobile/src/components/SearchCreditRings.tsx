import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import { useQuery } from '@tanstack/react-query';
import type { Lang, SearchCredits } from '@wehdathub/shared';
import { t } from '../i18n';
import { api } from '../api';
import { useAuth } from '../auth';
import { useRights } from '../rights';
import { useTheme } from '../theme';

const LANG_AR: Lang = 'ar';
const LANG_EN: Lang = 'en';
const STROKE = 3;
const GAP = 3.5;
/** Gap in points at each side where the two halves meet in split mode. */
const SEAM = 8;
/** The ring sits outside the button: this far past each edge. */
const OUTSET = GAP + STROKE;
const DEFAULT_SIZE = 48 + 2 * OUTSET;
const FILL_MS = 750;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedG = Animated.createAnimatedComponent(G);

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
 * Clean 3px hairline arc with smooth entry/update sweep and a gentle opacity pulse when low (<= 15%).
 * Zero shadows, halos, ticks, or sheen.
 */
function HairlineArc({
  size,
  start,
  len,
  rotation,
  ratio,
  fromEnd = false,
  closed = false,
  color,
  trackColor,
  reduced,
}: {
  size: number;
  start: number;
  len: number;
  rotation: number;
  ratio: number;
  fromEnd?: boolean;
  closed?: boolean;
  color: string;
  trackColor: string;
  reduced: boolean;
}) {
  const r = (size - STROKE) / 2;
  const c = size / 2;
  const circ = Math.PI * 2 * r;
  const animatedRatio = useSharedValue(reduced ? ratio : 0);
  const pulseOpacity = useSharedValue(1);

  useEffect(() => {
    animatedRatio.value = reduced ? ratio : withTiming(ratio, { duration: FILL_MS, easing: Easing.out(Easing.cubic) });
  }, [ratio, reduced, animatedRatio]);

  useEffect(() => {
    if (!reduced && ratio > 0 && ratio <= 0.15) {
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0.48, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 1000, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      );
      return;
    }
    pulseOpacity.value = withTiming(1, { duration: 200 });
  }, [ratio, reduced, pulseOpacity]);

  const arcProps = useAnimatedProps(() => {
    const filled = (closed ? circ + 0.5 : len) * animatedRatio.value;
    const from = fromEnd ? start + len - filled : start;
    return {
      strokeDasharray: `${Math.max(0, filled)} ${circ}`,
      strokeDashoffset: -from,
      strokeOpacity: filled <= 0.05 ? 0 : pulseOpacity.value,
    };
  });

  const base = { cx: c, cy: c, r, fill: 'none' as const, strokeWidth: STROKE, strokeLinecap: 'round' as const, rotation, originX: c, originY: c };
  const trackDash: [number, number] = closed ? [circ, 0] : [len, circ];

  return (
    <>
      <Circle {...base} stroke={trackColor} strokeDasharray={trackDash} strokeDashoffset={-start} />
      <AnimatedCircle {...base} stroke={color} animatedProps={arcProps} />
    </>
  );
}

/** Sleek rotating 3px hairline arc shown while credit balances are loading. */
function LoadingRing({ size, color, trackColor, reduced }: { size: number; color: string; trackColor: string; reduced: boolean }) {
  const r = (size - STROKE) / 2;
  const c = size / 2;
  const circ = Math.PI * 2 * r;
  const spin = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      spin.value = 0;
      return;
    }
    spin.value = withRepeat(withTiming(360, { duration: 1000, easing: Easing.linear }), -1, false);
  }, [reduced, spin]);

  const spinProps = useAnimatedProps(() => ({ rotation: spin.value }));

  return (
    <>
      <Circle cx={c} cy={c} r={r} fill="none" stroke={trackColor} strokeWidth={STROKE} />
      <AnimatedG originX={c} originY={c} animatedProps={spinProps}>
        <Circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={[circ * 0.28, circ]} />
      </AnimatedG>
    </>
  );
}

/**
 * Credits ring around the voice/search button — Clean Hairline (3px).
 * Single-ring mode starts at 12 o'clock and sweeps clockwise.
 * A manager or owner who also has an agency meter sees two halves separated at 9 and 3 o'clock:
 * top half is personal credits, bottom half is the agency total.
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

  const pRatio = neutral ? 0 : ratioOf(personalMeter);
  const aRatio = ratioOf(agencyMeter);
  const pColor = creditRatioColor(pRatio, colors);
  const aColor = creditRatioColor(aRatio, colors);
  const closedFull = !split && !neutral && pRatio >= 1;

  const r = (size - STROKE) / 2;
  const c = size / 2;
  const circ = Math.PI * 2 * r;
  const halfLen = circ / 2 - SEAM;

  const lang: Lang = ar ? LANG_AR : LANG_EN;
  let accessibilityLabel: string;
  if (loading) {
    accessibilityLabel = t(lang, 'scLoading');
  } else if (error || !personalMeter) {
    accessibilityLabel = t(lang, 'scUnavailable');
  } else if (personalMeter.limit === null) {
    accessibilityLabel = t(lang, 'scUnlimited');
  } else {
    const pText = t(lang, 'iB_scPersonal').replace('{remaining}', String(personalMeter.remaining ?? 0)).replace('{limit}', String(personalMeter.limit));
    const aText = agencyMeter && agencyMeter.limit !== null
      ? t(lang, 'iB_scAgency').replace('{remaining}', String(agencyMeter.remaining ?? 0)).replace('{limit}', String(agencyMeter.limit))
      : '';
    accessibilityLabel = `${pText}${aText}`;
  }

  return (
    <View
      testID="search-credit-rings"
      pointerEvents="none"
      style={styles.wrap}
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setSize(e.nativeEvent.layout.width || DEFAULT_SIZE)}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {loading ? (
          <LoadingRing size={size} color={colors.creditOk} trackColor={colors.border} reduced={reduced} />
        ) : neutral ? (
          <Circle cx={c} cy={c} r={r} fill="none" stroke={colors.border} strokeWidth={STROKE} />
        ) : split ? (
          <>
            {/* Top half: personal credits, growing clockwise from the left (9 o'clock). */}
            <HairlineArc
              size={size}
              start={circ / 2 + SEAM / 2}
              len={halfLen}
              rotation={0}
              ratio={pRatio}
              color={pColor}
              trackColor={colors.border}
              reduced={reduced}
            />
            {/* Bottom half: agency total, growing clockwise from the right (3 o'clock). */}
            <HairlineArc
              size={size}
              start={SEAM / 2}
              len={halfLen}
              rotation={0}
              ratio={aRatio}
              color={aColor}
              trackColor={colors.border}
              reduced={reduced}
            />
          </>
        ) : (
          /* Single ring starts at 12 o'clock and sweeps clockwise. */
          <HairlineArc
            size={size}
            start={0}
            len={circ}
            rotation={-90}
            ratio={pRatio}
            closed={closedFull}
            color={pColor}
            trackColor={colors.border}
            reduced={reduced}
          />
        )}
      </Svg>
    </View>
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

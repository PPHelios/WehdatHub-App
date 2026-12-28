import React, { useEffect, useId, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Mask, Rect, Stop } from 'react-native-svg';
import { useQuery } from '@tanstack/react-query';
import type { Lang, SearchCredits } from '@wehdathub/shared';
import { t } from '../i18n';
import { api } from '../api';
import { useAuth } from '../auth';
import { useRights } from '../rights';
import { SPRING } from '../motion';
import { useTheme, withAlpha } from '../theme';

const LANG_AR: Lang = 'ar';
const LANG_EN: Lang = 'en';
const STROKE = 7;
const GAP = 4;
/** Gap in points at each side where the two halves meet (or where a single partial ring ends). */
const SEAM = 9;
/** The ring sits outside the button: this far past each edge. */
const OUTSET = GAP + STROKE;
const DEFAULT_SIZE = 48 + 2 * OUTSET;
const FILL_MS = 900;
const TICK_COUNT = 24;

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

type Level = 'ok' | 'warn' | 'low';

function levelForRatio(ratio: number): Level {
  if (ratio <= 0.15) return 'low';
  if (ratio <= 0.4) return 'warn';
  return 'ok';
}

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

/** Multi-stop jewel palette aligned to the active theme mode. */
function ringStops(level: Level, dark: boolean): { stops: [string, string, string]; glow: string } {
  if (dark) {
    if (level === 'low') return { stops: ['#b91c1c', '#ef4444', '#fca5a5'], glow: '#ef4444' };
    if (level === 'warn') return { stops: ['#d97706', '#f59e0b', '#fcd34d'], glow: '#f59e0b' };
    return { stops: ['#10b981', '#34d399', '#6ee7b7'], glow: '#34d399' };
  }
  if (level === 'low') return { stops: ['#7f1d1d', '#b91c1c', '#e87166'], glow: '#dc2626' };
  if (level === 'warn') return { stops: ['#92400e', '#c2610c', '#f59e0b'], glow: '#f59e0b' };
  return { stops: ['#0a5c4b', '#0f766e', '#14b8a6'], glow: '#14b8a6' };
}

/**
 * One luminous glass arc drawn as a dash along the circle's path, with a recessed groove track,
 * soft layered ambient halo (one-shot swell that settles quietly), and an inner specular highlight.
 */
function GlassArc({
  size,
  start,
  len,
  rotation,
  ratio,
  fromEnd = false,
  closed = false,
  strokeId,
  trackId,
  glowColor,
  reduced,
}: {
  size: number;
  start: number;
  len: number;
  rotation: number;
  ratio: number;
  fromEnd?: boolean;
  closed?: boolean;
  strokeId: string;
  trackId: string;
  glowColor: string;
  reduced: boolean;
}) {
  const r = (size - STROKE - 2) / 2;
  const c = size / 2;
  const circ = Math.PI * 2 * r;
  const fillProgress = useSharedValue(reduced ? 1 : 0);
  const haloOpacity = useSharedValue(reduced ? 0.26 : 0);

  useEffect(() => {
    if (reduced) {
      fillProgress.value = 1;
      haloOpacity.value = 0.26;
      return;
    }
    fillProgress.value = withDelay(180, withTiming(1, { duration: FILL_MS, easing: Easing.out(Easing.cubic) }));
    // Halo swells once during the initial fill, then settles quietly to a subtle resting glow.
    haloOpacity.value = withDelay(
      120,
      withSequence(
        withTiming(0.62, { duration: 580, easing: Easing.out(Easing.cubic) }),
        withTiming(0.26, { duration: 860, easing: Easing.inOut(Easing.cubic) }),
      ),
    );
  }, [reduced, fillProgress, haloOpacity]);

  const arcProps = useAnimatedProps(() => {
    const filled = (closed ? circ + 0.5 : len) * ratio * fillProgress.value;
    const from = fromEnd ? start + len - filled : start;
    return { strokeDasharray: `${filled} ${circ}`, strokeDashoffset: -from };
  });

  const haloProps = useAnimatedProps(() => {
    const filled = (closed ? circ + 0.5 : len) * ratio * fillProgress.value;
    const from = fromEnd ? start + len - filled : start;
    return {
      strokeDasharray: `${filled} ${circ}`,
      strokeDashoffset: -from,
      strokeOpacity: haloOpacity.value,
    };
  });

  const highlightProps = useAnimatedProps(() => {
    const filled = closed
      ? (circ + 0.5) * ratio * fillProgress.value
      : Math.max(0, len * ratio * fillProgress.value - 3);
    const from = fromEnd ? start + len - filled - 1 : start + (closed ? 0 : 1.5);
    return { strokeDasharray: `${filled} ${circ}`, strokeDashoffset: -from };
  });

  const base = { cx: c, cy: c, r, fill: 'none' as const, strokeLinecap: 'round' as const, rotation, originX: c, originY: c };
  const trackDash: [number, number] = closed ? [circ, 0] : [len, circ];

  return (
    <>
      {/* Recessed groove track */}
      <Circle {...base} stroke={`url(#${trackId})`} strokeWidth={STROKE + 2} strokeDasharray={trackDash} strokeDashoffset={-start} />
      {ratio > 0 ? (
        <>
          {/* Soft layered ambient halo (one-shot bloom) */}
          <AnimatedCircle {...base} stroke={glowColor} strokeWidth={STROKE + 5} animatedProps={haloProps} />
          <AnimatedCircle {...base} stroke={glowColor} strokeWidth={STROKE + 2.5} animatedProps={haloProps} />
          {/* Main multi-stop jewel gradient arc */}
          <AnimatedCircle {...base} stroke={`url(#${strokeId})`} strokeWidth={STROKE} animatedProps={arcProps} />
          {/* Glossy inner specular highlight */}
          <AnimatedCircle {...base} stroke="rgba(255,255,255,0.46)" strokeWidth={1.25} animatedProps={highlightProps} />
        </>
      ) : null}
    </>
  );
}

/**
 * Credits ring around the voice/search button — Luminous Glass Halo + Dial.
 * Single-ring mode starts from the left side (9 o'clock) and closes seamlessly at 100%.
 * A manager or owner who also has an agency meter sees two halves separated at 9 and 3 o'clock:
 * top half is personal credits, bottom half is the agency total.
 */
export function SearchCreditRings({ data, loading = false, error = false, ar = false }: { data?: SearchCredits | null; loading?: boolean; error?: boolean; ar?: boolean }) {
  const { scheme, colors } = useTheme();
  const dark = scheme === 'dark';
  const rights = useRights();
  const reduced = useReducedMotion();
  const uid = useId().replace(/:/g, '');
  const [size, setSize] = useState(DEFAULT_SIZE);

  const neutral = loading || error || !data;
  const personalMeter = data?.personal;
  const agencyMeter = data?.agency;
  const split = !neutral && Boolean(personalMeter && agencyMeter) && (rights.manager || rights.agencyOwner);

  const pRatio = neutral ? 0 : ratioOf(personalMeter);
  const aRatio = ratioOf(agencyMeter);
  const pPalette = ringStops(levelForRatio(pRatio), dark);
  const aPalette = ringStops(levelForRatio(aRatio), dark);
  const closedFull = !split && !neutral && pRatio >= 1;

  const r = (size - STROKE - 2) / 2;
  const c = size / 2;
  const circ = Math.PI * 2 * r;
  const fullLen = closedFull ? circ : circ - SEAM;
  const halfLen = circ / 2 - SEAM;

  // On mount the ring springs gently into place.
  const land = useSharedValue(reduced ? 1 : 0);
  // One-shot glossy sheen glides across the arc once after initial fill, then hides.
  const sheenDeg = useSharedValue(reduced ? 180 : -180);
  const sheenOpacity = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      land.value = 1;
      sheenOpacity.value = 0;
      return;
    }
    land.value = withSpring(1, SPRING);
    sheenDeg.value = withDelay(420, withTiming(180, { duration: 1100, easing: Easing.inOut(Easing.cubic) }));
    sheenOpacity.value = withDelay(
      420,
      withSequence(
        withTiming(0.86, { duration: 220, easing: Easing.out(Easing.cubic) }),
        withTiming(0.55, { duration: 640, easing: Easing.linear }),
        withTiming(0, { duration: 240, easing: Easing.in(Easing.cubic) }),
      ),
    );
  }, [reduced, land, sheenDeg, sheenOpacity]);

  const landStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, land.value * 2),
    transform: [
      { translateX: 8 * (1 - land.value) },
      { translateY: -8 * (1 - land.value) },
      { scale: 1 + 0.2 * (1 - land.value) },
    ],
  }));

  const sheenProps = useAnimatedProps(() => ({
    rotation: sheenDeg.value,
    opacity: sheenOpacity.value,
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
    const pText = t(lang, 'iB_scPersonal').replace('{remaining}', String(personalMeter.remaining ?? 0)).replace('{limit}', String(personalMeter.limit));
    const aText = agencyMeter && agencyMeter.limit !== null
      ? t(lang, 'iB_scAgency').replace('{remaining}', String(agencyMeter.remaining ?? 0)).replace('{limit}', String(agencyMeter.limit))
      : '';
    accessibilityLabel = `${pText}${aText}`;
  }

  const trackStart = dark ? '#0b100e' : '#bfcfc8';
  const trackEnd = dark ? '#26342e' : '#e8efec';
  const rimColor = dark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.92)';
  const tickColor = withAlpha(dark ? colors.logoGold : colors.primaryInk, dark ? 0.28 : 0.26);

  const trackId = `${uid}-trk`;
  const pGradId = `${uid}-pg`;
  const aGradId = `${uid}-ag`;
  const sheenId = `${uid}-sh`;
  const maskId = `${uid}-mk`;

  return (
    <Animated.View
      testID="search-credit-rings"
      pointerEvents="none"
      style={[styles.wrap, landStyle]}
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setSize(e.nativeEvent.layout.width || DEFAULT_SIZE)}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Defs>
          <LinearGradient id={trackId} x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor={trackStart} />
            <Stop offset="100%" stopColor={trackEnd} />
          </LinearGradient>
          <LinearGradient id={pGradId} x1="0%" y1="50%" x2="100%" y2="50%">
            <Stop offset="0%" stopColor={pPalette.stops[0]} />
            <Stop offset="48%" stopColor={pPalette.stops[1]} />
            <Stop offset="100%" stopColor={pPalette.stops[2]} />
          </LinearGradient>
          <LinearGradient id={aGradId} x1="0%" y1="100%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor={aPalette.stops[0]} />
            <Stop offset="50%" stopColor={aPalette.stops[1]} />
            <Stop offset="100%" stopColor={aPalette.stops[2]} />
          </LinearGradient>
          <LinearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
            <Stop offset="50%" stopColor="#ffffff" stopOpacity="0.95" />
            <Stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </LinearGradient>
          <Mask id={maskId}>
            <Rect width={size} height={size} fill="black" />
            {split ? (
              <>
                <Circle cx={c} cy={c} r={r} fill="none" stroke="white" strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={[halfLen * pRatio, circ]} strokeDashoffset={-(circ / 2 + SEAM / 2)} />
                <Circle cx={c} cy={c} r={r} fill="none" stroke="white" strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={[halfLen * aRatio, circ]} strokeDashoffset={-(SEAM / 2 + halfLen - halfLen * aRatio)} />
              </>
            ) : (
              <Circle
                cx={c}
                cy={c}
                r={r}
                fill="none"
                stroke="white"
                strokeWidth={STROKE}
                strokeLinecap="round"
                rotation={180}
                originX={c}
                originY={c}
                strokeDasharray={[closedFull ? circ + 0.5 : fullLen * pRatio, circ]}
              />
            )}
          </Mask>
        </Defs>

        {/* Subtle outer rim highlight & watch-dial ticks aligned to 9, 12, 3, 6 o'clock */}
        <Circle cx={c} cy={c} r={r + STROKE / 2 + 0.8} fill="none" stroke={rimColor} strokeWidth={0.9} />
        <G>
          {Array.from({ length: TICK_COUNT }, (_, i) => {
            const deg = 180 + (360 / TICK_COUNT) * i;
            const major = i % 6 === 0;
            const [x1, y1] = polar(c, c, r - STROKE / 2 - (major ? 2.6 : 2.1), deg);
            const [x2, y2] = polar(c, c, r - STROKE / 2 - 0.6, deg);
            return <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={tickColor} strokeWidth={major ? 1.2 : 0.75} strokeLinecap="round" />;
          })}
        </G>

        {split ? (
          <>
            {/* Top half: own credits, growing clockwise from the left (9 o'clock). */}
            <GlassArc
              size={size}
              start={circ / 2 + SEAM / 2}
              len={halfLen}
              rotation={0}
              ratio={pRatio}
              strokeId={pGradId}
              trackId={trackId}
              glowColor={pPalette.glow}
              reduced={reduced}
            />
            {/* Bottom half: agency total, growing counter-clockwise from the left (9 o'clock). */}
            <GlassArc
              size={size}
              start={SEAM / 2}
              len={halfLen}
              fromEnd
              rotation={0}
              ratio={aRatio}
              strokeId={aGradId}
              trackId={trackId}
              glowColor={aPalette.glow}
              reduced={reduced}
            />
          </>
        ) : (
          /* Single ring starts on the left side (9 o'clock) and closes seamlessly at 100%. */
          <GlassArc
            size={size}
            start={0}
            len={fullLen}
            rotation={180}
            ratio={pRatio}
            closed={closedFull}
            strokeId={pGradId}
            trackId={trackId}
            glowColor={pPalette.glow}
            reduced={reduced}
          />
        )}

        {/* One-shot glossy sheen gliding across the filled arc */}
        {!neutral && pRatio > 0 && !reduced ? (
          <G mask={`url(#${maskId})`}>
            <AnimatedG originX={c} originY={c} animatedProps={sheenProps}>
              <Circle cx={c} cy={c} r={r} fill="none" stroke={`url(#${sheenId})`} strokeWidth={STROKE + 1} strokeLinecap="round" strokeDasharray={[28, circ]} />
            </AnimatedG>
          </G>
        ) : null}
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

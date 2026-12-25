import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { COLORS } from '@wehdathub/shared';
import { currentLang, useAuth } from '../auth';
import { DURATION } from '../motion';
import { boxOf, findSpot, moveTo, useSplash, whenSmooth, type ViewRef } from '../splash';
import { spacing } from '../theme';
import { BARS, Mark, Word } from './Logo';

const MARK = 96;
/** Each bar's start: the outer bars first, the gold one last. */
const START = [0, 70, 260, 70, 0];
const RISE = 420;
const INTRO = 760;
const FLY = 420;
/** Nothing to land on and no page yet: a loading sign after this, and the app is shown as it is after GIVE_UP. */
const SLOW = 2000;
const GIVE_UP = 6000;
const out = Easing.out(Easing.cubic);

function Bar({ i, still, on }: { i: number; still: boolean; on: boolean }) {
  const up = useSharedValue(still ? 1 : 0);
  useEffect(() => { if (on && !still) up.value = withDelay(START[i], withTiming(1, { duration: RISE, easing: out })); }, [i, on, still, up]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: up.value }] }));
  return <Animated.View style={[styles.bar, style]}><Mark height={MARK} only={i} /></Animated.View>;
}

type Move = ReturnType<typeof moveTo>;
const useMove = (go: SharedValue<number>, to: Move | null) => useAnimatedStyle(() => {
  const p = to ? go.value : 0;
  return { transform: [{ translateX: (to?.x ?? 0) * p }, { translateY: (to?.y ?? 0) * p }, { scale: 1 + ((to?.scale ?? 1) - 1) * p }] };
});

/**
 * The opening animation: the bars rise, the name appears, then the logo moves to its real place on the first screen, measured on this
 * phone. With no logo there (a notification, the lock, the update page) or with reduced motion it only fades. The ground is the light
 * brand one in both themes, like the phone's own launch screen, because the logo's colours are fixed.
 */
export function Splash({ blocked, onSpotScreen }: { blocked: boolean; /** The page in front: true, one with a landing logo; false, another page; undefined, not known yet. */ onSpotScreen: () => boolean | undefined }) {
  const playing = useSplash((s) => s.playing);
  return playing ? <Playing blocked={blocked} onSpotScreen={onSpotScreen} /> : null;
}

function Playing({ blocked, onSpotScreen }: React.ComponentProps<typeof Splash>) {
  const window = useWindowDimensions();
  const still = useReducedMotion();
  const mark = useRef<ViewRef>(null);
  const word = useRef<ViewRef>(null);
  const [to, setTo] = useState<{ mark: Move; word: Move } | null>(null);
  const [slow, setSlow] = useState(false);
  // The bars start once the phone draws smoothly: started earlier, a slow phone would skip them.
  const [began, setBegan] = useState(0);
  // The name waits for the saved language, so it never shows in one language and changes to the other.
  const known = useAuth((s) => s.status !== 'loading');
  const name = useSharedValue(still ? 1 : 0);
  const go = useSharedValue(0);
  const ground = useSharedValue(1);
  const all = useSharedValue(1);
  const now = useRef({ blocked, onSpotScreen, window });
  const start = useRef(0);
  now.current = { blocked, onSpotScreen, window };

  useEffect(() => whenSmooth(() => { start.current = Date.now(); setBegan(start.current); }), []);
  useEffect(() => {
    if (began && known && !still) name.value = withDelay(Math.max(0, began + 460 - Date.now()), withTiming(1, { duration: 280, easing: out }));
  }, [began, known, name, still]);

  useEffect(() => {
    const born = Date.now();
    let leaving = false;
    let away = 0;
    let end: ReturnType<typeof setTimeout> | undefined;
    let stop: (() => void) | undefined;
    const finish = (ms: number) => { end = setTimeout(() => useSplash.setState({ playing: false }), ms); };
    const fade = () => { all.value = withTiming(0, { duration: DURATION.base }); finish(DURATION.base); };
    const look = async () => {
      const age = Date.now() - born;
      if (leaving || (age < GIVE_UP && (!start.current || Date.now() - start.current < INTRO))) return;
      leaving = true;
      const page = now.current.onSpotScreen();
      if (now.current.blocked || page === false || age > GIVE_UP) return fade();
      if (page) {
        const spot = await findSpot(now.current.window);
        if (spot && still) return fade();
        const [m, w] = spot ? await Promise.all([boxOf(mark), boxOf(word)]) : [];
        if (spot && m && w) {
          setTo({ mark: moveTo(m, spot.mark, 'height'), word: moveTo(w, spot.word, 'width') });
          stop = whenSmooth(() => {
            go.value = withTiming(1, { duration: FLY, easing: Easing.inOut(Easing.cubic) });
            ground.value = withDelay(FLY - DURATION.base, withTiming(0, { duration: DURATION.base }));
            finish(FLY + 40);
          });
          return undefined;
        }
        // The logo is not there: wait a moment in case the page is still being drawn, then fade.
        if (++away > 6) return fade();
      }
      if (age > SLOW) setSlow(true);
      leaving = false;
      return undefined;
    };
    const timer = setInterval(() => { void look(); }, 50);
    return () => { clearInterval(timer); stop?.(); if (end) clearTimeout(end); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- plays once; the changing values are read through `now`

  const markStyle = useMove(go, to?.mark ?? null);
  const wordStyle = useMove(go, to?.word ?? null);
  const nameStyle = useAnimatedStyle(() => ({ opacity: name.value, transform: [{ translateY: (1 - name.value) * 8 }] }));
  const groundStyle = useAnimatedStyle(() => ({ opacity: ground.value }));
  const allStyle = useAnimatedStyle(() => ({ opacity: all.value }));
  return (
    <Animated.View testID="splash" accessible accessibilityRole="image" accessibilityLabel="Wehdat Hub وحدات هب" style={[styles.fill, allStyle]}>
      <Animated.View style={[styles.fill, styles.ground, groundStyle]} />
      <Animated.View ref={mark} style={[styles.mark, markStyle]}>
        {BARS.map((_, i) => <Bar key={i} i={i} still={still} on={began > 0} />)}
      </Animated.View>
      <Animated.View style={wordStyle}>
        <Animated.View style={nameStyle}><View ref={word} collapsable={false}>{known ? <Word lang={currentLang()} fontSize={34} onLight /> : null}</View></Animated.View>
      </Animated.View>
      <View style={styles.wait}>{slow && !to ? <ActivityIndicator color={COLORS.light.brand} /> : null}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  ground: { backgroundColor: COLORS.light.bg },
  mark: { width: (MARK * 154) / 140, height: MARK },
  // The bars stand on the logo's own base line, a little above the bottom of its box.
  bar: { ...StyleSheet.absoluteFill, transformOrigin: '50% 96.4%' },
  wait: { position: 'absolute', bottom: '18%' },
});

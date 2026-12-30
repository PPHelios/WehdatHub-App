import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { COLORS } from '@wehdathub/shared';
import { currentLang, useAuth } from '../auth';
import { DURATION } from '../motion';
import { useSplash, whenSmooth } from '../splash';
import { spacing } from '../theme';
import { BARS, Mark, Word } from './Logo';

const MARK = 96;
/** Each bar's start: the outer bars first, the gold one last. */
const START = [0, 70, 260, 70, 0];
const RISE = 420;
const INTRO = 760;
/** No page yet: a loading sign after this, and the app is shown as it is after GIVE_UP. */
const SLOW = 2000;
const GIVE_UP = 6000;
const out = Easing.out(Easing.cubic);

function Bar({ i, still, on }: { i: number; still: boolean; on: boolean }) {
  const up = useSharedValue(still ? 1 : 0);
  useEffect(() => { if (on && !still) up.value = withDelay(START[i], withTiming(1, { duration: RISE, easing: out })); }, [i, on, still, up]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: up.value }] }));
  return <Animated.View style={[styles.bar, style]}><Mark height={MARK} only={i} /></Animated.View>;
}

/**
 * The opening animation: the bars rise, the name appears, then the splash fades out in place.
 * The ground is the light brand one in both themes, like the phone's own launch screen.
 */
export function Splash({ blocked, onSpotScreen }: { blocked: boolean; /** The page in front: true, one with a landing logo; false, another page; undefined, not known yet. */ onSpotScreen: () => boolean | undefined }) {
  const playing = useSplash((s) => s.playing);
  return playing ? <Playing blocked={blocked} onSpotScreen={onSpotScreen} /> : null;
}

function Playing({ blocked, onSpotScreen }: React.ComponentProps<typeof Splash>) {
  const still = useReducedMotion();
  const [slow, setSlow] = useState(false);
  // The bars start once the phone draws smoothly: started earlier, a slow phone would skip them.
  const [began, setBegan] = useState(0);
  // The name waits for the saved language, so it never shows in one language and changes to the other.
  const known = useAuth((s) => s.status !== 'loading');
  const name = useSharedValue(still ? 1 : 0);
  const all = useSharedValue(1);
  const now = useRef({ blocked, onSpotScreen });
  const start = useRef(0);
  now.current = { blocked, onSpotScreen };

  useEffect(() => whenSmooth(() => { start.current = Date.now(); setBegan(start.current); }), []);
  useEffect(() => {
    if (began && known && !still) name.value = withDelay(Math.max(0, began + 460 - Date.now()), withTiming(1, { duration: 280, easing: out }));
  }, [began, known, name, still]);

  useEffect(() => {
    const born = Date.now();
    let leaving = false;
    let end: ReturnType<typeof setTimeout> | undefined;
    const finish = (ms: number) => { end = setTimeout(() => useSplash.setState({ playing: false }), ms); };
    const fade = () => { all.value = withTiming(0, { duration: DURATION.base }); finish(DURATION.base); };
    const look = () => {
      const age = Date.now() - born;
      if (leaving || (age < GIVE_UP && (!start.current || Date.now() - start.current < INTRO))) return;
      const page = now.current.onSpotScreen();
      if (now.current.blocked || page !== undefined || age > GIVE_UP) {
        leaving = true;
        fade();
        return;
      }
      if (age > SLOW) setSlow(true);
    };
    const timer = setInterval(look, 50);
    return () => { clearInterval(timer); if (end) clearTimeout(end); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- plays once; the changing values are read through `now`

  const nameStyle = useAnimatedStyle(() => ({ opacity: name.value, transform: [{ translateY: (1 - name.value) * 8 }] }));
  const allStyle = useAnimatedStyle(() => ({ opacity: all.value }));
  return (
    <Animated.View testID="splash" accessible accessibilityRole="image" accessibilityLabel="Wehdat Hub وحدات هب" style={[styles.fill, styles.ground, allStyle]}>
      <View style={styles.mark}>
        {BARS.map((_, i) => <Bar key={i} i={i} still={still} on={began > 0} />)}
      </View>
      <Animated.View style={nameStyle}><View collapsable={false}>{known ? <Word lang={currentLang()} fontSize={34} onLight /> : null}</View></Animated.View>
      <View style={styles.wait}>{slow ? <ActivityIndicator color={COLORS.light.brand} /> : null}</View>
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

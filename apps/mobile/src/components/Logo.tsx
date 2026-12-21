import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { AppText as Text } from './AppText';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { COLORS, PALETTE } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { spacing } from '../theme';

/** The five-bar mark, the same in light and dark: mint bars (action-1 to action-2) and a gold centre bar, from the tokens. */
function Mark({ height }: { height: number }) {
  const g = PALETTE.light;
  return (
    <Svg width={(height * 154) / 140} height={height} viewBox="0 15 154 140" testID="logo-mark">
      <Defs>
        <LinearGradient id="wh-mark-green" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={g['action-1']} />
          <Stop offset="1" stopColor={g['action-2']} />
        </LinearGradient>
        <LinearGradient id="wh-mark-gold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={g['logo-gold-1']} />
          <Stop offset="0.52" stopColor={g['logo-gold-2']} />
          <Stop offset="1" stopColor={g['logo-gold-3']} />
        </LinearGradient>
      </Defs>
      <Polygon points="10,20 32,55 32,150 10,150" fill="url(#wh-mark-green)" />
      <Polygon points="38,95 60,70 60,150 38,150" fill="url(#wh-mark-green)" />
      <Polygon points="66,62 88,35 88,150 66,150" fill="url(#wh-mark-gold)" />
      <Polygon points="94,70 116,95 116,150 94,150" fill="url(#wh-mark-green)" />
      <Polygon points="122,55 144,20 144,150 122,150" fill="url(#wh-mark-green)" />
    </Svg>
  );
}

/** The name in one language: "Wehdat" + "Hub" (one word) or "وحدات" + "هب", with Hub/هب in the logo mint and the rest in fixed navy. */
function Word({ lang, fontSize }: { lang: Lang; fontSize: number }) {
  const text = [styles.word, { fontSize }];
  // The English word always reads left to right, so "Wehdat" comes before "Hub" even in an RTL layout.
  return (
    <View style={[styles.wordRow, lang === 'en' && styles.ltr]}>
      <Text style={[...text, { color: COLORS.light.ink }]} numberOfLines={1}>{t(lang, 'brandWord')}</Text>
      <Text style={[...text, { color: PALETTE.light['action-1'] }]} numberOfLines={1}>{t(lang, 'brandPill')}</Text>
    </View>
  );
}

/** A screen header reserves about 80 points on each side of its title; the logo bar stays inside that, padding included. */
export const BAR_WIDTH = 64;

/**
 * The WehdatHub logo from the brand guide: the mark with the name. English reads "WehdatHub" with the mark first;
 * Arabic reads "وحدات هب" with the mark on the right. The row flips with the layout direction, so one order serves both.
 *  - default and compact: the name in the app language.
 *  - bar: for a screen header. A small mark with the name under it, at most BAR_WIDTH wide, so a long centred title never runs into it.
 *  - bilingual: for the splash screen. The mark with the name in English and in Arabic, whatever the app language.
 */
/**
 * Opt-in for the first-visit screen only: the full mark is there from the first frame (it matches the launch screen), the
 * name fades in after it. Every other logo stays static. Reduced motion shows both at once.
 */
const MARK_IN = FadeIn.duration(400).reduceMotion(ReduceMotion.System);
const WORD_IN = FadeIn.duration(400).delay(400).reduceMotion(ReduceMotion.System);

export function Logo({ size = 1, compact = false, bar = false, bilingual = false, animated = false, lang: langProp }: { size?: number; compact?: boolean; bar?: boolean; bilingual?: boolean; animated?: boolean; lang?: Lang }) {
  const lang = langProp ?? currentLang();
  const fontSize = 34 * size;
  if (bar) {
    return (
      <View style={styles.bar} accessibilityRole="image" accessibilityLabel="WehdatHub" testID="logo">
        <Mark height={22 * size} />
        <Word lang={lang} fontSize={10} />
      </View>
    );
  }
  if (bilingual) {
    return (
      <View style={[styles.wrap, styles.splash]} accessibilityRole="image" accessibilityLabel="WehdatHub وحدات هب" testID="logo">
        <Mark height={72 * size} />
        <View style={styles.names}>
          <Word lang="en" fontSize={fontSize} />
          <Word lang="ar" fontSize={fontSize * 0.9} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.wrap, compact ? styles.compact : styles.stacked]} accessibilityRole="image" accessibilityLabel="WehdatHub" testID="logo">
      {animated ? (
        <>
          <Animated.View entering={MARK_IN}><Mark height={72 * size} /></Animated.View>
          <Animated.View entering={WORD_IN}><Word lang={lang} fontSize={fontSize} /></Animated.View>
        </>
      ) : (
        <>
          <Mark height={72 * size} />
          <Word lang={lang} fontSize={fontSize} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  stacked: { gap: 12 },
  splash: { gap: spacing.lg },
  ltr: { direction: 'ltr', gap: 0 },
  compact: { flexDirection: 'row', gap: 8 },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  word: { fontWeight: '800', textAlign: 'center' },
  names: { alignItems: 'center', gap: spacing.sm },
  bar: { alignItems: 'center', gap: 2, maxWidth: BAR_WIDTH },
});

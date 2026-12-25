import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { COLORS, PALETTE } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { addSpot, useSplash, type ViewRef } from '../splash';
import { spacing, useTheme } from '../theme';

/** The five bars, from the start of the logo to its end. The opening animation moves them one by one. */
export const BARS = [
  { points: '10,20 32,55 32,150 10,150', gold: false }, { points: '38,95 60,70 60,150 38,150', gold: false }, { points: '66,62 88,35 88,150 66,150', gold: true },
  { points: '94,70 116,95 116,150 94,150', gold: false }, { points: '122,55 144,20 144,150 122,150', gold: false },
] as const;

/** The five-bar mark, the same in light and dark: mint bars (action-1 to action-2) and a gold centre bar, from the tokens. `only` draws one bar in its place. */
export function Mark({ height, only }: { height: number; only?: number }) {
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
      {BARS.map((b, i) => (only === undefined || only === i ? <Polygon key={i} points={b.points} fill={`url(#wh-mark-${b.gold ? 'gold' : 'green'})`} /> : null))}
    </Svg>
  );
}

/** The name in one language: "Wehdat" + "Hub" or "وحدات" + "هب", with Hub/هب in the logo green and the rest in navy; in dark mode, light mint and light ink. `onLight`: the ground is light in both themes (the opening animation). */
export function Word({ lang, fontSize, onLight = false }: { lang: Lang; fontSize: number; onLight?: boolean }) {
  const { colors, scheme } = useTheme();
  const light = onLight || scheme === 'light';
  const text = [styles.word, { fontSize }];
  // The English word always reads left to right, so "Wehdat" comes before "Hub" even in an RTL layout.
  return (
    <View style={[styles.wordRow, lang === 'en' && [styles.ltr, { gap: fontSize * 0.25 }]]}>
      <Text style={[...text, { color: light ? COLORS.light.ink : colors.text }]} numberOfLines={1}>{t(lang, 'brandWord')}</Text>
      <Text style={[...text, { color: light ? PALETTE.light['action-1'] : colors.primaryInk }]} numberOfLines={1}>{t(lang, 'brandPill')}</Text>
    </View>
  );
}

/** A screen header reserves about 80 points on each side of its title; the logo bar stays inside that, padding included. */
export const BAR_WIDTH = 64;

/**
 * The WehdatHub logo from the brand guide: the mark with the name. English reads "Wehdat Hub" with the mark first;
 * Arabic reads "وحدات هب" with the mark on the right. The row flips with the layout direction, so one order serves both.
 *  - default and compact: the name in the app language.
 *  - bar: for a screen header. A small mark with the name under it, at most BAR_WIDTH wide, so a long centred title never runs into it.
 *  - bilingual: for the splash screen. The mark with the name in English and in Arabic, whatever the app language.
 * `landing`: the opening animation ends on this logo, so it stays hidden until then.
 */
export function Logo({ size = 1, compact = false, bar = false, bilingual = false, landing = false, lang: langProp }: { size?: number; compact?: boolean; bar?: boolean; bilingual?: boolean; landing?: boolean; lang?: Lang }) {
  const lang = langProp ?? currentLang();
  const fontSize = 34 * size;
  const mark = useRef<ViewRef>(null);
  const word = useRef<ViewRef>(null);
  const hidden = useSplash((x) => x.playing) && landing;
  useEffect(() => (landing ? addSpot({ mark, word }) : undefined), [landing]);
  if (bar) {
    return (
      <View style={[styles.bar, hidden && styles.hidden]} accessibilityRole="image" accessibilityLabel="Wehdat Hub" testID="logo">
        <View ref={mark} collapsable={false}><Mark height={22 * size} /></View>
        <View ref={word} collapsable={false}><Word lang={lang} fontSize={10} /></View>
      </View>
    );
  }
  if (bilingual) {
    return (
      <View style={[styles.wrap, styles.splash]} accessibilityRole="image" accessibilityLabel="Wehdat Hub وحدات هب" testID="logo">
        <Mark height={72 * size} />
        <View style={styles.names}>
          <Word lang="en" fontSize={fontSize} />
          <Word lang="ar" fontSize={fontSize * 0.9} />
        </View>
      </View>
    );
  }
  return (
    <View style={[styles.wrap, compact ? styles.compact : styles.stacked, hidden && styles.hidden]} accessibilityRole="image" accessibilityLabel="Wehdat Hub" testID="logo">
      <View ref={mark} collapsable={false}><Mark height={72 * size} /></View>
      <View ref={word} collapsable={false}><Word lang={lang} fontSize={fontSize} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  wrap: { alignItems: 'center' },
  stacked: { gap: 12 },
  splash: { gap: spacing.lg },
  ltr: { direction: 'ltr' },
  compact: { flexDirection: 'row', gap: 8 },
  wordRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  word: { fontWeight: '800', textAlign: 'center' },
  names: { alignItems: 'center', gap: spacing.sm },
  bar: { alignItems: 'center', gap: 2, maxWidth: BAR_WIDTH },
});

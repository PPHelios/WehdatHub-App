import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '../theme';

/** Decorative background for navigator headers and full-screen entry surfaces. */
export function HeaderWash({ rtl, fullScreen = false }: { rtl?: boolean; fullScreen?: boolean } = {}) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={[styles.background, fullScreen && styles.fullScreen, { backgroundColor: colors.bg, direction: rtl === undefined ? 'inherit' : rtl ? 'rtl' : 'ltr' }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="header-wash" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={colors.headerWash} />
            <Stop offset="100%" stopColor={colors.bg} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#header-wash)" />
      </Svg>
      <View style={[styles.blob, { backgroundColor: colors.headerBlob }]} />
    </View>
  );
}

/** Home: one big soft circle, drawn at the same window position by the header, the page and the stuck bar, so it reads as one shape. */
export function WashBlob({ offset = 0 }: { offset?: number }) {
  const { colors } = useTheme();
  return <View pointerEvents="none" style={[styles.blob, styles.homeBlob, { top: -65 - offset, backgroundColor: colors.headerBlob }]} />;
}

export function HomeHeaderWash({ rtl }: { rtl: boolean }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={[styles.background, { backgroundColor: colors.headerSolid, direction: rtl ? 'rtl' : 'ltr' }]}>
      <WashBlob />
    </View>
  );
}

/** Home: the header's colour and circle carried on behind the page; `offset` is the page's distance from the window top. */
export function WashFade({ offset = 0 }: { offset?: number }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={styles.fade}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="wash-fade" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={colors.headerSolid} />
            <Stop offset="45%" stopColor={colors.headerSolid} />
            <Stop offset="100%" stopColor={colors.bg} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#wash-fade)" />
      </Svg>
      <WashBlob offset={offset} />
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', top: 0, left: 0, right: 0, height: 320, overflow: 'hidden' },
  homeBlob: { width: 340, height: 380 },
  background: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  fullScreen: { bottom: undefined, height: '36%' },
  blob: {
    position: 'absolute', top: -65, start: -45, width: 270, height: 230,
    borderTopStartRadius: 118, borderTopEndRadius: 150, borderBottomEndRadius: 165, borderBottomStartRadius: 102,
  },
});

import React, { useEffect } from 'react';
import { I18nManager, StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText as Text } from './AppText';
import { spacing, useTheme } from '../theme';
import { sx } from '../sharedStyles';
import type { CopyKind } from '../clipboard';
import { currentLang } from '../auth';
import { t } from '../i18n';
import { CopyButton } from './CopyButton';

/** One line of a stats card: the label on one side, the value on the other, and an optional thin bar (0 to 100) under them. `copy` adds a copy button for the value. */
export function StatRow({ label, value, pct, testID, animate = false, color, copy }: { label: string; value: string; pct?: number; testID?: string; animate?: boolean; color?: string; copy?: CopyKind }) {
  const { colors, chart } = useTheme();
  const barStyle = color ? { backgroundColor: color } : chart.barHorizontal;
  return (
    <View testID={testID} style={[{ paddingVertical: spacing.xs }, sx.gap4]}>
      <View style={[{ gap: spacing.md }, copy ? styles.center : null, sx.flexDirectionRow_justifyContentSpaceBetween]}>
        <Text numberOfLines={1} style={[{ color: colors.text }, sx.flexShrink1]}>{label}</Text>
        {copy ? (
          <View style={[sx.flexDirectionRow_alignItemsCenter, sx.flexShrink1]}>
            <Text selectable style={[styles.value, { color: colors.text }, sx.flexShrink1]}>{value}</Text>
            <CopyButton testID={testID ? `${testID}-copy` : undefined} text={value} kind={copy} label={`${t(currentLang(), 'cp_payment')} ${label}`} />
          </View>
        ) : <Text style={{ color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{value}</Text>}
      </View>
      {pct != null ? (
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.max(0, Math.min(100, pct))) }} style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: chart.track }}>
          {animate ? <StatBar pct={pct} barStyle={barStyle} /> : <View style={[{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', borderRadius: 4 }, barStyle]} />}
        </View>
      ) : null}
    </View>
  );
}

function StatBar({ pct, barStyle }: { pct: number; barStyle: ViewStyle }) {
  const ratio = useSharedValue(0);
  useEffect(() => {
    ratio.value = withTiming(Math.max(0, Math.min(1, pct / 100)), { duration: 230, reduceMotion: ReduceMotion.System });
  }, [pct, ratio]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: ratio.value }] }));
  return <Animated.View style={[
    StyleSheet.absoluteFill,
    barStyle,
    { borderRadius: 4, transformOrigin: I18nManager.isRTL ? 'right center' : 'left center' },
    style,
  ]} />;
}

const styles = StyleSheet.create({ center: { alignItems: 'center' }, value: { fontWeight: '700', fontVariant: ['tabular-nums'] } });

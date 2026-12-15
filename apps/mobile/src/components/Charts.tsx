import React from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop, Rect } from 'react-native-svg';
import { emeraldHero, greenGradient, spacing, typeScale, useTheme } from '../theme';
import { AppText as Text } from './AppText';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** Pill-in-track segmented control for period/metric switches. */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  testID,
  inverted = false,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  testID?: string;
  inverted?: boolean;
}) {
  const { colors, elev } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        styles.segTrack,
        { backgroundColor: inverted ? 'rgba(255,255,255,0.16)' : colors.cardSubtle },
      ]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            testID={testID ? `${testID}-${opt.value}` : undefined}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(opt.value)}
            style={[
              styles.segPill,
              active && !inverted && elev('sm'),
              active && (inverted ? { backgroundColor: colors.onPrimary } : greenGradient),
            ]}
          >
            <Text
              variant="caption"
              weight="bold"
              numberOfLines={1}
              style={{
                color: active
                  ? inverted
                    ? colors.primary
                    : colors.onPrimary
                  : inverted
                    ? 'rgba(255,255,255,0.82)'
                    : colors.muted,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Smooth SVG area sparkline for hero cards. */
export function Sparkline({
  values,
  height = 54,
  stroke,
  fillId = 'sparkFill',
}: {
  values: number[];
  height?: number;
  stroke: string;
  fillId?: string;
}) {
  const pts = values.length ? values : [0, 0];
  const w = 280;
  const max = Math.max(1, ...pts);
  const padY = 6;
  const coords = pts.map((v, i) => ({
    x: pts.length === 1 ? w / 2 : (i / (pts.length - 1)) * w,
    y: height - padY - ((v / max) * (height - padY * 2)),
  }));

  let line = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const mx = (prev.x + curr.x) / 2;
    line += ` C ${mx} ${prev.y}, ${mx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  const area = `${line} L ${coords[coords.length - 1].x} ${height} L ${coords[0].x} ${height} Z`;

  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={stroke} stopOpacity={0.32} />
          <Stop offset="100%" stopColor={stroke} stopOpacity={0.02} />
        </LinearGradient>
      </Defs>
      <Path d={area} fill={`url(#${fillId})`} />
      <Path d={line} stroke={stroke} strokeWidth={2.5} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

/** Rounded-cap vertical bar chart with labels and counts. */
export function VerticalBarChart({
  labels,
  values,
  height = 112,
  barColor,
  mutedColor,
  textColor,
  highlightIndex,
}: {
  labels: string[];
  values: number[];
  height?: number;
  barColor: string;
  mutedColor: string;
  textColor: string;
  highlightIndex?: number;
}) {
  const { chart } = useTheme();
  const max = Math.max(1, ...values);
  return (
    <View style={styles.vChartWrap}>
      <View style={[styles.vChartBars, { height }]}>
        {values.map((v, i) => {
          const pct = Math.max(v > 0 ? 10 : 4, Math.round((v / max) * 100));
          const active = highlightIndex === i || (highlightIndex === undefined && v === max && v > 0);
          return (
            <View key={`${labels[i] ?? i}-${i}`} style={styles.vBarCol}>
              <Text variant="micro" weight="bold" style={[styles.vVal, { color: active ? barColor : mutedColor }]}>
                {v > 0 ? v : ''}
              </Text>
              <View style={[styles.vTrack, { backgroundColor: chart.track }]}>
                <Svg width={14} height="100%" viewBox="0 0 14 100" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id={`vb-${i}`} x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0%" stopColor={chart.svgTop} stopOpacity={active ? 0.92 : 0.55} />
                      <Stop offset="100%" stopColor={chart.svgBottom} stopOpacity={active ? 0.28 : 0.14} />
                    </LinearGradient>
                  </Defs>
                  <Rect
                    x={0}
                    y={100 - pct}
                    width={14}
                    height={pct}
                    rx={7}
                    fill={`url(#vb-${i})`}
                  />
                </Svg>
              </View>
              <Text variant="micro" numberOfLines={1} style={[styles.vLabel, { color: active ? textColor : mutedColor }]}>
                {labels[i] ?? ''}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Gradient hero card for headline metrics + optional period switcher + sparkline. */
export function HeroMetricCard({
  title,
  value,
  subtitle,
  values = [],
  chartLabel,
  headerRight,
  footer,
  children,
  onPress,
  testID,
}: {
  title: string;
  value?: string;
  subtitle?: string;
  values?: number[];
  chartLabel?: string;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  children?: React.ReactNode;
  onPress?: () => void;
  testID?: string;
}) {
  const { colors, elev } = useTheme();
  const content = (
    <View testID={testID} style={[styles.hero, emeraldHero, elev('md')]}>
      <View style={styles.heroTop}>
        <Text variant="bodySm" weight="bold" style={styles.heroTitle}>{title}</Text>
        {headerRight}
      </View>
      {value !== undefined ? <View style={styles.heroValueRow}>
        <Text style={[styles.heroValue, { color: colors.onPrimary }]}>{value}</Text>
        {subtitle ? (
          <View style={styles.heroPill}>
            <Text variant="caption" weight="bold" style={[styles.heroPillText, { color: colors.onPrimary }]}>{subtitle}</Text>
          </View>
        ) : null}
      </View> : null}
      {values.length > 1 ? (
        <View style={styles.sparkWrap}>
          {chartLabel ? <Text variant="caption" style={styles.heroTitle}>{chartLabel}</Text> : null}
          <Sparkline values={values} height={48} stroke={colors.onPrimary} fillId={testID} />
        </View>
      ) : null}
      {children}
      {footer}
    </View>
  );
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}>
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  segTrack: { flexDirection: 'row', borderRadius: 999, padding: 3, gap: 2 },
  segPill: { minHeight: 44, paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  hero: { borderRadius: 20, padding: spacing.lg, gap: spacing.sm, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, flexWrap: 'wrap' },
  heroTitle: { color: 'rgba(255,255,255,0.88)' },
  heroValueRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  heroValue: { fontSize: typeScale.title.fontSize, lineHeight: typeScale.title.lineHeight, fontWeight: '800', fontVariant: ['tabular-nums'] },
  heroPill: { backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: 999 },
  heroPillText: { fontVariant: ['tabular-nums'] },
  sparkWrap: { marginTop: spacing.xs },
  vChartWrap: { paddingTop: spacing.xs },
  vChartBars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.xs },
  vBarCol: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  vTrack: { flex: 1, width: 14, borderRadius: 7, overflow: 'hidden', justifyContent: 'flex-end' },
  vVal: { fontVariant: ['tabular-nums'], minHeight: 14 },
  vLabel: { fontVariant: ['tabular-nums'] },
});

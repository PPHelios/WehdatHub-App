import React, { useState } from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Rect } from 'react-native-svg';
import { useGrow } from './charts/motion';
import { spacing, typeScale, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { useSelectionHighlight } from './SelectionHighlight';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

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
  const { colors, elev, fills } = useTheme();
  const activeFill = inverted ? { backgroundColor: colors.onPrimary } : fills.action;
  // No shadow on the sliding pill: Android would lift it above the labels.
  const { measure, highlight } = useSelectionHighlight(value, activeFill, 999, 0, testID ? `${testID}-glide` : undefined);
  return (
    <View
      testID={testID}
      style={[
        styles.segTrack,
        { backgroundColor: inverted ? 'rgba(255,255,255,0.16)' : colors.cardSubtle },
      ]}
    >
      {highlight}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <PressableScale soft
            key={opt.value}
            testID={testID ? `${testID}-${opt.value}` : undefined}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(opt.value)}
            onLayout={measure(opt.value)}
            style={[
              styles.segPill,
              active && !highlight && !inverted && elev('sm'),
              active && !highlight && activeFill,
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
          </PressableScale>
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
  dot = false,
}: {
  values: number[];
  height?: number;
  stroke: string;
  fillId?: string;
  /** Marks the last point. */
  dot?: boolean;
}) {
  const [w, setW] = useState(280);
  const [grow, growRef] = useGrow(900);
  const pts = values.length ? values : [0, 0];
  const max = Math.max(1, ...pts);
  const padY = 6;
  const padX = dot ? 8 : 0;
  const coords = pts.map((v, i) => ({
    x: pts.length === 1 ? w / 2 : padX + (i / (pts.length - 1)) * (w - 2 * padX),
    y: height - padY - ((v / max) * (height - padY * 2)),
  }));
  const end = coords[coords.length - 1];

  let line = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const mx = (prev.x + curr.x) / 2;
    line += ` C ${mx} ${prev.y}, ${mx} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  const area = `${line} L ${end.x} ${height} L ${coords[0].x} ${height} Z`;
  const len = w + height * pts.length; // never shorter than the path: a dash that hides the whole line until it draws in
  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: len * (1 - grow.value) }));
  const areaProps = useAnimatedProps(() => ({ opacity: grow.value }));

  return (
    <View ref={growRef} style={styles.spark} onLayout={(e) => setW(Math.max(40, Math.round(e.nativeEvent.layout.width)))}>
      <Svg width={w} height={height}>
        <Defs>
          <LinearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={stroke} stopOpacity={0.32} />
            <Stop offset="100%" stopColor={stroke} stopOpacity={0.02} />
          </LinearGradient>
        </Defs>
        <AnimatedPath d={area} fill={`url(#${fillId})`} animatedProps={areaProps} />
        <AnimatedPath d={line} stroke={stroke} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeDasharray={len} animatedProps={lineProps} />
        {dot ? (
          <>
            <Circle cx={end.x} cy={end.y} r={8} fill={stroke} fillOpacity={0.22} />
            <Circle cx={end.x} cy={end.y} r={4.5} fill={stroke} />
          </>
        ) : null}
      </Svg>
    </View>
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
  const [grow, growRef] = useGrow();
  const growing = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.value }] }));
  const max = Math.max(1, ...values);
  return (
    <View ref={growRef} style={styles.vChartWrap}>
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
                <Animated.View style={[styles.vGrow, growing]}>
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
                </Animated.View>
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
  mint = false,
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
  /** A light card instead of the dark gradient. */
  mint?: boolean;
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
  const { colors, elev, fills } = useTheme();
  const ink = mint ? colors.primaryText : colors.onPrimary;
  const label = mint ? { color: colors.text } : styles.heroTitle;
  const content = (
    <View testID={testID} style={[styles.hero, mint ? { backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primaryLine } : [fills.hero, elev('md')]]}>
      <View style={styles.heroTop}>
        <Text variant="bodySm" weight="bold" style={label}>{title}</Text>
        {headerRight}
      </View>
      {value !== undefined ? <View style={styles.heroValueRow}>
        <Text style={[styles.heroValue, { color: ink }]}>{value}</Text>
        {subtitle ? (
          <View style={styles.heroPill}>
            <Text variant="caption" weight="bold" style={[styles.heroPillText, { color: ink }]}>{subtitle}</Text>
          </View>
        ) : null}
      </View> : null}
      {values.length > 1 ? (
        <View style={styles.sparkWrap}>
          {chartLabel ? <Text variant="caption" style={label}>{chartLabel}</Text> : null}
          <Sparkline values={values} height={48} stroke={ink} fillId={testID} />
        </View>
      ) : null}
      {children}
      {footer}
    </View>
  );
  if (onPress) {
    return (
      <PressableScale soft accessibilityRole="button" onPress={onPress}>
        {content}
      </PressableScale>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  spark: { width: '100%' },
  vGrow: { width: 14, height: '100%', transformOrigin: 'bottom' },
  segTrack: { flexDirection: 'row', borderRadius: 999, padding: 3, gap: 2 },
  segPill: { flexGrow: 1, minHeight: 44, minWidth: 72, paddingHorizontal: spacing.md, paddingVertical: 5, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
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

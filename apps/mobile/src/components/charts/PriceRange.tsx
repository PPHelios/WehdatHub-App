import React from 'react';
import { PressableScale } from '../PressableScale';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import type { AssistantCard, Lang } from '@wehdathub/shared';
import { radius, spacing, typeScale, useTheme } from '../../theme';
import { AppText as Text } from '../AppText';
import { t } from '../../i18n';
import { ChartFrame } from './ChartFrame';
import { useGrow } from './motion';

type Card = Extract<AssistantCard, { kind: 'price_range' }>;

const langOf = (isAr: boolean): Lang => (isAr ? 'ar' : 'en');

const fmtMoney = (n: number, ar: boolean) => n >= 1e6
  ? `${+(n / 1e6).toFixed(1)}${t(langOf(ar), 'moneyM')}`
  : n >= 1e3
    ? `${Math.round(n / 1e3)}${t(langOf(ar), 'moneyK')}`
    : String(Math.round(n));

const fallbackBracket = (from: number, to: number, i: number, total: number, ar: boolean) => {
  if (total === 1) return fmtMoney(from, ar);
  if (i === 0) return ar ? `أقل من ${fmtMoney(to, true)}` : `Under ${fmtMoney(to, false)}`;
  if (i === total - 1) return ar ? `أكتر من ${fmtMoney(from, true)}` : `Over ${fmtMoney(from, false)}`;
  return ar ? `من ${fmtMoney(from, true)} لـ ${fmtMoney(to, true)}` : `${fmtMoney(from, false)} – ${fmtMoney(to, false)}`;
};

const unitWord = (count: number, ar: boolean) => {
  if (!ar) return count === 1 ? 'unit' : 'units';
  if (count === 1) return 'وحدة';
  if (count === 2) return 'وحدتين';
  if (count >= 3 && count <= 10) return 'وحدات';
  return 'وحدة';
};

/** Min / Median / Max summary strip + tappable plain-word price brackets + optional outlier/freshness review note. */
export function PriceRange({ card, onNavigate }: { card: Card; onNavigate?: (s: string, p?: Record<string, unknown>) => void }) {
  const { colors, chart } = useTheme();
  const [grow, growRef] = useGrow();
  const growAnim = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
  const ar = /[\u0600-\u06FF]/.test(`${card.title}${card.summary || ''}`);
  const lang = langOf(ar);
  const maxCount = Math.max(1, ...card.bins.map((b) => b.count));

  const kpis = [
    { label: t(lang, 'prMin'), value: fmtMoney(card.min, ar), highlight: false },
    { label: t(lang, 'prMedian'), value: fmtMoney(card.median, ar), highlight: true },
    { label: t(lang, 'prMax'), value: fmtMoney(card.max, ar), highlight: false },
  ];

  return (
    <ChartFrame testID="card-price-range" title={card.title} subtitle={`${card.units} ${unitWord(card.units, ar)}`} summary={card.summary} link={card.link} onNavigate={onNavigate}>
      <View ref={growRef} style={[styles.kpiStrip, { backgroundColor: colors.cardSubtle, borderColor: colors.border }]}>
        {kpis.map((k, i) => (
          <View
            key={k.label}
            style={[
              styles.kpiCell,
              i > 0 && { borderStartWidth: StyleSheet.hairlineWidth, borderStartColor: colors.border },
              k.highlight && { backgroundColor: colors.primarySoft },
            ]}
          >
            <Text style={[styles.kpiLabel, { color: k.highlight ? colors.primaryInk : colors.muted }]}>{k.label}</Text>
            <Text style={[styles.kpiValue, { color: k.highlight ? colors.primaryInk : colors.text }]}>{k.value}</Text>
          </View>
        ))}
      </View>

      {card.budget ? (
        <View style={styles.budgetRow}>
          <View testID="price-range-budget" style={[styles.pill, { backgroundColor: colors.warnSoft }]}>
            <Text style={[styles.pillText, { color: colors.warnInk }]}>{card.budget.label}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.list}>
        {card.bins.map((b, i) => {
          const isMedian = b.count > 0 && b.from <= card.median && card.median <= b.to;
          const pct = b.count ? Math.max(6, (b.count / maxCount) * 100) : 0;
          const label = b.label || fallbackBracket(b.from, b.to, i, card.bins.length, ar);
          const tappable = Boolean(b.link && b.count > 0 && onNavigate);
          return (
            <Pressable
              key={`${b.from}-${b.to}-${i}`}
              testID={`price-bin-${i}`}
              disabled={!tappable}
              accessibilityRole={tappable ? 'button' : undefined}
              onPress={() => b.link && onNavigate?.(b.link.screen, b.link.params)}
              style={({ pressed }) => [styles.binRow, pressed && tappable && { opacity: 0.78 }]}
            >
              <View style={styles.binTop}>
                <View style={styles.binLabelWrap}>
                  <Text style={[styles.binLabel, { color: b.count ? colors.text : colors.muted }]}>{label}</Text>
                  {isMedian ? (
                    <View style={[styles.medTag, { backgroundColor: colors.primarySoft }]}>
                      <Text style={[styles.medTagText, { color: colors.primaryInk }]}>{t(lang, 'prMedian')}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.binCount, { color: isMedian ? colors.primaryInk : b.count ? colors.text : colors.muted }]}>
                  {`${b.count} ${unitWord(b.count, ar)}`}
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: chart.track }]}>
                {b.count ? (
                  <Animated.View
                    style={[
                      styles.fill,
                      { width: `${pct}%`, transformOrigin: I18nManager.isRTL ? 'right center' : 'left center' },
                      isMedian ? chart.barHorizontalHighlight : chart.barHorizontal,
                      growAnim,
                    ]}
                  />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {card.note ? (
        <View testID="price-range-note" style={[styles.noteBox, { backgroundColor: colors.warnSoft }]}>
          <Text style={[styles.noteText, { color: colors.warnInk }]}>{card.note}</Text>
          {card.noteLink && onNavigate ? (
            <PressableScale soft
              testID="price-range-note-link"
              accessibilityRole="button"
              onPress={() => card.noteLink && onNavigate(card.noteLink.screen, card.noteLink.params)}
            >
              <Text style={[styles.noteLink, { color: colors.primaryInk }]}>{card.noteLink.label}</Text>
            </PressableScale>
          ) : null}
        </View>
      ) : null}
    </ChartFrame>
  );
}

const styles = StyleSheet.create({
  kpiStrip: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.md, overflow: 'hidden', marginBottom: spacing.sm },
  kpiCell: { flex: 1, alignItems: 'center', paddingVertical: spacing.xs + 2, paddingHorizontal: spacing.xs, gap: 2 },
  kpiLabel: { fontSize: typeScale.micro.fontSize, lineHeight: 14 },
  kpiValue: { fontSize: typeScale.bodySm.fontSize, lineHeight: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
  budgetRow: { flexDirection: 'row', marginBottom: spacing.xs },
  pill: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: 999 },
  pillText: { fontSize: typeScale.caption.fontSize, fontWeight: '700' },
  list: { gap: spacing.sm },
  binRow: { gap: 4 },
  binTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  binLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flex: 1 },
  binLabel: { fontSize: typeScale.bodySm.fontSize, lineHeight: 18, fontWeight: '600' },
  medTag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 999 },
  medTagText: { fontSize: typeScale.micro.fontSize, lineHeight: 14, fontWeight: '700' },
  binCount: { fontSize: typeScale.caption.fontSize, lineHeight: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  track: { height: 12, borderRadius: 6, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 6 },
  noteBox: { marginTop: spacing.sm, padding: spacing.sm, borderRadius: radius.sm, gap: 4 },
  noteText: { fontSize: typeScale.caption.fontSize, lineHeight: 17 },
  noteLink: { fontSize: typeScale.caption.fontSize, lineHeight: 17, fontWeight: '700' },
});

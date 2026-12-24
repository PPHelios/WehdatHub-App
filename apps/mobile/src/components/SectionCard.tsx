import React from 'react';
import { PressableScale } from './PressableScale';
import { Expandable } from './Expandable';
import { StyleSheet, View } from 'react-native';
import { currentLang } from '../auth';
import { spacing, typeScale, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Chevron, Icon, type IconName } from './Icon';

export type BadgeTone = 'critical' | 'warn' | 'ok' | 'neutral';

/** Shared card container used across Home, Assistant answers, and Dashboard screens. */
export function SectionCard({ title, subtitle, action, children, testID }: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      {title || subtitle || action ? (
        <View style={styles.head}>
          <View style={styles.headCopy}>
            {title ? <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{title}</Text> : null}
            {subtitle ? <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text> : null}
          </View>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A section inside an answer card: a small heading over its content, with no box of its own. */
export function CardBlock({ title, subtitle, testID, children }: {
  title?: string;
  subtitle?: string;
  testID?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View testID={testID} style={styles.block}>
      {title ? <Text accessibilityRole="header" style={[styles.blockTitle, { color: colors.text }]}>{title}</Text> : null}
      {subtitle ? <Text style={[styles.subtitle, { color: colors.muted }]}>{subtitle}</Text> : null}
      {children}
    </View>
  );
}

/** Soft high-contrast status badge for urgency counts and labels. */
export function UrgencyBadge({ label, tone = 'neutral', testID }: { label: string; tone?: BadgeTone; testID?: string }) {
  const { colors } = useTheme();
  const palette = {
    critical: { bg: colors.badSoft, ink: colors.badInk },
    warn: { bg: colors.warnSoft, ink: colors.warnInk },
    ok: { bg: colors.okSoft, ink: colors.okInk },
    neutral: { bg: colors.cardSubtle, ink: colors.muted },
  }[tone];
  return (
    <View testID={testID} style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.badgeText, { color: palette.ink }]}>{label}</Text>
    </View>
  );
}

function useTone(tone: BadgeTone) {
  const { colors } = useTheme();
  return {
    critical: { dot: colors.badInk, ink: colors.badInk, bg: colors.badSoft },
    warn: { dot: colors.warnInk, ink: colors.warnInk, bg: colors.warnSoft },
    ok: { dot: colors.okInk, ink: colors.okInk, bg: colors.okSoft },
    neutral: { dot: colors.muted, ink: colors.muted, bg: colors.cardSubtle },
  }[tone];
}

/** Status marker for list rows: icon or coloured dot + the full label. Wraps, never crops. Explain the marks with <Legend>. */
export function StatusLine({ label, tone = 'neutral', icon, testID }: { label: string; tone?: BadgeTone; icon?: IconName; testID?: string }) {
  const p = useTone(tone);
  return (
    <View testID={testID} style={[styles.status, { backgroundColor: p.bg }]}>
      {icon ? <Icon name={icon} size={12} color={p.ink} /> : <View style={[styles.dot, { backgroundColor: p.dot }]} />}
      <Text style={[styles.statusText, { color: p.ink }]}>{label}</Text>
    </View>
  );
}

/** Collapsible "what the marks mean" key for a card that uses <StatusLine>. */
export function Legend({ title, items, testID }: { title: string; items: { label: string; meaning: string; tone?: BadgeTone; icon?: IconName }[]; testID?: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = React.useState(false);
  return (
    <View testID={testID} style={[styles.legend, { borderColor: colors.border }]}>
      <PressableScale soft testID={testID ? `${testID}-toggle` : undefined} accessibilityRole="button" accessibilityState={{ expanded: open }}
        onPress={() => setOpen((v) => !v)} style={styles.legendHead} hitSlop={8}>
        <Icon name="help" size={16} color={colors.muted} />
        <Text style={[styles.legendTitle, { color: colors.muted }]}>{title}</Text>
        <Chevron rtl={currentLang() === 'ar'} expanded={open} color={colors.muted} />
      </PressableScale>
      <Expandable open={open}><View style={styles.legendBody}>{items.map((it) => (
        <View key={it.label} style={styles.legendRow}>
          <StatusLine label={it.label} tone={it.tone} icon={it.icon} />
          <Text style={[styles.legendMeaning, { color: colors.text }]}>{it.meaning}</Text>
        </View>
      ))}</View></Expandable>
    </View>
  );
}

/** Row of labelled numbers with dividers (value on top, plain-word label under). */
export function MetricStrip({ items }: { items: { label: string; value: string }[] }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.strip, { backgroundColor: colors.cardSubtle }]}>
      {items.filter((it) => !isBlankFigure(it.value)).map((it, i) => (
        <View key={it.label} style={[styles.stripCell, i > 0 && { borderStartWidth: StyleSheet.hairlineWidth, borderStartColor: colors.border }]}>
          <Text style={[styles.stripValue, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{it.value}</Text>
          <Text style={[styles.stripLabel, { color: colors.muted }]}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** A figure with nothing in it ("0", "0 EGP", "—") is not shown. A "0%" rate is a real result and stays. */
const isBlankFigure = (value: string) => !/[1-9١-٩%]/.test(value);

/** Compact metric tile with icon badge, tabular numerals, status pill, and optional tap-through. */
export function KpiTile({ label, value, hint, tone = 'neutral', icon, onPress, testID, compact = false, keepZero = false, note, fullValue, spoken, change, footer, selected }: {
  label: string;
  value: string;
  hint?: string;
  tone?: BadgeTone;
  icon?: IconName;
  onPress?: () => void;
  testID?: string;
  compact?: boolean;
  footer?: React.ReactNode;
  /** Assistant answers keep their zeros: there \"0\" is the answer. */
  keepZero?: boolean;
  /** One short plain-words line under the label, saying what the number counts. */
  note?: string;
  /** Exact figure for screen readers when `value` is shortened ("1.08M"). */
  fullValue?: string;
  /** The whole tile in words for screen readers, instead of label, value and hint read apart. */
  spoken?: string;
  /** Change against the period just before, as on the website ("↑ 12% vs the previous 30 days" or "New activity"). */
  change?: { pct?: number | null; text: string } | null;
  /** The open one of a row of tiles that switch the list under them. */
  selected?: boolean;
}) {
  const { colors } = useTheme();
  const rtl = currentLang() === 'ar';
  const palette = {
    critical: { ink: colors.badInk, bg: colors.badSoft },
    warn: { ink: colors.warnInk, bg: colors.warnSoft },
    ok: { ink: colors.okInk, bg: colors.okSoft },
    neutral: { ink: colors.text, bg: colors.primarySoft },
  }[tone];
  if (!keepZero && isBlankFigure(value)) return null;
  const body = (
    <>
      <View style={styles.kpiTop}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.kpiValue, { color: colors.text }]}>{value}</Text>
        {icon ? (
          <View style={[styles.kpiIcon, compact && styles.compactIcon, { backgroundColor: palette.bg }]}>
            <Icon name={icon} size={compact ? 16 : 14} color={tone === 'neutral' ? colors.primaryInk : palette.ink} />
          </View>
        ) : null}
        {onPress && !compact ? <Chevron rtl={rtl} color={colors.muted} /> : null}
      </View>
      <Text style={[styles.kpiLabel, compact && styles.compactLabel, { color: compact ? colors.text : colors.muted }]}>{label}</Text>
      {note ? <Text style={[styles.kpiNote, compact && styles.compactNote, { color: colors.muted }]}>{note}</Text> : null}
      {change ? (
        <Text testID={testID ? `${testID}-change` : undefined} style={[styles.kpiNote, { color: change.pct != null && change.pct > 0 ? colors.okInk : change.pct != null && change.pct < 0 ? colors.badInk : colors.muted }]}>
          {change.pct == null
            ? change.text
            : `${change.pct > 0 ? '↑' : change.pct < 0 ? '↓' : ''}\u2066${Math.abs(change.pct)}%\u2069 ${change.text}`}
        </Text>
      ) : null}
      {hint ? (
        <View style={[styles.kpiPill, { backgroundColor: tone === 'neutral' ? colors.card : palette.bg }]}>
          <Text numberOfLines={2} style={[styles.kpiHint, { color: tone === 'neutral' ? colors.muted : palette.ink }]}>{hint}</Text>
        </View>
      ) : null}
    </>
  );
  const tileStyle = [
    styles.kpi,
    compact && styles.compactKpi,
    {
      backgroundColor: compact ? colors.card : colors.cardSubtle,
      borderWidth: 1,
      borderColor: selected ? colors.primaryInk : colors.border,
    },
  ];
  if (footer) {
    return (
      <View style={tileStyle}>
        <PressableScale soft testID={testID} accessibilityRole={onPress ? 'button' : undefined}
          accessibilityLabel={fullValue ? `${label}: ${fullValue}` : undefined} onPress={onPress}
          style={[{ gap: spacing.xs, flexGrow: 1 }]}>
          {body}
        </PressableScale>
        {footer}
      </View>
    );
  }
  if (onPress) {
    return (
      <PressableScale soft testID={testID} accessibilityRole="button" accessibilityState={selected === undefined ? undefined : { selected }} accessibilityLabel={spoken ?? (fullValue ? `${label}: ${fullValue}${hint ? ', ' + hint : ''}` : undefined)} onPress={onPress} style={[...tileStyle]}>
        {body}
      </PressableScale>
    );
  }
  return (
    <View testID={testID} style={tileStyle}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 18, padding: spacing.lg, gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  headCopy: { flex: 1, gap: 2 },
  title: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
  subtitle: { fontSize: typeScale.caption.fontSize },
  block: { gap: spacing.sm },
  blockTitle: { fontSize: typeScale.bodySm.fontSize, lineHeight: typeScale.bodySm.lineHeight, fontWeight: '700' },
  badge: { borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 3, alignSelf: 'flex-start', maxWidth: '100%' },
  badgeText: { fontSize: typeScale.caption.fontSize, lineHeight: typeScale.caption.lineHeight + 2, fontWeight: '700', fontVariant: ['tabular-nums'], paddingHorizontal: 1 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 3, alignSelf: 'flex-start', maxWidth: '100%' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: typeScale.caption.fontSize, lineHeight: typeScale.caption.lineHeight + 2, fontWeight: '700', paddingHorizontal: 1 },
  legend: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: spacing.sm },
  legendHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44 },
  legendTitle: { flex: 1, fontSize: typeScale.caption.fontSize, lineHeight: typeScale.caption.lineHeight + 2, fontWeight: '700' },
  legendBody: { gap: spacing.sm },
  legendRow: { gap: 4 },
  legendMeaning: { fontSize: typeScale.bodySm.fontSize, lineHeight: typeScale.bodySm.lineHeight },
  strip: { flexDirection: 'row', borderRadius: 12, paddingVertical: spacing.sm },
  stripCell: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  stripValue: { fontSize: typeScale.body.fontSize, lineHeight: typeScale.body.lineHeight, fontWeight: '800', fontVariant: ['tabular-nums'] },
  stripLabel: { fontSize: typeScale.micro.fontSize, lineHeight: typeScale.micro.lineHeight + 2, fontWeight: '600', textAlign: 'center' },
  kpi: { flexGrow: 1, flexBasis: '45%', maxWidth: '49%', minHeight: 104, justifyContent: 'space-between', borderRadius: 14, padding: spacing.md, gap: 6 },
  compactKpi: { justifyContent: 'flex-start', flexBasis: 'auto', maxWidth: '100%', minWidth: 0, minHeight: 70, padding: spacing.sm },
  compactLabel: { flex: 0, fontSize: typeScale.bodySm.fontSize, lineHeight: typeScale.bodySm.lineHeight },
  compactNote: { fontSize: typeScale.caption.fontSize, lineHeight: typeScale.caption.lineHeight },
  compactIcon: { width: 28, height: 28, borderRadius: 10 },
  kpiTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
  kpiIcon: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  kpiNote: { fontSize: typeScale.micro.fontSize, lineHeight: typeScale.micro.lineHeight },
  kpiLabel: { fontSize: typeScale.caption.fontSize, fontWeight: '600', flex: 1 },
  kpiValue: { flex: 1, fontSize: typeScale.title.fontSize, lineHeight: typeScale.title.lineHeight, fontWeight: '800', fontVariant: ['tabular-nums'] },
  kpiPill: { alignSelf: 'flex-start', maxWidth: '100%', borderRadius: 999, paddingHorizontal: spacing.sm, paddingVertical: 2 },
  kpiHint: { fontSize: typeScale.micro.fontSize, fontWeight: '700', fontVariant: ['tabular-nums'] },
});

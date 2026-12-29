import React, { useState } from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet, View } from 'react-native';
import { AR_LOCALE } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Icon } from './Icon';

const DAY_MS = 86400000;
const WEEK_DAYS = 7;

const format = (lang: Lang, ms: number, o: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleDateString(lang === 'ar' ? AR_LOCALE : 'en-GB', { timeZone: 'UTC', ...o });
/** Today in Cairo, as that date at 00:00 UTC. */
export const cairoToday = () => Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()));
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** One month as a grid. All times are a date at 00:00 UTC (so the arithmetic ignores the phone's timezone). The week starts on Saturday, as in Egypt. */
function Calendar({ view, onView, chosen, min, max, years, dayId, navId, onPick, lang }: {
  view: number; onView: (ms: number) => void; chosen?: number; min?: number; max?: number; years?: boolean;
  dayId: (ms: number) => string; navId: string; onPick: (ms: number) => void; lang: Lang;
}) {
  const { colors } = useTheme();
  const v = new Date(view);
  const first = Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), 1);
  const length = new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth() + 1, 0)).getUTCDate();
  const lead = (new Date(first).getUTCDay() + 1) % WEEK_DAYS;
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length }, (_, i) => first + i * DAY_MS)];
  // A step past min or max stops there: that month has no day to pick.
  const arrow = (testID: string, label: string, mark: string, step: number) => {
    const target = Date.UTC(v.getUTCFullYear(), v.getUTCMonth() + step, 1);
    const disabled = step < 0 ? min !== undefined && first <= min : max !== undefined && first + length * DAY_MS > max;
    const clamped = Math.min(max ?? target, Math.max(min ?? target, target));
    return (
      <PressableScale soft testID={testID} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} hitSlop={8} onPress={() => onView(clamped)} style={styles.arrow}>
        <Text style={{ color: disabled ? colors.muted : colors.primaryInk }}>{mark}</Text>
      </PressableScale>
    );
  };
  // ‹ and › are mirrored by right-to-left text itself, so they are the same in both languages.
  return (
    <View style={[styles.calendar, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <View style={styles.head}>
        {years ? arrow(`${navId}-prev-year`, lang === 'ar' ? 'السنة اللي فاتت' : 'Previous year', '«', -12) : null}
        {arrow(`${navId}-prev`, lang === 'ar' ? 'الشهر اللي فات' : 'Previous month', '‹', -1)}
        <Text style={[styles.title, { color: colors.text }]}>{format(lang, first, { month: 'long', year: 'numeric' })}</Text>
        {arrow(`${navId}-next`, lang === 'ar' ? 'الشهر الجاي' : 'Next month', '›', 1)}
        {years ? arrow(`${navId}-next-year`, lang === 'ar' ? 'السنة الجاية' : 'Next year', '»', 12) : null}
      </View>
      <View style={styles.grid}>
        {/* 3 January 1970 was a Saturday. */}
        {Array.from({ length: WEEK_DAYS }, (_, i) => <Text key={`w${i}`} style={[styles.cell, styles.center, { color: colors.muted }]}>{format(lang, (2 + i) * DAY_MS, { weekday: 'narrow' })}</Text>)}
        {cells.map((ms, i) => {
          if (ms === null) return <View key={`b${i}`} style={styles.cell} />;
          const off = (min !== undefined && ms < min) || (max !== undefined && ms > max);
          return (
            <PressableScale soft key={ms} testID={dayId(ms)} accessibilityRole="button" accessibilityLabel={format(lang, ms, { weekday: 'long', day: 'numeric', month: 'long' })}
              accessibilityState={{ selected: ms === chosen, disabled: off }} disabled={off} onPress={() => onPick(ms)}
              style={[styles.cell, off && styles.past, ms === chosen && { backgroundColor: colors.primarySoft, borderColor: colors.primaryText, borderWidth: 1, borderRadius: radius.sm }]}>
              <Text style={{ color: off ? colors.muted : colors.text }}>{new Date(ms).getUTCDate()}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

/** A button showing the chosen day that opens a month calendar. Days are offsets from `today`; past days cannot be picked. */
export function DayPicker({ today, value, onChange, lang, testID = 'fu-day' }: { today: number; value: number; onChange: (offset: number) => void; lang: Lang; testID?: string }) {
  const { colors } = useTheme();
  const [view, setView] = useState<number | null>(null);
  const chosen = today + value * DAY_MS;
  const last = Date.UTC(new Date(today).getUTCFullYear(), new Date(today).getUTCMonth() + 12, 0);
  return (
    <View style={styles.box}>
      <PressableScale soft testID={testID} accessibilityRole="button" accessibilityState={{ expanded: view !== null }}
        onPress={() => setView((v) => (v === null ? chosen : null))}
        style={[styles.button, { borderColor: colors.border, backgroundColor: colors.card }]}>
        <Text style={{ color: colors.text }}>{format(lang, chosen, { weekday: 'long', day: 'numeric', month: 'long' })}  ▾</Text>
      </PressableScale>
      {view === null ? null : (
        <Calendar view={view} onView={setView} chosen={chosen} min={today} max={last} navId="month" lang={lang}
          dayId={(ms) => `day-${(ms - today) / DAY_MS}`} onPick={(ms) => { onChange((ms - today) / DAY_MS); setView(null); }} />
      )}
    </View>
  );
}

/**
 * The app's one date field: a labelled button that opens a calendar. `value` is YYYY-MM-DD ('' when empty).
 * An optional date that is filled can be cleared.
 */
export function DateField({ label, value, onChange, lang, min, max, required, testID }: {
  label: string; value: string; onChange: (next: string) => void; lang: Lang; min?: string; max?: string; required?: boolean; testID: string;
}) {
  const { colors } = useTheme();
  const [view, setView] = useState<number | null>(null);
  const parsed = Date.parse(value.slice(0, 10));
  const chosen = Number.isFinite(parsed) ? parsed : undefined;
  const bound = (s?: string) => { const ms = Date.parse((s ?? '').slice(0, 10)); return Number.isFinite(ms) ? ms : undefined; };
  const lo = bound(min);
  const hi = bound(max);
  const shown = chosen === undefined ? (lang === 'ar' ? 'اختار التاريخ' : 'Choose date') : format(lang, chosen, { day: 'numeric', month: 'long', year: 'numeric' });
  const empty = required && chosen === undefined;
  const text = required ? label.replace(/\s*\*$/, '') : label;
  return (
    <View style={styles.box}>
      <Text style={[styles.label, { color: colors.muted }]}>{text}{required ? <Text style={{ color: colors.primaryInk }}> *</Text> : null}</Text>
      <View style={styles.row}>
        <PressableScale soft testID={testID} accessibilityRole="button" accessibilityLabel={`${text}: ${shown}`} accessibilityState={{ expanded: view !== null }}
          onPress={() => setView((v) => (v === null ? Math.min(hi ?? Infinity, Math.max(lo ?? -Infinity, chosen ?? cairoToday())) : null))}
          style={[styles.button, styles.fill, { borderColor: empty ? colors.primaryInk : colors.fieldBorder, backgroundColor: empty ? colors.requiredField : colors.field }]}>
          <Text style={{ color: chosen === undefined ? colors.muted : colors.text }}>{shown}  ▾</Text>
        </PressableScale>
        {chosen !== undefined && !required ? (
          <PressableScale soft testID={`${testID}-clear`} accessibilityRole="button" accessibilityLabel={`${lang === 'ar' ? 'امسح' : 'Clear'}: ${text}`} onPress={() => { onChange(''); setView(null); }} style={styles.arrow}>
            <Icon name="cross" color={colors.muted} size={16} />
          </PressableScale>
        ) : null}
      </View>
      {view === null ? null : (
        <Calendar view={view} onView={setView} chosen={chosen} min={lo} max={hi} years navId={testID} lang={lang}
          dayId={(ms) => `${testID}-${ymd(ms)}`} onPick={(ms) => { onChange(ymd(ms)); setView(null); }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  fill: { flex: 1 },
  label: { fontSize: typeScale.bodySm.fontSize, fontWeight: '600' },
  button: { borderWidth: 1, borderRadius: radius.md, minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md },
  calendar: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, textAlign: 'center' },
  arrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / WEEK_DAYS}%`, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  past: { opacity: 0.4 },
  center: { textAlign: 'center', textAlignVertical: 'center' },
});

import React, { useMemo, useState } from 'react';
import { PressableScale } from './PressableScale';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { DateField } from './DayPicker';
import { Field } from './Field';
import { Chevron, Icon } from './Icon';
import { Sheet } from './Sheet';
import { currentLang } from '../auth';
import type { Lang } from '@wehdathub/shared';
import { t } from '../i18n';
import { radius, spacing, useTheme } from '../theme';

export interface PickerOption<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
}

/**
 * A compact, elevated filter pill that opens a searchable modal list — keeps filter bars to one line
 * even for large agencies with dozens of brokers.
 */
export function FilterPicker<T extends string>({
  label,
  options,
  value,
  onChange,
  searchable = true,
  searchPlaceholder,
  testID,
}: {
  label: string;
  options: PickerOption<T>[];
  value: T;
  onChange: (value: T) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  testID?: string;
}) {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selected = options.find((o) => o.value === value) ?? options[0];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q));
  }, [options, query]);

  return (
    <>
      <PressableScale soft
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? ''}`}
        onPress={() => { setQuery(''); setOpen(true); }}
        style={[
          styles.pill,
          elev('sm'),
          {
            backgroundColor: colors.card,
            borderColor: value !== options[0]?.value ? colors.primaryText : colors.lineStrong,
          },
        ]}
      >
        <Text variant="caption" weight="bold" style={{ color: colors.muted }} numberOfLines={1}>{label}:</Text>
        <Text variant="caption" weight="bold" style={[styles.pillValue, { color: value !== options[0]?.value ? colors.primaryInk : colors.text }]} numberOfLines={1}>
          {selected?.label ?? '—'}
        </Text>
        <Chevron color={colors.muted} rtl={false} expanded />
      </PressableScale>

      <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
            {searchable && options.length > 5 ? (
              <Field
                label={searchPlaceholder ?? t(lang, 'fpSearchName')}
                value={query}
                onChangeText={setQuery}
                autoFocus={false}
              />
            ) : null}
            <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
              {filtered.length === 0 ? (
                <Text style={[styles.empty, { color: colors.muted }]}>{t(lang, 'fpNoMatch')}</Text>
              ) : filtered.map((opt) => {
                const active = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    testID={testID ? `${testID}-opt-${opt.value}` : undefined}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => { onChange(opt.value); setOpen(false); }}
                    style={({ pressed }) => [
                      styles.option,
                      {
                        borderColor: active ? colors.primaryText : colors.muted,
                        backgroundColor: active ? colors.primarySoft : pressed ? colors.cardSubtle : 'transparent',
                      },
                    ]}
                  >
                    <View style={styles.optionCopy}>
                      <Text variant="bodySm" weight="bold" style={{ color: active ? colors.primaryInk : colors.text }}>{opt.label}</Text>
                      {opt.hint ? <Text variant="caption" style={{ color: colors.muted }}>{opt.hint}</Text> : null}
                    </View>
                    {active ? <Icon name="check" size={16} color={colors.primaryInk} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
      </Sheet>
    </>
  );
}

export type PeriodChoice = {
  days: '1' | '7' | '30' | '90' | '365' | 'custom';
  from?: string;
  to?: string;
};

const PRESET_DAYS = ['1', '7', '30', '90', '365'] as const;

const cairoDate = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Africa/Cairo' });

function displayedDate(value?: string, exclusiveEnd = false) {
  if (!value || !value.includes('T')) return value ?? '';
  const at = Date.parse(value);
  return Number.isFinite(at) ? cairoDate.format(new Date(at - (exclusiveEnd ? 1 : 0))) : '';
}

/** "Last 30 days", "Today" or "from → to" for a period choice. */
/** "This year": 1 January to today, both Cairo days; sent as a custom range (the server takes up to five years). */
export function thisYear(now: Date = new Date()): PeriodChoice {
  const to = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return { days: 'custom', from: `${to.slice(0, 4)}-01-01`, to };
}

/** This month so far, or the whole of last month (`back` 1), as Cairo days. */
export function monthPeriod(back: 0 | 1, now: Date = new Date()): PeriodChoice {
  const today = cairoDate.format(now);
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const day = (month: number, d: number) => new Date(Date.UTC(y, month, d)).toISOString().slice(0, 10);
  return { days: 'custom', from: day(m - back, 1), to: back ? day(m, 0) : today };
}

export function periodLabel(p: PeriodChoice, lang: Lang): string {
  if (p.days === 'custom' && p.from && p.to) {
    for (const back of [0, 1] as const) {
      const month = monthPeriod(back);
      if (month.from === p.from && month.to === p.to) return t(lang, back ? 'pdLastMonth' : 'pdThisMonth');
    }
    return [displayedDate(p.from), displayedDate(p.to, true)].join(lang === 'ar' ? ' ← ' : ' → ');
  }
  if (p.days === '1') return t(lang, 'pdToday');
  if (p.days === '7') return t(lang, 'pd7');
  if (p.days === '30') return t(lang, 'pd30');
  if (p.days === '90') return t(lang, 'pd90');
  if (p.days === '365') return t(lang, 'pd365');
  return t(lang, 'pdCustom');
}

/**
 * Period filter pill: Today, 7/30/90/365 days, this month, last month, this year, or two dates from the calendar.
 */
export function PeriodPicker({
  value,
  onChange,
  testID,
}: {
  value: PeriodChoice;
  onChange: (next: PeriodChoice) => void;
  testID?: string;
}) {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const [open, setOpen] = useState(false);
  const [fromDraft, setFromDraft] = useState(displayedDate(value.from));
  const [toDraft, setToDraft] = useState(displayedDate(value.to, true));
  const today = cairoDate.format(new Date());
  const [err, setErr] = useState<string | null>(null);

  const labelFor = (p: PeriodChoice) => periodLabel(p, lang);

  const applyCustom = () => {
    if (!fromDraft || !toDraft || fromDraft > toDraft) {
      setErr(t(lang, 'pdBadRange'));
      return;
    }
    setErr(null);
    onChange({ days: 'custom', from: fromDraft, to: toDraft });
    setOpen(false);
  };

  return (
    <>
      <PressableScale soft
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${t(lang, 'pdPeriod')}: ${labelFor(value)}`}
        onPress={() => { setErr(null); setOpen(true); }}
        style={[
          styles.pill,
          elev('sm'),
          { backgroundColor: colors.card, borderColor: colors.primaryText },
        ]}
      >
        <Icon name="calendar" size={14} color={colors.primaryInk} />
        <Text variant="caption" weight="bold" style={[styles.pillValue, { color: colors.primaryInk }]} numberOfLines={1}>{labelFor(value)}</Text>
        <Chevron color={colors.muted} rtl={false} expanded />
      </PressableScale>

      <Sheet visible={open} onClose={() => setOpen(false)} title={t(lang, 'pdSelect')}>
            <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.presets}>
              {PRESET_DAYS.map((d) => {
                const active = value.days === d;
                const label = labelFor({ days: d });
                return (
                  <PressableScale soft
                    key={d}
                    testID={testID ? `${testID}-${d}` : undefined}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => { onChange({ days: d }); setOpen(false); }}
                    style={[styles.option, { borderColor: active ? colors.primaryText : colors.muted }, active ? { backgroundColor: colors.primarySoft } : null]}
                  >
                    <Text variant="bodySm" weight="bold" style={{ color: active ? colors.primaryInk : colors.text }}>{label}</Text>
                    {active ? <Icon name="check" size={16} color={colors.primaryInk} /> : null}
                  </PressableScale>
                );
              })}
            </View>
            {([0, 1] as const).map((back) => (
              <PressableScale soft key={back} testID={testID ? `${testID}-${back ? 'last-month' : 'month'}` : undefined} accessibilityRole="button"
                onPress={() => { onChange(monthPeriod(back)); setOpen(false); }} style={[styles.option, { borderColor: colors.muted }]}>
                <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, back ? 'pdLastMonth' : 'pdThisMonth')}</Text>
              </PressableScale>
            ))}
            <PressableScale soft
              testID={testID ? `${testID}-year` : undefined}
              accessibilityRole="button"
              onPress={() => { onChange(thisYear()); setOpen(false); }}
              style={[styles.option, { borderColor: colors.muted }]}
            >
              <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{t(lang, 'pdThisYear')}</Text>
            </PressableScale>
            <View style={[styles.customBox, { borderTopColor: colors.border }]}>
              <Text variant="caption" weight="bold" style={{ color: colors.muted }}>{t(lang, 'pdOrCustom')}</Text>
              <DateField testID={`${testID ?? 'period'}-from`} lang={lang} label={t(lang, 'pdFrom')} value={fromDraft} max={toDraft || today} onChange={setFromDraft} />
              <DateField testID={`${testID ?? 'period'}-to`} lang={lang} label={t(lang, 'pdTo')} value={toDraft} min={fromDraft} max={today} onChange={setToDraft} />
              {err ? <Text variant="caption" style={{ color: colors.danger }}>{err}</Text> : null}
              <Button testID={`${testID ?? 'period'}-apply`} label={t(lang, 'pdApply')} onPress={applyCustom} />
            </View>
            </ScrollView>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  pillValue: { flexShrink: 1 },
  empty: { paddingVertical: spacing.md },
  list: { maxHeight: 340 },
  presets: { gap: spacing.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
    minHeight: 44,
  },
  optionCopy: { flex: 1, gap: 2 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: spacing.md },
  customBox: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md, gap: spacing.sm },
});

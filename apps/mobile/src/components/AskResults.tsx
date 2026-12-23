import React, { useRef, useState } from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { BusySwitch } from './BusySwitch';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
import type { AskAction, AskResults as AskResultsData, ProjectFilters, ProjectSort } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { numberOf } from '../projectRules';
import { fill, pt } from '../projectText';
import { plain, withCommas } from '../readback';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { useDebounced } from '../useDebounced';
import { Button } from './Button';
import { Chips } from './Chips';
import { Field } from './Field';
import { EmptyView, ErrorView, Loading } from './StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import { ALL_TYPES } from '../unitOptions';
import { Count, Pager, ProjectCardView } from './ProjectList';

const SORTS: ProjectSort[] = ['best', 'cheap', 'pricey', 'small', 'big', 'down'];
const SORT_KEY = { best: 'sortBest', cheap: 'sortCheap', pricey: 'sortPricey', small: 'sortSmall', big: 'sortBig', down: 'sortDown' } as const;
const RANGES = ['pmin', 'pmax', 'amin', 'amax', 'dmax'] as const;
type Range = (typeof RANGES)[number];

/** A chip's value as one line: a plain value, or the numbers of the filter it stands for. */
// A place arrives as { kind, key }: show its key, and each word once.
export const chipText = (v: unknown): string => (v && typeof v === 'object'
  ? [...new Set(Object.values(v as Record<string, unknown>).flat().map((x) => (x && typeof x === 'object' ? (x as { key?: unknown }).key : x)).filter((x) => x !== null && x !== undefined && x !== ''))].join(' · ')
  : String(v ?? ''));
/** A bare number does not say what it is: installment years and a down payment percent carry their words. */
const chipLabel = (c: { key: string; value: unknown }, lang: 'ar' | 'en'): string => {
  const v = (c.value ?? {}) as Record<string, unknown>;
  if (c.key === 'years') return `${pt(lang).longestTermChip} ${v.payment_years}+ ${pt(lang).years}`;
  if (c.key === 'down' && v.payment_down_pct != null) return chipText({ ...v, payment_down_pct: `${v.payment_down_pct}%` });
  if (c.key === 'type' && Array.isArray(v.property_types)) {
    const names = v.property_types.map((k) => {
      const opt = ALL_TYPES.find((o) => o.value === k);
      return opt ? (lang === 'en' ? opt.en : opt.ar) : String(k);
    });
    return `${pt(lang).m_type}: ${names.join(' · ')}`;
  }
  return chipText(c.value);
};

/**
 * Ask's results, grouped by project: a count, a chip per filter read from the question (each can be dropped), sort pills, a filter row
 * (price range, area range, max down payment, bedrooms), project cards with their offers or the notes that fit, WhatsApp, and pages.
 * The same cards as the catalogue list.
 */
export function AskResults({ q, onOpenProject, showStatus = false, initial, hideAnswerLine = false }: { q: string; onOpenProject?: (id: string, name: string) => void; showStatus?: boolean; initial?: AskResultsData | null; hideAnswerLine?: boolean }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const T = pt(lang);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<ProjectSort>('best');
  const [drop, setDrop] = useState<string[]>([]);
  const [range, setRange] = useState<Record<Range, string>>({ pmin: '', pmax: '', amin: '', amax: '', dmax: '' });
  const [bed, setBed] = useState<number | undefined>(undefined);
  const [unitsOnly, setUnitsOnly] = useState(false);
  const [report, setReport] = useState<'closed' | 'open' | 'done' | 'again'>('closed');
  const [reportError, setReportError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  // The first answer's token and log id ride along on every later page, sort and filter, so the question is read and logged once.
  const link = useRef<{ token?: string; logId?: string }>({ token: initial?.token ?? undefined, logId: initial?.log_id ?? undefined });
  const typed = useDebounced(range, 500);
  const filters: ProjectFilters = { ...Object.fromEntries(RANGES.map((k) => [k, numberOf(typed[k])]).filter(([, v]) => v !== undefined)), ...(bed ? { bed } : {}) };
  const active = Object.keys(filters).length > 0;
  const seeded = Boolean(initial && page === 1 && sort === 'best' && !drop.length && !active && !unitsOnly);
  const r = useQuery({
    queryKey: ['askResults', q, page, sort, drop.join(','), JSON.stringify(filters), unitsOnly],
    queryFn: async () => {
      const res = await api.askResults({ q, page, sort, drop, ...filters, ...(unitsOnly ? { units: true } : {}), ...link.current });
      if (!link.current.token && res.token) link.current = { token: res.token, logId: res.log_id ?? undefined };
      return res;
    },
    initialData: seeded ? (initial ?? undefined) : undefined,
    enabled: !seeded,
    placeholderData: keepPreviousData,
  });
  if (showStatus && r.isError) return <ErrorView message={errorText(r.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => r.refetch()} />;
  if (showStatus && r.isPending) return <Loading label={t(lang, 'loading')} />;
  if (!showStatus && r.isError && !r.data) return <Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(r.error, lang)}</Text>;
  if (!r.data || (!r.data.projects.length && !(r.data.incomplete_projects?.length) && !drop.length && !active)) return showStatus ? <EmptyView title={T.noMatch} icon="search" actionLabel={t(lang, 'retry')} onAction={() => { r.refetch(); }} /> : null;
  const d = r.data;
  const reset = () => setPage(1);
  // What the broker does next goes to the search log; a failure never shows.
  const log = (action: AskAction, detail?: string) => { const id = link.current.logId ?? d.log_id; if (id) api.askAction(id, action, detail)?.catch?.(() => undefined); };
  const sendReport = async () => {
    const id = link.current.logId ?? d.log_id;
    if (!id) return;
    setReportError(null);
    try { await api.askReport(id, note.trim()); setReport('done'); } catch (e) { const again = e instanceof ApiClientError && e.status === 409; setReport(again ? 'again' : 'open'); if (!again) setReportError(errorText(e, lang)); }
  };
  const box = (k: Range, label: string) => (
    <View style={styles.flex} key={k}><Field testID={`ask-${k}`} label={label} value={withCommas(range[k])} onChangeText={(v) => { setRange({ ...range, [k]: plain(v) }); reset(); }} onEndEditing={() => log('filter', k)} keyboardType="number-pad" /></View>
  );
  return (
    <View testID="ask-results" style={styles.wrap}>
      <Text style={[styles.title, { color: colors.text }]}>{T.askResults}</Text>
      {!hideAnswerLine && d.answer_line ? <Text testID="ask-line" style={{ color: colors.text }}>{d.answer_line}</Text> : null}
      <Count projects={d.total_projects} options={d.total_options ?? d.total_offers} lang={lang} />
      {d.chips.length ? (
        <View style={styles.chips}>
          {d.chips.map((c) => (
            <PressableScale soft key={c.key} testID={`ask-chip-${c.key}`} accessibilityRole="button" accessibilityLabel={fill(T.removeChip, { s: chipLabel(c, lang) })} onPress={() => { log('chip_drop', c.key); setDrop([...drop, c.key]); reset(); }} style={[styles.chip, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={{ color: colors.text }}>{chipLabel(c, lang)}  ×</Text>
            </PressableScale>
          ))}
        </View>
      ) : null}
      <Text style={[styles.label, { color: colors.muted }]}>{T.sortBy}</Text>
      <Chips<ProjectSort> animateFilter testID="ask-sort" value={sort} options={SORTS.map((s) => ({ value: s, label: T[SORT_KEY[s]] }))} onChange={(v) => { log('sort', v); setSort(v); reset(); }} />
      <View testID="ask-filters" style={styles.filters}>
        <Text style={[styles.label, { color: colors.muted }]}>{T.priceRange}</Text>
        <View style={styles.row}>{box('pmin', T.min)}{box('pmax', T.max)}</View>
        <Text style={[styles.label, { color: colors.muted }]}>{T.areaRange}</Text>
        <View style={styles.row}>{box('amin', T.min)}{box('amax', T.max)}</View>
        {box('dmax', T.maxDown)}
        <View style={styles.row}>
          <Text style={[styles.flex, { color: colors.text }]}>{T.unitsOnly}</Text>
          <BusySwitch testID="ask-units" value={unitsOnly} onValueChange={(v) => { log('filter', 'units'); setUnitsOnly(v); reset(); }} />
        </View>
        <Text style={[styles.label, { color: colors.muted }]}>{T.bedrooms}</Text>
        <Chips<string> animateFilter testID="ask-bed" value={bed ? String(bed) : ''} options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))} onChange={(v) => { log('filter', 'bed'); setBed(bed === Number(v) ? undefined : Number(v)); reset(); }} />
      </View>
      {d.projects.length ? d.projects.map((p, i) => (
        <ProjectCardView key={p.id ?? `${p.name}-${i}`} p={p} lang={lang} onOpen={p.id && onOpenProject ? () => { log('open', p.id); onOpenProject(p.id as string, p.name); } : undefined} onSend={() => log('send', p.id)} />
      )) : <Text testID="ask-none" style={{ color: colors.muted }}>{d.incomplete_projects?.length ? T.noExactWithIncomplete : T.noResults}</Text>}
      {d.incomplete_projects?.length ? (
        <View testID="ask-incomplete" style={styles.wrap}>
          <Text style={[styles.title, { color: colors.text }]}>{`${T.incompleteHeading} (${d.total_incomplete ?? d.incomplete_projects.length})`}</Text>
          <Text style={[styles.label, { color: colors.muted }]}>{T.incompleteNote}</Text>
          {d.incomplete_projects.map((p, i) => (
            <View key={`inc-${p.id ?? `${p.name}-${i}`}`} style={styles.incompleteItem}>
              {p.missing?.length ? (
                <Text testID="ask-missing" style={[styles.label, { color: colors.muted }]}>
                  {`${T.missingLabel}: ${p.missing.map((k) => (T as Record<string, string>)[`m_${k}`] ?? k).join(t(lang, 'iA_plSep'))}`}
                </Text>
              ) : null}
              <ProjectCardView p={p} lang={lang} onOpen={p.id && onOpenProject ? () => { log('open', p.id); onOpenProject(p.id as string, p.name); } : undefined} onSend={() => log('send', p.id)} />
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.filters}>
        {report === 'closed' ? <Button testID="ask-wrong" variant="secondary" label={T.wrongResults} onPress={() => setReport('open')} /> : null}
        {report === 'open' ? (
          <>
            <Field testID="ask-report-note" label={T.reportNote} value={note} onChangeText={setNote} multiline />
            {reportError ? <Text testID="ask-report-error" accessibilityRole="alert" style={{ color: colors.danger }}>{reportError}</Text> : null}
            <Button testID="ask-report-send" label={T.reportSend} onPress={sendReport} />
          </>
        ) : null}
        {report === 'done' ? <Text testID="ask-report-done" style={{ color: colors.accentText }}>{T.reportDone}</Text> : null}
        {report === 'again' ? <Text style={{ color: colors.muted }}>{T.reportAgain}</Text> : null}
      </View>
      <Pager page={d.page} pages={d.pages} onPage={(n) => { log('page', String(n)); setPage(n); }} lang={lang} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  title: { fontSize: typeScale.body.fontSize, fontWeight: '800' },
  label: { fontSize: typeScale.bodySm.fontSize, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, minHeight: 44, justifyContent: 'center' },
  filters: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  incompleteItem: { gap: spacing.xs },
});

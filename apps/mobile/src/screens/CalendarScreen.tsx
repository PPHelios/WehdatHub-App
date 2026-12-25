import React, { useMemo } from 'react';
import { PressableScale } from '../components/PressableScale';
import { ActivityIndicator, SectionList, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE } from '@wehdathub/shared';
import type { ApiViewing } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { Pill } from '../components/Pill';
import { useShowingResult } from '../components/ShowingResultsPanel';
import { errorText } from '../errors';
import { t } from '../i18n';
import { useRights } from '../rights';
import { openAssistant } from '../searchLink';
import { VIEWING_STATUS, labelOf } from '../unitOptions';
import type { RootStackParams } from '../navigation';
import { Columns, inRows, useColumns } from '../layout';
import { radius, spacing, useTheme } from '../theme';
import { sx } from '../sharedStyles';

/** The same status tones as the web calendar (routes/leads.js statusTone). */
const SHOWING_TONE: Record<string, 'neutral' | 'warn' | 'ok' | 'bad'> = { proposed: 'neutral', confirmed: 'ok', reschedule: 'warn', attended: 'ok', no_show: 'bad', cancelled: 'neutral' };
const PAGE_SIZE = 200;

/** Viewings grouped by day, soonest first. */
export function groupByDay(items: ApiViewing[], lang: 'ar' | 'en'): { title: string; data: ApiViewing[] }[] {
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' });
  const out: { title: string; data: ApiViewing[] }[] = [];
  for (const v of items) {
    const title = fmt.format(new Date(v.startsAt));
    const last = out[out.length - 1];
    if (last && last.title === title) last.data.push(v);
    else out.push({ title, data: [v] });
  }
  return out;
}

export function CalendarScreen() {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const rights = useRights();
  const columns = useColumns();
  const { tomorrow, from, to, broker, label, homeQueue, scope } = useRoute<RouteProp<RootStackParams, 'Calendar'>>().params ?? {};
  // From an answer (from/to): the very rows it counted. Otherwise the caller's own paginated calendar.
  const q = useInfiniteQuery({
    queryKey: ['viewings', Boolean(tomorrow), from, to, broker, homeQueue, scope],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => (
      homeQueue ? api.viewings({ homeQueue, scope, broker })
        : from ? api.viewings({ all: true, from, to, broker })
          : tomorrow ? api.viewings({ tomorrow: true, calls: true, limit: PAGE_SIZE, offset: pageParam })
            : api.viewings({ calls: true, limit: PAGE_SIZE, offset: pageParam })
    ),
    getNextPageParam: (last, pages) => (last.hasMore ? pages.reduce((n, p) => n + p.items.length, 0) : undefined),
  });
  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: ApiViewing[] = [];
    for (const p of q.data?.pages ?? []) {
      for (const v of p.items) {
        if (!seen.has(v.id)) {
          seen.add(v.id);
          out.push(v);
        }
      }
    }
    return out;
  }, [q.data]);
  const showing = useShowingResult(lang);
  const heading = label ?? (tomorrow ? (lang === 'ar' ? 'مواعيد بكرة' : 'Tomorrow’s showings and calls') : undefined);
  if (q.isPending) return <Loading kind="people" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const sections = groupByDay(items, lang).map((day) => ({ ...day, data: inRows(day.data, columns) }));
  const time = (iso: string) => new Date(iso).toLocaleTimeString(lang === 'ar' ? AR_LOCALE : 'en-GB', { hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' });
  return (
    <>
    <SectionList
      style={{ backgroundColor: colors.bg }}
      sections={sections}
      keyExtractor={(row) => row[0].id}
      refreshing={q.isRefetching && !q.isFetchingNextPage}
      onRefresh={() => { q.refetch(); }}
      onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage && !q.isFetchNextPageError) void q.fetchNextPage(); }}
      onEndReachedThreshold={0.5}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={heading ? <View>
        <Text testID="calendar-heading" style={[styles.day, { color: colors.text }]}>{heading} · {items.length}{q.hasNextPage ? '+' : ''}</Text>
        {homeQueue === 'overdue' ? <Text variant="bodySm" style={[styles.hint, { color: colors.muted }]}>{t(lang, 'shShowingOverdueHint')}</Text> : null}
      </View> : undefined}
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={colors.primaryInk} /> : q.isFetchNextPageError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.fetchNextPage(); }} /> : undefined}
      ListEmptyComponent={<EmptyView title={t(lang, 'noViewings')} icon="calendar" actionLabel={t(lang, rights.leads ? 'leadsTab' : 'askAssistant')} onAction={() => (rights.leads ? nav.navigate('LeadsList') : openAssistant(nav))} />}
      renderSectionHeader={({ section }) => <Text style={[styles.day, { color: colors.muted }]}>{section.title}</Text>}
      renderItem={({ item: row }) => (
        <Columns columns={columns}>{row.map((item) => (
        <View key={item.id} style={[styles.card, elev('md'), { backgroundColor: colors.card, borderColor: colors.border }]}>
          <PressableScale soft testID={`viewing-${item.id}`} accessibilityRole="button" onPress={() => nav.navigate('Lead', { ref: item.leadRef })} style={styles.details}>
            <View style={styles.row}>
              <Text variant="body" weight="bold" style={{ color: colors.primaryInk }}>{time(item.startsAt)}</Text>
              <Text style={[styles.flex, [{ color: colors.text }, sx.fontWeight700]]}>{item.leadName || item.leadRef}</Text>
            </View>
            {item.unitCode || item.place || item.brokerName ? <Text style={{ color: colors.muted }}>{[item.brokerName, item.unitCode, item.place].filter(Boolean).join(' · ')}</Text> : null}
            {/* Under the details, as on the web's narrow calendar, so a long status never squeezes the name. */}
            {item.kind === 'call' ? <Pill testID={`viewing-status-${item.id}`} tone="neutral" label={lang === 'ar' ? 'مكالمة متابعة' : 'Follow-up call'} />
              : item.status ? <Pill testID={`viewing-status-${item.id}`} tone={SHOWING_TONE[item.status] ?? 'neutral'} label={`${item.kind === 'showing' ? (lang === 'ar' ? 'معاينة · ' : 'Showing · ') : ''}${labelOf(VIEWING_STATUS, item.status, lang) ?? item.status}`} /> : null}
          </PressableScale>
          {homeQueue === 'overdue' ? showing.buttons(item) : null}
        </View>
        ))}</Columns>
      )}
    />
    {showing.sheet}
    </>
  );
}

const styles = StyleSheet.create({
  day: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm, fontWeight: '700' },
  hint: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  footer: { padding: spacing.lg },
  card: { marginHorizontal: spacing.lg, marginBottom: spacing.sm, borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.xs },
  details: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});

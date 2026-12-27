import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { OWNER_AGENCY_FILTERS, type Lang, type OwnerAgencyFilter, type OwnerAgencyRow } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { AppText as Text } from '../../components/AppText';
import { FilterChip } from '../../components/FilterChip';
import { PressableScale } from '../../components/PressableScale';
import { SearchBar } from '../../components/SearchBar';
import { StatusLine } from '../../components/SectionCard';
import { EmptyView, ErrorView, Loading } from '../../components/StateViews';
import { StatusBanner } from '../../components/StatusBanner';
import { Tag } from '../../components/Tag';
import { dayText } from '../../dates';
import { errorText } from '../../errors';
import { t } from '../../i18n';
import { counted, egp, num, planName, reasonText, type OwnerTabParams } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { radius, spacing, useTheme } from '../../theme';
import { useDebounced } from '../../useDebounced';
import { HealthPill, Muted, ownerOnly, ownerStyles, useOwnerNav, usePull, LinkRow } from './parts';

const known = (f: string | undefined): OwnerAgencyFilter => ((OWNER_AGENCY_FILTERS as readonly string[]).includes(f ?? '') ? (f as OwnerAgencyFilter) : 'all');

const AgencyCard = React.memo(function Agency({ a, lang, onOpen }: { a: OwnerAgencyRow; lang: Lang; onOpen: (a: OwnerAgencyRow) => void }) {
  const { colors } = useTheme();
  const until = a.until ? odt(lang, 'until', { d: dayText(lang, a.until) }) : null;
  return (
    <PressableScale soft testID={`agency-${a.id}`} accessibilityRole="button" onPress={() => onOpen(a)} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text variant="body" weight="bold" style={{ color: colors.text }}>{a.name}</Text>
      <View style={ownerStyles.tags}>
        <HealthPill health={a.health} lang={lang} />
        {a.suspended ? <StatusLine label={odt(lang, 'suspended')} tone="critical" icon="ban" /> : null}
        {a.isTest ? <Tag label={odt(lang, 'test')} tone="warn" /> : null}
      </View>
      <Muted>{[planName(lang, a.plan), labelOf(lang, 'src', a.source), until, a.monthlyEgp > 0 ? odt(lang, 'perMonth', { n: egp(lang, a.monthlyEgp) }) : null].filter(Boolean).join(' · ')}</Muted>
      <Muted>{[odt(lang, 'people', { a: num(a.activeWeek), b: num(a.brokers) }), counted(lang, a.units, 'unit'), odt(lang, 'leads30', { n: counted(lang, a.leads30, 'lead') })].join(' · ')}</Muted>
      {a.reasons.map((r) => <Text key={r.id} variant="bodySm" weight="bold" style={{ color: a.health === 'risk' ? colors.badInk : colors.warnInk }}>{reasonText(lang, r)}</Text>)}
    </PressableScale>
  );
});

/** Every agency, the ones at risk first. A tile on Today opens it with its own filter on. */
export const OwnerAgenciesScreen = ownerOnly(function OwnerAgencies() {
  const { colors } = useTheme();
  const lang = currentLang();
  const navigate = useOwnerNav();
  const asked = useRoute().params as OwnerTabParams;
  const [filter, setFilter] = useState(() => known(asked?.filter));
  const [text, setText] = useState('');
  // A tile or an alert names the filter it wants, also when this tab is already open; an old search must not hide its agencies.
  useEffect(() => { if (asked?.at) { setFilter(known(asked.filter)); setText(''); } }, [asked?.at]); // eslint-disable-line react-hooks/exhaustive-deps -- `at` stands for the whole request
  const search = useDebounced(text.trim());
  const q = useQuery({
    queryKey: ['platform', 'agencies', filter, search],
    queryFn: ({ signal }) => api.platformAgencies(filter, search, signal),
    // Keep the rows while typing, but never show one filter's agencies under another's name.
    placeholderData: (before, last) => (last?.queryKey[2] === filter ? before : undefined),
  });
  const counts = useRef<Partial<Record<OwnerAgencyFilter, number>>>({});
  if (q.data) counts.current = q.data.counts;
  const pull = usePull(q.refetch);
  const open = useCallback((a: OwnerAgencyRow) => navigate('OwnerAgency', { id: a.id, name: a.name }), [navigate]);
  const row = useCallback(({ item }: { item: OwnerAgencyRow }) => <AgencyCard a={item} lang={lang} onOpen={open} />, [lang, open]);
  return (
    <FlatList
      testID="owner-agencies"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      data={q.data?.items ?? []}
      keyExtractor={(a) => a.id}
      renderItem={row}
      refreshControl={<RefreshControl {...pull} />}
      ListHeaderComponent={(
        <View style={ownerStyles.gap}>
          <SearchBar testID="agency-search" placeholder={odt(lang, 'searchAgency')} value={text} onChangeText={setText} loading={Boolean(text) && q.isFetching} returnKeyType="search" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
            {OWNER_AGENCY_FILTERS.filter((f) => f !== 'low_credits' || f === filter).map((f) => (
              <FilterChip key={f} testID={`filter-${f}`} label={labelOf(lang, 'f', f)} count={counts.current[f] === undefined ? undefined : num(counts.current[f])} selected={f === filter} onPress={() => setFilter(f)} />
            ))}
          </ScrollView>
          <LinkRow testID="owner-agencies-new" first title={odt(lang, 'newAgency')} onPress={() => navigate('OwnerNewAgency')} />
          <LinkRow testID="owner-agencies-deletions" first title={odt(lang, 'deletions')} onPress={() => navigate('OwnerDeletions')} />
          {q.isError && q.data ? <StatusBanner tone="warn" message={odt(lang, 'stale')} /> : null}
        </View>
      )}
      ListEmptyComponent={q.isPending ? <Loading kind="rows" label={t(lang, 'loading')} />
        : !q.data ? <ErrorView message={errorText(q.error, lang, 'server')} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />
        : <EmptyView icon="building" title={odt(lang, 'noAgencies')} actionLabel={odt(lang, filter === 'all' && !text ? 'refresh' : 'clearFilters')}
            onAction={() => { if (filter === 'all' && !text) pull.onRefresh(); else { setFilter('all'); setText(''); } }} />}
    />
  );
});

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 },
  chips: { gap: spacing.sm },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.lg, gap: spacing.xs },
});

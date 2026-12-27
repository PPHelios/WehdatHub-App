import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import type { OwnerProblem, OwnerProblemKind } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { Chips } from '../../components/Chips';
import { HubTabs } from '../../components/HubTabs';
import { EmptyView, ErrorView, Loading } from '../../components/StateViews';
import { StatusBanner } from '../../components/StatusBanner';
import { errorText } from '../../errors';
import { t } from '../../i18n';
import type { OwnerTabParams } from '../../ownerDash';
import { odt } from '../../ownerDashText';
import { spacing, useTheme } from '../../theme';
import { LinkRow, ProblemCard, ownerOnly, ownerStyles, useOwnerNav, usePull } from './parts';

const kindOf = (f: string | undefined): OwnerProblemKind => (/^report/.test(f ?? '') ? 'report' : /^slow/.test(f ?? '') ? 'slow' : 'error');

/** Errors people hit, reports they sent and slow pages, those that touch most people first. */
export const OwnerProblemsScreen = ownerOnly(function OwnerProblems() {
  const { colors } = useTheme();
  const lang = currentLang();
  const navigate = useOwnerNav();
  const asked = useRoute().params as OwnerTabParams;
  const [kind, setKind] = useState(() => kindOf(asked?.filter));
  const [state, setState] = useState<'open' | 'closed'>('open');
  useEffect(() => { if (asked?.at) { setKind(kindOf(asked.filter)); setState('open'); } }, [asked?.at]); // eslint-disable-line react-hooks/exhaustive-deps -- `at` stands for the whole request
  const q = useQuery({ queryKey: ['platform', 'problems', state, kind], queryFn: ({ signal }) => api.platformProblems(state, kind, signal) });
  const pull = usePull(q.refetch);
  const agency = useCallback((id: string, name: string) => navigate('OwnerAgency', { id, name }), [navigate]);
  const row = useCallback(({ item }: { item: OwnerProblem }) => <ProblemCard p={item} lang={lang} page="problems" onAgency={agency} />, [lang, agency]);
  return (
    <FlatList
      testID="owner-problems"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.list}
      data={q.data?.items ?? []}
      keyExtractor={(p) => p.key}
      renderItem={row}
      refreshControl={<RefreshControl {...pull} />}
      ListHeaderComponent={(
        <View style={ownerStyles.gap}>
          <LinkRow testID="owner-inbox-announce" first title={odt(lang, 'announce')} detail={odt(lang, 'announceHint')} onPress={() => navigate('OwnerAnnounce')} />
          <HubTabs<OwnerProblemKind> active={kind} onSelect={setKind} tabs={[
            { id: 'error', label: odt(lang, 'errors'), count: q.data?.counts.errors },
            { id: 'report', label: odt(lang, 'reports'), count: q.data?.counts.reports },
            { id: 'slow', label: odt(lang, 'slowPages'), count: q.data?.counts.slow },
          ]} />
          <Chips<'open' | 'closed'> soft value={state} onChange={setState} options={[{ value: 'open', label: odt(lang, 'openTab') }, { value: 'closed', label: odt(lang, 'closedTab') }]} />
          {q.isError && q.data ? <StatusBanner tone="warn" message={odt(lang, 'stale')} /> : null}
        </View>
      )}
      ListEmptyComponent={q.isPending ? <Loading kind="rows" label={t(lang, 'loading')} />
        : !q.data ? <ErrorView message={errorText(q.error, lang, 'server')} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />
        : <EmptyView icon="check" title={odt(lang, state === 'open' ? 'noProblems' : 'noClosed')} actionLabel={odt(lang, 'refresh')} onAction={pull.onRefresh} />}
    />
  );
});

const styles = StyleSheet.create({ list: { padding: spacing.lg, gap: spacing.md, flexGrow: 1 } });

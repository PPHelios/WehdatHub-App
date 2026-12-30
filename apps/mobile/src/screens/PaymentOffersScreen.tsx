import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { currentLang } from '../auth';
import { Chips } from '../components/Chips';
import { PaymentOfferRow } from '../components/PaymentOfferRow';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { isSoloWorkspace, useRightsState } from '../rights';
import { py } from '../paymentText';
import { spacing, useTheme } from '../theme';

/** Payment offers, newest first, with the ones waiting for approval on their own. */
export function PaymentOffersScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = py(lang);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const params = useRoute<RouteProp<RootStackParams, 'PaymentOffers'>>().params;
  const { workspace } = useRightsState();
  const solo = isSoloWorkspace(workspace);
  const [filter, setFilter] = useState<'all' | 'needs_approval'>(params?.status === 'needs_approval' && !solo ? 'needs_approval' : 'all');
  const filters = { lead: params?.lead, unit: params?.unit, project: params?.project, ...(filter === 'all' ? {} : { status: filter }) };
  const q = useInfiniteQuery({
    queryKey: ['paymentOffers', 'list', filters],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => api.paymentOffers({ ...filters, page: pageParam }, signal),
    getNextPageParam: (last, all) => (last.items.length && all.reduce((n, p) => n + p.items.length, 0) < last.total ? all.length + 1 : undefined),
  });
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      {!solo ? (
        <View style={styles.pad}>
          <Chips<'all' | 'needs_approval'> testID="offers-filter" value={filter} onChange={setFilter} options={[{ value: 'all', label: s.all }, { value: 'needs_approval', label: s.waiting }]} />
        </View>
      ) : null}
      {q.isPending ? <Loading kind="lines" label={t(lang, 'loading')} /> : q.isError && !q.data ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} /> : (
        <FlashList
          data={items}
          keyExtractor={(o) => o.id}
          onRefresh={() => { void q.refetch(); }}
          refreshing={q.isRefetching && !q.isFetchingNextPage}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          ListEmptyComponent={<EmptyView title={s.noOffers} icon="card" actionLabel={t(lang, 'openUnits')} onAction={() => nav.navigate('UnitsList')} />}
          renderItem={({ item }) => <View style={styles.item}><PaymentOfferRow offer={item} lang={lang} onPress={() => nav.navigate('PaymentOffer', { id: item.id })} /></View>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: spacing.lg, paddingBottom: spacing.sm },
  item: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
});

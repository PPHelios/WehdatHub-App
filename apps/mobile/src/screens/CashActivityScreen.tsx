import React from 'react';
import { ActivityIndicator, FlatList } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Card } from '../components/Card';
import { ErrorView } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing } from '../theme';

export function CashActivityScreen() {
  const { metric, from, to } = useRoute<RouteProp<RootStackParams, 'CashActivity'>>().params;
  const lang = currentLang();
  const q = useInfiniteQuery({
    queryKey: ['cashActivity', metric, from, to],
    queryFn: ({ pageParam }) => api.cashActivity(metric, from, to, pageParam),
    initialPageParam: 0,
    getNextPageParam: (page, pages) => page.more ? pages.length * 30 : undefined,
  });
  if (q.isPending) return <ActivityIndicator accessibilityLabel={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} />;
  const format = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  return <FlatList
    testID="cash-activity-list"
    contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
    ListHeaderComponent={<Text weight="bold">{format.format(new Date(from))} · {format.format(new Date(to))}</Text>}
    data={q.data.pages.flatMap((page) => page.items)}
    keyExtractor={(row) => row.id}
    onEndReached={() => { if (q.hasNextPage && !q.isFetching && !q.isFetchNextPageError) void q.fetchNextPage({ cancelRefetch: false }); }}
    ListFooterComponent={q.isFetchNextPageError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.fetchNextPage({ cancelRefetch: false })} /> : undefined}
    renderItem={({ item }) => <Card style={{ padding: spacing.md, gap: spacing.xs }}>
      <Text weight="bold">{item.amount} {item.currency}</Text>
      <Text variant="caption">{item.day} · {item.ref}</Text>
    </Card>}
  />;
}

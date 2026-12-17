import React from 'react';
import { currencyLabel } from '@wehdathub/shared';
import { ActivityIndicator, FlatList, Pressable } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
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
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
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
    ListHeaderComponent={<Text weight="bold">{format.format(new Date(from))} · {format.format(new Date(new Date(to).getTime() - 1))}</Text>}
    data={q.data.pages.flatMap((page) => page.items)}
    ListEmptyComponent={<Text testID="cash-activity-empty" style={{ padding: spacing.lg }}>{t(lang, 'cashEmpty')}</Text>}
    keyExtractor={(row) => row.id}
    onEndReached={() => { if (q.hasNextPage && !q.isFetching && !q.isFetchNextPageError) void q.fetchNextPage({ cancelRefetch: false }); }}
    ListFooterComponent={q.isFetchNextPageError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.fetchNextPage({ cancelRefetch: false })} /> : undefined}
    renderItem={({ item }) => {
      const ref = String(item.ref).startsWith('D-') ? String(item.ref) : `D-${String(item.ref).padStart(4, '0')}`;
      return <Pressable accessibilityRole="button" accessibilityLabel={ref} onPress={() => nav.navigate('Deals', { moneyRef: ref })}>
        <Card style={{ padding: spacing.md, gap: spacing.xs }}>
          <Text weight="bold">{Number(item.amount).toLocaleString('en-US')} {currencyLabel(item.currency, lang)}</Text>
          <Text variant="caption">{item.day} · {ref}</Text>
        </Card>
      </Pressable>;
    }}
  />;
}

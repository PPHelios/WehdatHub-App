import React from 'react';
import { PressableScale } from '../components/PressableScale';
import { AR_LOCALE, currencyLabel } from '@wehdathub/shared';
import { FlatList, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Card } from '../components/Card';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';

export function CashActivityScreen() {
  const { metric, from, to } = useRoute<RouteProp<RootStackParams, 'CashActivity'>>().params;
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const q = useInfiniteQuery({
    queryKey: ['cashActivity', metric, from, to],
    queryFn: ({ pageParam }) => api.cashActivity(metric, from, to, pageParam),
    initialPageParam: 0,
    getNextPageParam: (page, pages) => page.more ? pages.length * 30 : undefined,
  });
  if (q.isPending) return <View style={[styles.screen, { backgroundColor: colors.bg }]}><Loading kind="rows" label={t(lang, 'loading')} /></View>;
  if (q.isError && !q.data) return <View style={[styles.screen, { backgroundColor: colors.bg }]}><ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} /></View>;
  const format = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  return <FlatList
    testID="cash-activity-list"
    style={{ backgroundColor: colors.bg }}
    contentContainerStyle={styles.content}
    ListHeaderComponent={<Text variant="heading" style={{ color: colors.text }}>{format.format(new Date(from))} · {format.format(new Date(new Date(to).getTime() - 1))}</Text>}
    data={q.data.pages.flatMap((page) => page.items)}
    ListEmptyComponent={(
      <View testID="cash-activity-empty" style={styles.empty}>
        <EmptyView icon="money" title={t(lang, 'cashEmpty')} actionLabel={t(lang, 'back')} onAction={() => nav.goBack()} />
      </View>
    )}
    keyExtractor={(row) => row.id}
    onEndReached={() => { if (q.hasNextPage && !q.isFetching && !q.isFetchNextPageError) void q.fetchNextPage({ cancelRefetch: false }); }}
    ListFooterComponent={q.isFetchNextPageError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.fetchNextPage({ cancelRefetch: false })} /> : undefined}
    renderItem={({ item }) => {
      const ref = String(item.ref).startsWith('D-') ? String(item.ref) : `D-${String(item.ref).padStart(4, '0')}`;
      return <PressableScale soft accessibilityRole="button" accessibilityLabel={ref} onPress={() => nav.navigate('Deals', { moneyRef: ref })}>
        <Card style={styles.card}>
          <Text variant="heading" style={{ color: colors.text }}>{Number(item.amount).toLocaleString('en-US')} {currencyLabel(item.currency, lang)}</Text>
          <Text variant="caption" style={{ color: colors.muted }}>{item.day} · {ref}</Text>
        </Card>
      </PressableScale>;
    }}
  />;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, padding: spacing.lg, gap: spacing.sm },
  empty: { flex: 1, justifyContent: 'center' },
  card: { padding: spacing.md, gap: spacing.xs },
});

import React from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { radius, spacing, useTheme } from '../theme';

/** Leases being tracked (own, the team's for a team lead, all for managers), soonest end first. Tap opens the unit's lease card. */
export function LeasesScreen() {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const params = useRoute().params as RootStackParams['Leases'];
  const expired = Boolean(params?.expired);
  const soon = Boolean(params?.soon);
  const q = useInfiniteQuery({
    queryKey: ['leases', expired, soon], initialPageParam: 0,
    queryFn: ({ pageParam }) => api.leases(soon, expired, pageParam),
    getNextPageParam: (page) => page.nextOffset ?? undefined,
  });
  if (q.isPending) return <Loading label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const items = [...new Map(q.data.pages.flatMap((page) => page.items).map((item) => [item.code, item])).values()];
  return (
    <FlatList
      testID="leases-list"
      style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}
      data={items} keyExtractor={(z) => z.code}
      refreshing={q.isRefetching} onRefresh={() => { void q.refetch(); }}
      onEndReached={() => { if (q.hasNextPage && !q.isFetching && !q.isFetchNextPageError) void q.fetchNextPage({ cancelRefetch: false }); }}
      ListFooterComponent={q.isFetchNextPageError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.fetchNextPage({ cancelRefetch: false }); }} /> : undefined}
      ListHeaderComponent={expired || soon ? <View style={styles.header}>
        {expired ? <Text weight="bold">{lang === 'ar' ? 'عقود إيجار منتهية للمراجعة' : 'Expired leases to review'}</Text> : null}
        {soon ? <Text weight="bold">{lang === 'ar' ? 'عقود قربت تخلص (خلال 90 يوم)' : 'Leases ending within 90 days'}</Text> : null}
      </View> : undefined}
      ListEmptyComponent={<EmptyView title={t(lang, 'leasesEmpty')} icon="key" actionLabel={t(lang, 'openUnits')} onAction={() => nav.navigate('UnitsList')} />}
      renderItem={({ item: z }) => (
        <Pressable testID={`lease-${z.code}`} accessibilityRole="button" onPress={() => nav.navigate('Unit', { code: z.code })} style={[styles.card, elev('md'), { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.row}>
            <Text variant="body" weight="bold" style={{ color: colors.text }}>{z.code}</Text>
            <Text style={{ color: z.done ? colors.muted : z.daysLeft <= 60 ? colors.danger : colors.accentInk, fontWeight: '700' }}>{z.done ? '✅' : `${z.daysLeft} ${t(lang, 'daysN')}`}</Text>
          </View>
          <Text style={{ color: colors.muted }}>{[z.tenant_name, z.broker_name, z.end].filter(Boolean).join(' · ')}</Text>
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.xl, gap: spacing.md },
  header: { gap: spacing.md },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});

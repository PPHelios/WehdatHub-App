import { AR_LOCALE } from '@wehdathub/shared';
import React from 'react';
import { PressableScale } from './PressableScale';
import { FlatList, View } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { HomeColdOutputs, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { Button } from './Button';
import { toast } from './Toast';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { isSoloWorkspace, useRightsState } from '../rights';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { HomeRow } from './HomeRow';
import { ErrorView, Loading } from './StateViews';

const label = (lang: Lang, kind: 'lead_created' | 'unit_created') => kind === 'lead_created'
  ? t(lang, 'iA_ccoLeads')
  : t(lang, 'iA_ccoUnits');

export function ColdCallOutputCards({ data, lang }: { data?: HomeColdOutputs | null; lang: Lang }) {
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  if (!data || (!data.leads && !data.units)) return null;
  const cards = [
    { kind: 'lead_created', total: data.leads },
    { kind: 'unit_created', total: data.units },
  ] as const;
  return <>{cards.map(({ kind, total }) => (
    <View key={kind} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View style={{ flex: 1 }}>
        <HomeRow icon="phone" title={label(lang, kind)} value={String(total)} onPress={() =>
          nav.navigate('ColdCallOutputs', { kind, scope: data.scope, from: data.from, to: data.to })} />
      </View>
      <PressableScale soft accessibilityRole="button" accessibilityLabel={t(lang, 'iA_ccoAbout').replace('{x}', label(lang, kind))}
        hitSlop={10} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }} onPress={() => toast(label(lang, kind) + '\n' + t(lang, 'hxColdOutputsExplain'))}>
        <Text style={{ color: colors.primaryText }}>ⓘ</Text>
      </PressableScale>
    </View>
  ))}</>;
}

export function ColdCallOutputsScreen() {
  const params = useRoute<RouteProp<RootStackParams, 'ColdCallOutputs'>>().params;
  const lang = currentLang();
  const solo = isSoloWorkspace(useRightsState().workspace);
  const q = useInfiniteQuery({
    queryKey: ['coldCalls', 'outputs', params],
    queryFn: ({ pageParam }) => api.coldCallOutputs(params, pageParam),
    initialPageParam: 0,
    getNextPageParam: (page, pages) => page.more ? pages.length * 30 : undefined,
  });
  if (q.isPending) return <Loading kind="lines" label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} />;
  const format = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { dateStyle: 'medium', timeZone: 'Africa/Cairo' });
  return <FlatList
    contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
    ListHeaderComponent={<View style={{ gap: spacing.xs }}>
      <Text weight="bold">{label(lang, params.kind)}</Text>
      <Text variant="caption">{format.format(new Date(params.from))} · {format.format(new Date(new Date(params.to).getTime() - 1))}</Text>
    </View>}
    ListEmptyComponent={<Text>{t(lang, 'iA_ccoNone')}</Text>}
    ListFooterComponent={q.isFetchNextPageError ? <Button variant="secondary" size="sm" label={t(lang, 'retry')} onPress={() => q.fetchNextPage()} /> : undefined}
    data={q.data.pages.flatMap((page) => page.items)}
    keyExtractor={(row) => row.id}
    onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage && !q.isFetchNextPageError) void q.fetchNextPage(); }}
    renderItem={({ item }) => <Card style={{ padding: spacing.md, gap: spacing.xs }}>
      <Text weight="bold">{item.sheet}</Text>
      <Text variant="caption">{format.format(new Date(item.occurred_at))}{!solo && item.broker ? ' · ' + item.broker : ''}</Text>
    </Card>}
  />;
}

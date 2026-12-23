import React, { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { formatUnitPrice, type UnitReport } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Pill } from '../components/Pill';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { toast } from '../components/Toast';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { unitReportsOptions } from '../queries';
import { spacing, useTheme } from '../theme';

/** Open price / sold / unavailable reports, for managers and data entry. Closing one never edits the unit. */
export function UnitReportsScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const q = useInfiniteQuery(unitReportsOptions());
  const [busy, setBusy] = useState<string | null>(null);
  const close = async (id: string, status: 'resolved' | 'dismissed') => {
    setBusy(`${id}:${status}`);
    try {
      await api.resolveUnitReport(id, status);
    } catch (e) {
      toast(errorText(e, lang), true);
    }
    // Also after a failure: someone else may have closed it already.
    await qc.invalidateQueries({ queryKey: unitReportsOptions().queryKey });
    setBusy(null);
  };
  if (q.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const items: UnitReport[] = [...new Map(q.data.pages.flatMap((p) => p.items).map((r) => [r.id, r])).values()];
  return (
    <FlatList
      testID="unit-reports-list"
      style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}
      data={items} keyExtractor={(r) => r.id}
      refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => { void q.refetch(); }}
      onEndReached={() => { if (q.hasNextPage && !q.isFetching && !q.isFetchNextPageError) void q.fetchNextPage({ cancelRefetch: false }); }}
      ListHeaderComponent={items.length ? <Text variant="caption" style={{ color: colors.muted }}>{`${q.data.pages[0]?.total ?? 0} ${t(lang, 'urTotal')}`}</Text> : undefined}
      ListFooterComponent={q.isFetchNextPageError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.fetchNextPage({ cancelRefetch: false }); }} /> : q.isFetchingNextPage ? <Loading /> : undefined}
      ListEmptyComponent={<EmptyView icon="bell" title={t(lang, 'urEmpty')} actionLabel={t(lang, 'openUnits')} onAction={() => nav.goBack()} />}
      renderItem={({ item: r }) => (
        <Card>
          <View testID={`report-${r.id}`} style={styles.body}>
            <Text weight="bold" style={{ color: colors.text }}>{r.title ? `${r.code} · ${r.title}` : r.code}</Text>
            <Pill label={t(lang, `urKind_${r.kind}`)} tone="warn" />
            {r.suggested_price ? <Text style={{ color: colors.text }}>{`${t(lang, 'urPrice')}: ${formatUnitPrice(Number(r.suggested_price), { currency: r.suggested_currency, lang })}`}</Text> : null}
            {r.note ? <Text style={{ color: colors.text }}>{r.note}</Text> : null}
            <Text variant="caption" style={{ color: colors.muted }}>{`${t(lang, 'urBy')} ${r.reported_by_name}${r.report_count > 1 ? ` · ${t(lang, 'urTimes').replace('{n}', String(r.report_count))}` : ''}`}</Text>
            <Button size="sm" variant="secondary" testID={`report-open-${r.id}`} label={t(lang, 'leaseActionOpenUnit')} onPress={() => nav.navigate('Unit', { code: r.code })} />
            <Button size="sm" testID={`report-resolve-${r.id}`} label={t(lang, 'urResolve')} loading={busy === `${r.id}:resolved`} disabled={busy !== null} onPress={() => close(r.id, 'resolved')} />
            <Button size="sm" variant="quiet" testID={`report-dismiss-${r.id}`} label={t(lang, 'urDismiss')} loading={busy === `${r.id}:dismissed`} disabled={busy !== null} onPress={() => close(r.id, 'dismissed')} />
          </View>
        </Card>
      )}
    />
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md },
  body: { gap: spacing.sm },
});

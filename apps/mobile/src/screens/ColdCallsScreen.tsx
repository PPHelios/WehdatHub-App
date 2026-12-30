import React, { useCallback, useMemo, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ColdCallSheet } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { isSoloWorkspace, useRightsState } from '../rights';
import { AppText as Text } from '../components/AppText';
import { Chips } from '../components/Chips';
import { Button } from '../components/Button';
import { ColdCallImportSheet } from '../components/ColdCallImportSheet';
import { Chevron, Icon } from '../components/Icon';
import { Pill } from '../components/Pill';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { radius, spacing, useTheme } from '../theme';

type SheetStatusFilter = 'all' | 'active' | 'archived';

/** Cold Calling sheets index — browse sheets, open one to work numbers, or inspect status progress. */
export function ColdCallsScreen() {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const role = useAuth(s => s.broker?.role);
  const { workspace } = useRightsState();
  const personal = isSoloWorkspace(workspace) || role === 'broker' || role === 'agent';
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [status, setStatus] = useState<SheetStatusFilter>('active');
  const [showImport, setShowImport] = useState(false);

  const q = useInfiniteQuery({
    queryKey: ['coldCalls', 'sheets', status],
    queryFn: ({ pageParam }) => api.coldCallSheets(status, pageParam),
    initialPageParam: 0,
    // The server pages by 30; a full page means there may be older sheets.
    getNextPageParam: (page, pages) => (page.sheets.length >= 30 ? pages.length * 30 : undefined),
  });

  const sheets = useMemo(() => q.data?.pages.flatMap((p) => p.sheets) ?? [], [q.data]);
  const openSheet = useCallback(
    (s: ColdCallSheet) => nav.navigate('ColdCallSheet', { id: s.id, title: s.title, ...(personal && s.status === 'active' ? { personal: true } : {}) }),
    [nav, personal],
  );

  const renderItem = useCallback(
    ({ item }: { item: ColdCallSheet }) => {
      const total = item.visible_rows ?? item.total_rows;
      const unworked = item.unworked_count ?? 0;
      const converted = item.converted_count ?? 0;
      return (
        <PressableScale soft
          testID={`cc-sheet-${item.id}`}
          accessibilityRole="button"
          onPress={() => openSheet(item)}
          style={[
            styles.card,
            elev('sm'),
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
            <Icon name="phone" color={colors.primaryInk} size={20} />
          </View>
          <View style={styles.body}>
            <Text variant="body" weight="bold" style={{ color: colors.text }} numberOfLines={1}>{item.title}</Text>
            <View style={styles.metaRow}>
              <Pill label={lang === 'ar' && item.source_label === 'Cold Call' ? 'قائمة مكالمات' : item.source_label} tone="primary" />
              {item.sheet_kind && item.sheet_kind !== 'leads' ? <Pill label={t(lang, item.sheet_kind === 'owners' ? 'cc_kind_owners' : 'cc_kind_mixed')} /> : null}
              {item.status !== 'active' ? <Pill label={t(lang, 'archived')} /> : null}
            </View>
            <Text variant="caption" style={{ color: colors.muted }}>
              {unworked} {t(lang, 'cc_remaining')} · {converted} {t(lang, 'cc_converted')}{item.need_unit_count ? ` · ${item.need_unit_count} ${t(lang, 'cc_need_unit')}` : ''}{item.unit_collected_count ? ` · ${item.unit_collected_count} ${t(lang, 'cc_unit_collected')}` : ''} · {total} {t(lang, 'cc_total')}
            </Text>
          </View>
          <Chevron rtl={lang === 'ar'} color={colors.muted} />
        </PressableScale>
      );
    },
    [colors, elev, lang, openSheet],
  );

  const canUpload = !!q.data?.pages[0]?.canUpload;

  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={styles.header}>
        <Chips<SheetStatusFilter>
          testID="cc-sheets-status"
          options={[
            { value: 'active', label: t(lang, 'active') },
            { value: 'archived', label: t(lang, 'archived') },
            { value: 'all', label: t(lang, 'tabAll') },
          ]}
          value={status}
          onChange={setStatus}
        />
        {canUpload && sheets.length > 0 ? <Button label={lang === 'ar' ? 'ضيف شيت' : 'Add sheet'} onPress={() => setShowImport(true)} /> : null}
      </View>

      {showImport ? <ColdCallImportSheet lang={lang} onClose={() => setShowImport(false)} onImported={(sheet) => { setShowImport(false); void q.refetch(); openSheet(sheet); }} /> : null}
      <View style={styles.flex}>
        {q.isPending ? (
          <Loading kind="people" label={t(lang, 'loading')} />
        ) : q.isError ? (
          <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />
        ) : (
          <FlashList
            data={sheets}
            keyExtractor={(s) => s.id}
            renderItem={renderItem}
            contentContainerStyle={styles.list}
            refreshing={q.isRefetching}
            onRefresh={() => q.refetch()}
            onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) q.fetchNextPage(); }}
            ListEmptyComponent={
              status === 'archived' ? (
                <EmptyView
                  icon="phone"
                  title={lang === 'ar' ? 'مفيش شيتات في الأرشيف' : 'No archived sheets'}
                  actionLabel={t(lang, 'active')}
                  actionVariant="secondary"
                  onAction={() => setStatus('active')}
                />
              ) : (
                <EmptyView
                  icon="phone"
                  title={t(lang, 'cc_emptySheets')}
                  actionLabel={canUpload ? (lang === 'ar' ? 'ضيف شيت' : 'Add sheet') : status !== 'all' ? t(lang, 'tabAll') : undefined}
                  actionVariant={canUpload ? 'primary' : 'secondary'}
                  onAction={canUpload ? () => setShowImport(true) : status !== 'all' ? () => setStatus('all') : undefined}
                />
              )
            }
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm, gap: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.card,
    marginBottom: spacing.sm,
  },
  iconBox: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0, gap: spacing.xs },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});

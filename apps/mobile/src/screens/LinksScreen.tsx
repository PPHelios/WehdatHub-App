// Split out of DealsScreens: same code, smaller files.
import { PressableScale } from '../components/PressableScale';
import React, { memo, useCallback, useMemo, useState } from 'react';
import { ltr } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { ChoiceSheet, Sheet, type ChoiceAsk } from '../components/Sheet';
import { SkeletonRow } from '../components/Skeleton';
import { VoiceBar } from '../components/VoiceBar';
import { ErrorView, Loading } from '../components/StateViews';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { t } from '../i18n';
import { enter, layout } from '../motion';
import type { RootStackParams } from '../navigation';
import { useTheme } from '../theme';
import { toast, toastError } from '../components/Toast';
import { num, str } from './Deals.shared';
import { styles } from './Deals.styles';

type LinkRowData = Record<string, unknown>;

const whenText = (v: unknown, lang: Lang) => (v ? rowDate(lang, String(v)) : '');

/** Every counted open of one link: date and time, device class, and which phone when more than one opened it. */
function LinkOpensSheet({ hash, title, lang, onClose }: { hash: string; title: string; lang: Lang; onClose: () => void }) {
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ['linkOpens', hash], queryFn: () => api.linkOpens(hash) });
  const opens = q.data?.opens ?? [];
  const many = new Set(opens.map((o) => o.visitor)).size > 1;
  return (
    <Sheet visible title={title} onClose={onClose} testID="link-opens">
      <Text weight="bold" style={{ color: colors.text }}>{t(lang, 'dlEveryOpen')}</Text>
      {q.isPending ? <SkeletonRow /> : null}
      {q.isError ? <Button variant="quiet" label={t(lang, 'retry')} onPress={() => q.refetch()} /> : null}
      {q.data && !opens.length ? <Text style={{ color: colors.muted }}>{t(lang, 'dlOpensNone')}</Text> : null}
      <ScrollView style={styles.opens}>
        {opens.map((o, i) => (
          <View key={`${o.at}-${i}`} testID="link-open" style={[styles.devRow, { borderColor: colors.border }]}>
            <Text style={{ color: colors.text }}>{rowDate(lang, o.at)}</Text>
            <Text style={{ color: colors.muted }}>{t(lang, `dev_${o.device}` as Parameters<typeof t>[1])}{many ? ` · ${t(lang, 'dlDeviceN').replace('{n}', String(o.visitor))}` : ''}</Text>
          </View>
        ))}
      </ScrollView>
      <Button variant="quiet" label={t(lang, 'closePanel')} onPress={onClose} />
    </Sheet>
  );
}

const LinkItem = memo(function LinkItemView({ x, lang, index }: { x: LinkRowData; lang: Lang; index: number }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const queries = useQueryClient();
  const stop = () => setAsk({ title: t(lang, 'dlStopAsk'), actions: [{ label: t(lang, 'dlStop'), variant: 'danger', testID: 'link-stop-confirm', onPress: () => { api.revokeLink(str(x.token_hash)).then(() => { toast(t(lang, 'dlStopped')); return queries.invalidateQueries({ queryKey: ['openedLinks'] }); }).catch((e) => toastError(errorText(e, lang))); } }] });
  const lead = x.lead as { name?: string | null; ref?: string | null; phone?: string | null } | null;
  const canOpen = Number(x.open_count) > 0 && Boolean(x.token_hash);
  return (
    <Animated.View style={styles.item} entering={enter(Math.min(index, 8))} layout={layout}>
      {open ? <LinkOpensSheet hash={str(x.token_hash)} title={str(x.unit_code)} lang={lang} onClose={() => setOpen(false)} /> : null}
      <PressableScale soft disabled={!canOpen} accessibilityRole={canOpen ? 'button' : undefined} accessibilityHint={canOpen ? t(lang, 'dlEveryOpen') : undefined} onPress={() => setOpen(true)}>
      <Card variant="elevated" style={styles.cardGap} testID="link-row">
        <View style={styles.rowBetween}>
          <Text weight="bold" style={[styles.flex1, { color: colors.primaryInk }]}>{str(x.unit_code)}{x.compound ? ` · ${str(x.compound)}` : ''}</Text>
          <Text weight="bold" style={{ color: Number(x.open_count) ? colors.accentInk : colors.muted }}>{Number(x.open_count) ? `${t(lang, 'dlOpens').replace('{n}', num(x.open_count))} · ${num(x.devices)} ${t(lang, 'dlDevices')}` : t(lang, 'dlNotOpened')}</Text>
        </View>
        <Text style={{ color: colors.text }}>{[lead?.name || lead?.ref, (str(x.recipient_phone) || lead?.phone) ? ltr(str(x.recipient_phone) || lead?.phone || '') : ''].filter(Boolean).join(' · ') || t(lang, 'dlNoClient')}</Text>
        <Text style={{ color: colors.muted }}>{t(lang, 'dlSent')} {whenText(x.created_at, lang)}{x.sent_by ? ` · ${str(x.sent_by)}` : ''}</Text>
        {x.last_opened_at ? <Text style={{ color: colors.muted }}>{t(lang, 'dlLastOpened')} {whenText(x.last_opened_at, lang)}</Text> : null}
        {canOpen ? <Text style={{ color: colors.primaryInk }}>{t(lang, 'dlEveryOpen')} ›</Text> : null}
      </Card>
      </PressableScale>
      {x.token_hash ? <Button testID="link-stop" variant="quiet" label={t(lang, 'dlStop')} onPress={stop} /> : null}
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="link-stop-sheet" />
    </Animated.View>
  );
});

/** Links sent to clients: when, to whom, by whom, how often opened. Last 7 days first; filters and "load more" keep it short as it grows. */
export function LinksScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const picked = useRoute<RouteProp<RootStackParams, 'Links'>>().params;
  const [days, setDays] = useState(picked?.days ? String(picked.days) : picked?.leadRef ? 'all' : '7');
  const [status, setStatus] = useState(picked?.opened ? 'opened' : 'all');
  const [text, setText] = useState(picked?.search ?? '');
  const [search, setSearch] = useState(picked?.search ?? '');
  const list = useInfiniteQuery({
    queryKey: ['openedLinks', days, status, search, picked?.leadRef],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.openedLinks(status === 'all' ? undefined : status, pageParam, search || undefined, days === 'all' ? undefined : Number(days), picked?.leadRef),
    getNextPageParam: (last) => (last.page + 1 < last.pages ? last.page + 1 : undefined),
    placeholderData: (prev) => prev,
  });
  const rows = useMemo(() => list.data?.pages.flatMap((p) => p.rows) ?? [], [list.data]);
  const total = list.data?.pages[0]?.total ?? 0;
  const renderItem = useCallback(({ item, index }: { item: LinkRowData; index: number }) => <LinkItem x={item} lang={lang} index={index} />, [lang]);
  return (
    <FlashList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.listPad}
      keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
      data={rows}
      keyExtractor={(x, i) => str(x.token_hash ?? i)}
      renderItem={renderItem}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={(
        <View style={styles.head}>
          {picked?.leadRef ? <Text style={{ color: colors.text }}>{[picked.leadLabel, picked.leadRef].filter(Boolean).join(' · ')}</Text> : null}
          <Chips animateFilter testID="links-days" value={days} options={[{ value: '7', label: t(lang, 'dlLast7') }, { value: '30', label: t(lang, 'dlLast30') }, { value: 'all', label: t(lang, 'dlAll') }]} onChange={setDays} />
          <Chips animateFilter testID="links-status" value={status} options={[{ value: 'all', label: t(lang, 'dlAnyStatus') }, { value: 'opened', label: t(lang, 'dlOpened') }, { value: 'never', label: t(lang, 'dlNever') }, { value: 'repeat', label: t(lang, 'dlRepeat') }]} onChange={setStatus} />
          <VoiceBar id="links-search" label={t(lang, 'dlSearchLabel')} placeholder={t(lang, 'dlSearchLabel')} value={text} onChangeText={(v) => { setText(v); if (!v.trim()) setSearch(''); }} onSubmit={() => setSearch(text.trim())} onError={toastError} busy={list.isFetching && !list.isFetchingNextPage && Boolean(search)} compact />
          {!list.isPending && !list.isError ? <Text style={{ color: colors.muted }}>{total} {t(lang, total === 1 ? 'dlLinkOne' : 'dlLinks')}</Text> : null}
        </View>
      )}
      ListEmptyComponent={list.isPending ? <Loading kind="rows" label={t(lang, 'loading')} /> : list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} /> : <Text style={{ color: colors.muted }}>{t(lang, 'dlNoLinks')}</Text>}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => { list.refetch().catch(() => {}); }}
      ListFooterComponent={list.isFetchingNextPage ? <View style={styles.footer}><SkeletonRow /></View> : list.isFetchNextPageError ? <View style={styles.footer}><Text style={{ color: colors.muted }}>{t(lang, 'dlLoadMoreFail')}</Text><Button testID="links-more-retry" variant="quiet" label={t(lang, 'retry')} onPress={() => { list.fetchNextPage().catch(() => {}); }} /></View> : null}
    />
  );
}

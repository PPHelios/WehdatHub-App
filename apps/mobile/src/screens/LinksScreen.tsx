import React, { memo, useCallback, useMemo, useState } from 'react';
import { ltr } from '@wehdathub/shared';
import type { Lang, SentLinkRow, SentLinkKind } from '@wehdathub/shared';
import { ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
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
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParams, SentLinksParams } from '../navigation';
import { useRights } from '../rights';
import { teamOptions } from '../queries';
import { sentLinkFocus, sentLinkTitle } from '../components/SentLinkHistory';
import { Section } from '../components/Section';
import { FilterPicker } from '../components/FilterPicker';
import { useTheme } from '../theme';
import { toast, toastError } from '../components/Toast';
import { num, str } from './Deals.shared';
import { styles } from './Deals.styles';

const whenText = (v: unknown, lang: Lang) => (v ? rowDate(lang, String(v)) : '');

/** Every counted open of one link: date and time, device class, and which phone when more than one opened it. */
function LinkOpensSheet({ hash, title, lang, onClose }: { hash: string; title: string; lang: Lang; onClose: () => void }) {
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ['linkOpens', hash], queryFn: () => api.linkOpens(hash, true) });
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

const KIND_LABEL = { unit: 'units', compare: 'linksCompare', offer: 'linksOffers' } as const;

const LinkItem = memo(function LinkItemView({ x, lang, index, comparisonDetails }: { x: SentLinkRow; lang: Lang; index: number; comparisonDetails: boolean }) {
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const queries = useQueryClient();
  const kind = x.kind ?? 'unit';
  const hash = str(x.token_hash);
  const title = sentLinkTitle(x, lang);
  const revoke = useMutation({
    mutationFn: () => kind === 'offer' ? api.revokePaymentOffer(str(x.id)) : api.revokeLink(hash),
    onSuccess: async () => {
      toast(t(lang, 'dlStopped'));
      const keys = [['sentLinks']];
      if (kind === 'offer') keys.push(['paymentOffer', str(x.id)], ['paymentOffers']);
      if (kind === 'compare') keys.push(['recentComparisons']);
      await Promise.all(keys.map((queryKey) => queries.invalidateQueries({ queryKey })));
    },
    onError: (e) => toastError(errorText(e, lang)),
  });
  const stop = () => setAsk({ title: t(lang, 'dlStopAsk'), actions: [{ label: t(lang, 'dlStop'), variant: 'danger', testID: 'link-stop-confirm', onPress: () => revoke.mutate() }] });
  const lead = x.lead;
  const leadRef = typeof lead?.ref === 'number' ? `L-${String(lead.ref).padStart(4, '0')}` : lead?.ref;
  const id = x.id;
  const codes = x.codes ?? (x.unit_code ? [str(x.unit_code)] : []);
  const canOpen = kind === 'unit' && Number(x.open_count) > 0 && Boolean(hash);
  const canStop = x.can_stop === true || (x.can_stop === undefined && !x.kind && Boolean(hash));
  return (
    <Animated.View style={styles.item} entering={enter(Math.min(index, 8))} layout={layout}>
      {open ? <LinkOpensSheet hash={hash} title={title} lang={lang} onClose={() => setOpen(false)} /> : null}
      <Card variant="elevated" style={styles.cardGap} testID="link-row">
        <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, KIND_LABEL[kind])}</Text>
        <Text weight="bold" style={{ color: colors.primaryInk }}>{title}</Text>
        <Text weight="bold" style={{ color: Number(x.open_count) ? colors.accentInk : colors.muted }}>
          {Number(x.open_count) ? t(lang, 'dlOpens').replace('{n}', num(x.open_count)) : t(lang, 'dlNotOpened')}
          {Number(x.devices) ? ` · ${num(x.devices)} ${t(lang, 'dlDevices')}` : ''}
        </Text>
        {x.state === 'stopped' || x.state === 'expired' ? <Text weight="bold" style={{ color: colors.muted }}>{t(lang, x.state === 'stopped' ? 'linksStopped' : 'linksExpired')}</Text> : null}
        <Text style={{ color: colors.text }}>{[lead?.name || leadRef, (str(x.recipient_phone) || lead?.phone) ? ltr(str(x.recipient_phone) || lead?.phone || '') : ''].filter(Boolean).join(' · ') || t(lang, lead?.hidden ? 'linksHiddenLead' : 'dlNoClient')}</Text>
        <Text style={{ color: colors.muted }}>{t(lang, 'dlSent')} {whenText(x.created_at, lang)}{x.sent_by ? ` · ${str(x.sent_by)}` : ''}</Text>
        {x.last_opened_at ? <Text style={{ color: colors.muted }}>{t(lang, 'dlLastOpened')} {whenText(x.last_opened_at, lang)}</Text> : null}
        {kind === 'offer' ? <Text style={{ color: colors.muted }}>{t(lang, 'linksPdf')} {num(x.pdf_count ?? 0)} · {t(lang, 'linksShowing')} {num(x.showing_count ?? 0)}</Text> : null}
        {canOpen ? <Button variant="quiet" label={t(lang, 'dlEveryOpen')} disabled={revoke.isPending} onPress={() => setOpen(true)} /> : null}
        <View style={styles.wrapRow}>
          {Array.from(new Set(codes)).map((code) => <Button key={code} variant="quiet" label={`${t(lang, 'unit')} · ${code}`} disabled={revoke.isPending} onPress={() => nav.push('Unit', { code })} />)}
          {leadRef ? <Button variant="quiet" label={`${t(lang, 'leadsTab')} · ${leadRef}`} disabled={revoke.isPending} onPress={() => nav.push('Lead', { ref: leadRef })} /> : null}
          {comparisonDetails && id ? <Button testID="link-comparison-details" variant="quiet" label={t(lang, 'linksOpenComparison')} disabled={revoke.isPending} onPress={() => nav.navigate('Compare', { focus: id })} /> : null}
          {kind === 'offer' && x.can_view_offer && id ? <Button variant="quiet" label={t(lang, 'linksOpenOffer')} disabled={revoke.isPending} onPress={() => nav.push('PaymentOffer', { id })} /> : null}
          {canStop ? <Button testID="link-stop" variant="quiet" label={t(lang, 'dlStop')} loading={revoke.isPending} onPress={stop} /> : null}
        </View>
      </Card>
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="link-stop-sheet" />
    </Animated.View>
  );
});

export function LinksScreen() {
  const picked = useRoute<RouteProp<RootStackParams, 'Links'>>().params;
  return <SentLinksList key={JSON.stringify(picked ?? {})} picked={picked} />;
}

function SentLinksList({ picked }: { picked?: SentLinksParams }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const rights = useRights();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const focus = picked?.focus;
  const [kind, setKind] = useState<SentLinkKind | 'all'>('all');
  const [days, setDays] = useState(picked?.days ? String(picked.days) : picked?.leadRef || picked?.unit || picked?.focus ? 'all' : '7');
  const [status, setStatus] = useState(picked?.opened ? 'opened' : 'all');
  const [sort, setSort] = useState('activity');
  const [broker, setBroker] = useState('all');
  const [team, setTeam] = useState('all');
  const [channel, setChannel] = useState('all');
  const [text, setText] = useState(picked?.search ?? '');
  const [search, setSearch] = useState(picked?.search ?? '');
  const staff = useQuery(teamOptions(!focus && (rights.manager || rights.agencyOwner)));
  const members = staff.data?.items ?? [];
  const options = (entries: [string, Parameters<typeof t>[1]][]) => entries.map(([value, label]) => ({ value, label: t(lang, label) }));
  const filters = focus ? { focus } : {
    kind: kind === 'all' ? undefined : kind,
    days: days === 'all' ? undefined : Number(days),
    status: status === 'all' ? undefined : status,
    q: search || undefined,
    sort,
    broker: broker === 'all' ? undefined : broker,
    team: team === 'all' ? undefined : team,
    channel: channel === 'all' ? undefined : channel,
    leadRef: picked?.leadRef,
    unit: picked?.unit,
  };
  const list = useInfiniteQuery({
    queryKey: ['sentLinks', 'list', filters],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api.sentLinkHistory({ ...filters, page: pageParam }, signal),
    getNextPageParam: (last) => (last.page + 1 < last.pages ? last.page + 1 : undefined),
  });
  const rows = useMemo(() => list.data?.pages.flatMap((p) => p.rows) ?? [], [list.data]);
  const total = list.data?.pages[0]?.total ?? 0;
  const summary = list.data?.pages[0]?.summary;
  const comparisons = useQuery({
    queryKey: ['recentComparisons'],
    queryFn: api.recentComparisons,
    enabled: rows.some((row) => row.kind === 'compare'),
  });
  const comparisonIds = useMemo(() => new Set(comparisons.data?.items.map((item) => item.token_hash)), [comparisons.data]);
  const renderItem = useCallback(({ item, index }: { item: SentLinkRow; index: number }) => <LinkItem x={item} lang={lang} index={index} comparisonDetails={item.kind === 'compare' && Boolean(item.id && comparisonIds.has(item.id))} />, [lang, comparisonIds]);
  const activeFilters = status !== 'all' || sort !== 'activity' || broker !== 'all' || team !== 'all' || channel !== 'all';
  const clear = () => {
    setStatus('all'); setSort('activity'); setBroker('all'); setTeam('all'); setChannel('all');
  };
  return (
    <FlashList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.listPad}
      keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
      data={rows}
      keyExtractor={(x, i) => sentLinkFocus(x) ?? str(x.token_hash ?? i)}
      renderItem={renderItem}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={(
        <View style={styles.head}>
          {focus ? <Button variant="quiet" label={t(lang, 'linksBackAll')} onPress={() => nav.replace('SentLinks', { unit: picked?.unit, leadRef: picked?.leadRef, leadLabel: picked?.leadLabel })} /> : <>
            {picked?.leadRef || picked?.unit ? <Text weight="bold" style={{ color: colors.text }}>{[picked.leadLabel, picked.leadRef, picked.unit].filter(Boolean).join(' · ')}</Text> : null}
            <Chips animateFilter testID="links-kind" value={kind} options={[
              { value: 'all', label: t(lang, 'dlAll') },
              ...(['unit', 'compare', 'offer'] as const).map((value) => ({ value, label: t(lang, KIND_LABEL[value]) })),
            ]} onChange={setKind} />
            <VoiceBar id="links-search" label={t(lang, 'linksSearch')} placeholder={t(lang, 'linksSearch')} value={text} onChangeText={(v) => { setText(v); if (!v.trim()) setSearch(''); }} onSubmit={() => setSearch(text.trim())} onError={toastError} busy={list.isFetching && !list.isFetchingNextPage && Boolean(search)} compact />
            <Chips animateFilter testID="links-days" value={days} options={options([['7', 'dlLast7'], ['30', 'dlLast30'], ['90', 'linksLast90'], ['all', 'linksAllTime']])} onChange={setDays} />
            <Section testID="links-filters" title={t(lang, 'linksMoreFilters')} value={activeFilters ? t(lang, 'filters') : undefined}>
              <FilterPicker searchable={false} testID="links-status" label={t(lang, 'dlAnyStatus')} value={status} options={options([['all', 'dlAnyStatus'], ['opened', 'dlOpened'], ['never', 'dlNever'], ['repeat', 'dlRepeat'], ['recent', 'linksRecentOpens'], ['stopped', 'linksStopped'], ['expired', 'linksExpired']])} onChange={setStatus} />
              <FilterPicker searchable={false} testID="links-sort" label={t(lang, 'ixRankBy')} value={sort} options={options([['activity', 'linksRecentActivity'], ['sent', 'linksRecentSent'], ['opened', 'linksRecentOpened'], ['most-opened', 'linksMostOpened']])} onChange={setSort} />
              <FilterPicker searchable={false} testID="links-channel" label={t(lang, 'linksChannel')} value={channel} options={[...options([['all', 'dlAll'], ['web', 'linksWeb']]), { value: 'whatsapp', label: 'WhatsApp' }]} onChange={setChannel} />
              {members.length ? <FilterPicker label={t(lang, 'sl_broker')} value={broker} onChange={setBroker} options={[...options([['all', 'sl_allBrokers']]), ...members.map((m) => ({ value: m.id, label: m.name }))]} /> : null}
              {members.some((m) => m.role === 'team_lead') ? <FilterPicker label={t(lang, 'ixTeamHint')} value={team} onChange={setTeam} options={[...options([['all', 'dlAll']]), ...members.filter((m) => m.role === 'team_lead').map((m) => ({ value: m.id, label: m.name }))]} /> : null}
              {activeFilters ? <Button variant="quiet" label={t(lang, 'clearFilters')} onPress={clear} /> : null}
            </Section>
            {summary ? <Text style={{ color: colors.muted }}>{t(lang, 'linksSent7').replace('{n}', num(summary.sent7))} · {t(lang, 'linksOpened48').replace('{n}', num(summary.opened48))}</Text> : null}
            {!list.isPending && !list.isError ? <Text accessibilityLiveRegion="polite" style={{ color: colors.muted }}>{total} {t(lang, total === 1 ? 'dlLinkOne' : 'dlLinks')}</Text> : null}
          </>}
        </View>
      )}
      ListEmptyComponent={list.isPending ? <Loading kind="rows" label={t(lang, 'loading')} /> : list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} /> : <Text style={{ color: colors.muted }}>{t(lang, focus ? 'linksFocusMissing' : 'dlNoLinks')}</Text>}
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => { list.refetch().catch(() => {}); }}
      ListFooterComponent={list.isFetchingNextPage ? <View style={styles.footer}><SkeletonRow /></View> : list.isFetchNextPageError ? <View style={styles.footer}><Text style={{ color: colors.muted }}>{t(lang, 'dlLoadMoreFail')}</Text><Button testID="links-more-retry" variant="quiet" label={t(lang, 'retry')} onPress={() => { list.fetchNextPage().catch(() => {}); }} /></View> : null}
    />
  );
}

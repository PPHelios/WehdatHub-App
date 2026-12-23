import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { Lang, ReviewListItem } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Chips } from '../components/Chips';
import { HubTabs } from '../components/HubTabs';
import { ChoiceSheet, Sheet } from '../components/Sheet';
import type { ChoiceAsk } from '../components/Sheet';
import { SmartImage } from '../components/SmartImage';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { StatusBanner } from '../components/StatusBanner';
import { toast } from '../components/Toast';
import { SwitchRow } from '../components/UnitSections';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { fill, rl } from '../reviewText';
import { keepShare, shareJob } from '../reviewShare';
import type { ShareJob } from '../reviewShare';
import { useRights } from '../rights';
import { radius, spacing, useTheme } from '../theme';

const KEY = ['reviewList'];
type Tab = 'all' | NonNullable<ReviewListItem['kind']>;
const nameOf = (item: ReviewListItem, lang: Lang) => (item.text ? item.text.replace(/\s+/g, ' ').slice(0, 30) : fill(rl(lang).photosN, { n: String(item.photos.length) }));

/** Pick photos and/or the message of an item and send them to a new item or another one, or send everything there (a merge). */
function MoveSheet({ item, others, onClose, onDone }: { item: ReviewListItem | null; others: ReviewListItem[]; onClose: () => void; onDone: () => Promise<unknown> }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const x = rl(lang);
  const [picked, setPicked] = useState<string[]>([]);
  const [withText, setWithText] = useState(false);
  const [to, setTo] = useState('');
  const id = item?.id;
  const canSplit = Boolean(item && item.photos.length + (item.text ? 1 : 0) > 1);
  const firstOther = others[0]?.id ?? '';
  // Only when another item opens: a refresh of the list behind the sheet must not clear what was picked.
  useEffect(() => { setPicked([]); setWithText(false); setTo(canSplit ? '' : firstOther); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async (all: boolean) => {
    if (!item) return;
    try {
      await api.reviewMove(item.id, all ? { all, to } : { photoKeys: picked, text: withText, to: to || undefined });
      await onDone();
      onClose();
    } catch (e) {
      toast(errorText(e, lang), true);
    }
  };
  return (
    <Sheet visible={Boolean(item)} onClose={onClose} title={x.split} testID="review-move">
      <ScrollView style={styles.sheetBody} contentContainerStyle={styles.gap}>
        {item?.photos.length ? (
          <>
            <Text variant="bodySm" style={{ color: colors.muted }}>{x.pick}</Text>
            <View style={styles.photos}>
              {item.photos.map((p, i) => {
                const on = picked.includes(p.key);
                return (
                  <PressableScale soft key={p.key} testID={`review-pick-${i}`} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={fill(x.photo, { n: String(i + 1) })}
                    onPress={() => setPicked((cur) => (on ? cur.filter((k) => k !== p.key) : [...cur, p.key]))} style={[styles.pick, { borderColor: on ? colors.primary : colors.border }]}>
                    <SmartImage uri={p.thumb ?? p.url} style={styles.pickPhoto} />
                  </PressableScale>
                );
              })}
            </View>
          </>
        ) : null}
        {item?.text ? <SwitchRow testID="review-with-text" label={x.withText} value={withText} onChange={setWithText} /> : null}
        <Text variant="bodySm" weight="bold" style={{ color: colors.text }}>{x.moveTo}</Text>
        <Chips<string> testID="review-to" value={to} onChange={setTo} options={[...(canSplit ? [{ value: '', label: x.newItem }] : []), ...others.map((o) => ({ value: o.id, label: nameOf(o, lang) }))]} />
      </ScrollView>
      <Button testID="review-move-send" label={x.move} disabled={!picked.length && !withText} onPress={() => send(false)} />
      {to ? <Button testID="review-merge" variant="secondary" label={x.merge} onPress={() => send(true)} /> : null}
      <Button testID="review-move-cancel" variant="quiet" label={t(lang, 'cancel')} onPress={onClose} />
    </Sheet>
  );
}

/**
 * What the broker shared into the app and has not saved yet (the website's /app/review). Opened by a share, it first asks what to do with
 * it: keep it here, or open it now as a unit or a lead. Nothing is guessed.
 */
export function ReviewListScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const x = rl(lang);
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const share = useRoute<RouteProp<RootStackParams, 'ReviewList'>>().params?.share;
  const rights = useRights();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: KEY, queryFn: ({ signal }) => api.reviewList(signal) });
  const items = list.data?.items ?? [];
  const [tab, setTab] = useState<Tab>('all');
  // Data entry has no leads, so a client's message is "not sure" for them. An older server sends no type: no tabs then.
  const kindOf = (i: ReviewListItem) => (i.kind === 'lead' && rights.dataEntry ? 'unsure' : i.kind);
  const typed = items.some((i) => i.kind);
  const tabs = (['all', 'unit', 'lead', 'unsure'] as const).filter((k) => k !== 'lead' || !rights.dataEntry);
  const shown = !typed || tab === 'all' ? items : items.filter((i) => kindOf(i) === tab);
  const mayImport = rights.addUnits && (rights.manager || rights.dataEntry);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const [moving, setMoving] = useState<ReviewListItem | null>(null);
  const [job, setJob] = useState<{ job: ShareJob; done: number; failed?: string } | null>(null);
  const chosen = useRef(false);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: KEY }), [qc]);

  const keep = useCallback(async (j: ShareJob) => {
    setJob({ job: j, done: 0 });
    try {
      await keepShare(j, (done) => setJob({ job: j, done }));
      setJob(null);
      toast(x.kept);
    } catch (e) {
      setJob((cur) => ({ job: j, done: cur?.done ?? 0, failed: errorText(e, lang) }));
    }
    await refresh();
  }, [lang, refresh, x.kept]);

  useEffect(() => {
    if (!share) return;
    chosen.current = false;
    const pick = (fn: () => void) => () => { chosen.current = true; fn(); };
    setAsk({
      title: x.askTitle,
      body: [share.text?.slice(0, 160), share.photos?.length ? fill(x.askPhotos, { n: String(share.photos.length) }) : ''].filter(Boolean).join('\n'),
      actions: [
        { label: x.keep, variant: 'primary', testID: 'share-keep', onPress: pick(() => { nav.setParams({ share: undefined }); void keep(shareJob(share)); }) },
        ...(rights.addUnits ? [{ label: x.unitNow, testID: 'share-unit', onPress: pick(() => nav.replace('AddUnit', share)) }] : []),
        ...(!rights.dataEntry && share.text ? [{ label: x.leadNow, testID: 'share-lead', onPress: pick(() => nav.replace('NewLead', { paste: share.text })) }] : []),
      ],
    });
  }, [share, rights.addUnits, rights.dataEntry, x, keep, nav]);

  const remove = useCallback(async (id: string) => {
    try {
      await api.reviewRemove(id);
      await refresh();
      toast(rl(lang).removed, false, { label: rl(lang).undo, onPress: () => { api.reviewRestore(id).then(refresh).catch((e) => toast(errorText(e, lang), true)); } });
    } catch (e) {
      toast(errorText(e, lang), true);
    }
  }, [lang, refresh]);

  const renderItem = ({ item }: { item: ReviewListItem }) => {
    const kind = kindOf(item);
    return (
    <Card testID={`review-${item.id}`} style={styles.card}>
      <Text variant="caption" style={{ color: colors.muted }}>{[rowDate(lang, item.createdAt), tab === 'all' && kind ? { unit: x.looksUnit, lead: x.looksLead, unsure: x.unsure }[kind] : null].filter(Boolean).join(' · ')}</Text>
      {item.text ? <Text style={{ color: colors.text }} numberOfLines={8}>{item.text}</Text> : null}
      {item.photos.length ? <View style={styles.photos}>{item.photos.map((p) => <SmartImage key={p.key} uri={p.thumb ?? p.url} style={styles.photo} />)}</View> : null}
      <View style={styles.row}>
        {rights.addUnits ? <View style={styles.flex}><Button testID={`review-unit-${item.id}`} size="sm" icon="units" variant={kind === 'lead' ? 'secondary' : 'primary'} label={x.asUnit} onPress={() => nav.navigate('AddUnit', {
          fresh: true, reviewItem: item.id, text: item.text || undefined, photos: item.photos.map((p) => ({ uri: p.url, name: p.key, type: 'image/jpeg', key: p.key })),
        })} /></View> : null}
        {!rights.dataEntry && item.text ? <View style={styles.flex}><Button testID={`review-lead-${item.id}`} size="sm" icon="leads" variant={kind === 'lead' ? 'primary' : 'secondary'} label={x.asLead} onPress={() => nav.navigate('NewLead', { paste: item.text, reviewItem: item.id })} /></View> : null}
      </View>
      <View style={styles.row}>
        {items.length > 1 || item.photos.length + (item.text ? 1 : 0) > 1 ? <View style={styles.flex}><Button testID={`review-split-${item.id}`} size="sm" variant="quiet" label={x.split} onPress={() => setMoving(item)} /></View> : null}
        <View style={styles.flex}><Button testID={`review-remove-${item.id}`} size="sm" variant="quiet" label={x.remove} onPress={() => remove(item.id)} /></View>
      </View>
    </Card>
    );
  };

  return (
    <>
      <FlashList
        testID="review-list"
        style={{ backgroundColor: colors.bg }}
        contentContainerStyle={styles.pad}
        data={shown}
        keyExtractor={(i) => i.id}
        renderItem={renderItem}
        refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => { void list.refetch(); }} />}
        ListHeaderComponent={(
          <View style={styles.head}>
            <Text variant="bodySm" style={{ color: colors.muted }}>{x.hint}</Text>
            {list.data?.forwardTo ? <>
              <StatusBanner testID="review-forward" message={`${fill(x.forward, { n: `\u2066${list.data.forwardTo}\u2069`, max: String(list.data.forwardMax ?? 20) })} ${mayImport ? x.moreImport : x.moreLater}`} />
              {mayImport ? <Button testID="review-import" size="sm" variant="secondary" icon="import" label={x.openImport} onPress={() => nav.navigate('WhatsAppImport')} /> : null}
            </> : null}
            {job && !job.failed ? <StatusBanner testID="share-progress" message={job.job.total ? fill(x.keeping, { done: String(job.done), n: String(job.job.total) }) : x.keepingText} /> : null}
            {job?.failed ? (
              <>
                <StatusBanner testID="share-failed" tone="danger" message={`${job.failed} ${x.keepFailed}`} />
                <View style={styles.row}>
                  <View style={styles.flex}><Button testID="share-retry" label={x.retry} onPress={() => keep(job.job)} /></View>
                  <View style={styles.flex}><Button testID="share-drop" variant="quiet" label={x.drop} onPress={() => setJob(null)} /></View>
                </View>
              </>
            ) : null}
            {typed ? <HubTabs<Tab> testID="review-tabs" active={tab} onSelect={setTab} tabs={tabs.map((k) => ({ id: k, label: x[k], count: k === 'all' ? items.length : items.filter((i) => kindOf(i) === k).length, testID: `review-tab-${k}` }))} /> : null}
          </View>
        )}
        ListEmptyComponent={list.isPending ? <Loading kind="people" label={t(lang, 'loading')} />
          : list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} />
          : job ? null : items.length ? <EmptyView icon="inbox" title={x.emptyTab} hint={x.emptyTabHint} actionLabel={x.all} onAction={() => setTab('all')} />
          : <EmptyView icon="inbox" title={x.empty} hint={x.emptyHint} actionLabel={x.refresh} onAction={() => { void list.refetch(); }} />}
      />
      <MoveSheet item={moving} others={items.filter((i) => i.id !== moving?.id)} onClose={() => setMoving(null)} onDone={refresh} />
      <ChoiceSheet ask={ask} testID="share-ask" cancelLabel={t(lang, 'cancel')} onClose={() => {
        setAsk(null);
        if (chosen.current) return;
        // Closed without a choice: the share is dropped, back to where the person was.
        nav.setParams({ share: undefined });
        if (nav.canGoBack()) nav.goBack();
      }} />
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg },
  head: { gap: spacing.md, marginBottom: spacing.md },
  card: { marginBottom: spacing.md },
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  sheetBody: { flexGrow: 0, flexShrink: 1 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photo: { width: 64, height: 64, borderRadius: radius.sm },
  pick: { borderWidth: 3, borderRadius: radius.md },
  pickPhoto: { width: 84, height: 84, borderRadius: radius.sm },
});

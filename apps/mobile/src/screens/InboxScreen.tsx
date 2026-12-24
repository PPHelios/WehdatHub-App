import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { InboxItem, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { ErrorView, Loading } from '../components/StateViews';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { toast } from '../components/Toast';
import { useRights } from '../rights';
import { t } from '../i18n';
import { radius, spacing, useTheme } from '../theme';
import { clearTray } from '../tray';
import { inSample } from '../sample';
import { openPlace } from '../ownerDash';
import { screenFor } from '../push';
import { useNavigation } from '@react-navigation/native';
import { Chips } from '../components/Chips';

const cairoDay = (v: string | number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date(v));

type FollowUpAct = 'done' | 'postpone';
const InboxCard = memo(function InboxCardView({ n, lang, onRead, onDelete, onOpen, onReschedule, onFollowUp }: { n: InboxItem; lang: Lang; onRead: (id: string) => void; onDelete: (id: string) => void; onOpen: (n: InboxItem) => void; onReschedule: (n: InboxItem) => void; onFollowUp: (n: InboxItem, act: FollowUpAct) => Promise<void> }) {
  const { colors } = useTheme();
  const target = screenFor(n.url);
  // A grouped alert points at this list itself: nothing to open.
  const opens = Boolean(target && target.name !== 'Inbox');
  // Only bound reminders expose quick actions: viewing gets Call/Reschedule, call gets Done/Postpone.
  const fu = n.followUpRef ?? null;
  const isViewing = Boolean(fu && n.targetKind === 'viewing' && n.targetAt);
  const isCall = Boolean(fu && n.targetKind === 'call' && n.targetAt && n.targetEventId);
  return (
    <View testID={`inbox-${n.id}`} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, !n.read && { borderStartWidth: 4, borderStartColor: colors.warnInk }]}>
      <Text style={{ color: colors.text, fontWeight: n.read ? '400' : '800' }}>{n.title}</Text>
      {n.body ? <Text style={{ color: colors.text }}>{n.body}</Text> : null}
      <Text style={{ color: colors.muted, fontVariant: ['tabular-nums'] }}>{rowDate(lang, n.created_at)}</Text>
      {isViewing ? (
        <View style={styles.row}>
          {n.phone ? <View style={styles.flex}><Button testID={`inbox-call-${n.id}`} label={lang === 'ar' ? 'اتصل بالعميل' : 'Call client'} onPress={() => { Linking.openURL(`tel:+${n.phone}`).catch(() => toast(lang === 'ar' ? 'تعذّر فتح تطبيق الاتصال' : 'Could not open the dialer', true)); }} /></View> : null}
          <View style={styles.flex}><Button testID={`inbox-reschedule-${n.id}`} variant="secondary" label={lang === 'ar' ? 'غيّر الميعاد' : 'Reschedule'} onPress={async () => onReschedule(n)} /></View>
        </View>
      ) : isCall ? (
        <View style={styles.row}>
          <View style={styles.flex}><Button testID={`inbox-fu-done-${n.id}`} label={t(lang, 'fuDoneShort')} onPress={() => onFollowUp(n, 'done')} /></View>
          <View style={styles.flex}><Button testID={`inbox-fu-postpone-${n.id}`} variant="secondary" label={t(lang, 'fuPostpone')} onPress={() => onFollowUp(n, 'postpone')} /></View>
        </View>
      ) : null}
      <View style={styles.row}>
        {opens ? <View style={styles.flex}><Button testID={`inbox-open-${n.id}`} variant={isViewing || isCall ? 'secondary' : 'primary'} label={t(lang, 'pc_open')} onPress={async () => onOpen(n)} /></View> : null}
        {n.read ? null : <View style={styles.flex}><Button testID={`inbox-read-${n.id}`} variant="secondary" label={t(lang, 'markRead')} onPress={async () => onRead(n.id)} /></View>}
        <View style={styles.flex}><Button testID={`inbox-delete-${n.id}`} variant="secondary" label={t(lang, 'delete')} onPress={async () => onDelete(n.id)} /></View>
      </View>
    </View>
  );
});

type Row = { kind: 'head'; id: string; title: string } | { kind: 'item'; item: InboxItem };

/** The broker's notifications: newest first, unread in bold. Each can be marked read or deleted (deleted ones stay in the managers' log). Owner and manager see two sections: about them, and the agency's. */
export function InboxScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const rights = useRights();
  const split = rights.manager || rights.agencyOwner;
  const [show, setShow] = useState<'all' | 'unread'>('all');
  const list = useInfiniteQuery({
    queryKey: ['inbox', 'list', show],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => (show === 'unread' ? api.notificationsInbox(pageParam, true) : api.notificationsInbox(pageParam)),
    getNextPageParam: (last) => (last.more ? last.page + 1 : undefined),
    refetchOnWindowFocus: 'always',
  });
  // Filtered here too: an older server ignores the unread filter.
  const items = useMemo(() => (list.data?.pages.flatMap((p) => p.items) ?? []).filter((i) => show === 'all' || !i.read), [list.data, show]);
  const rows = useMemo<Row[]>(() => {
    const today = cairoDay(Date.now());
    const yesterday = cairoDay(Date.now() - 864e5);
    // Today, Yesterday, Earlier by Cairo calendar days; the items are already newest first.
    const byDay = (section: string, list: InboxItem[]): Row[] => {
      const days = [
        { title: lang === 'ar' ? 'النهارده' : 'Today', items: list.filter((i) => cairoDay(i.created_at) === today) },
        { title: lang === 'ar' ? 'امبارح' : 'Yesterday', items: list.filter((i) => cairoDay(i.created_at) === yesterday) },
        { title: lang === 'ar' ? 'قبل كده' : 'Earlier', items: list.filter((i) => ![today, yesterday].includes(cairoDay(i.created_at))) },
      ];
      return days.flatMap((d, n) => (d.items.length ? [{ kind: 'head' as const, id: `day-${section}-${n}`, title: d.title }, ...d.items.map((item) => ({ kind: 'item' as const, item }))] : []));
    };
    if (!split) return byDay('all', items);
    // A missing scope is about the viewer (mine).
    const mine = items.filter((item) => item.scope !== 'agency');
    const agency = items.filter((item) => item.scope === 'agency');
    return [
      ...(mine.length ? [{ kind: 'head' as const, id: 'head-mine', title: t(lang, 'sh_secMine') }, ...byDay('mine', mine)] : []),
      ...(agency.length ? [{ kind: 'head' as const, id: 'head-agency', title: t(lang, 'sh_secAgency') }, ...byDay('agency', agency)] : []),
    ];
  }, [items, split, lang]);
  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ['inbox'] }), [qc]);
  const unread = list.data?.pages[0]?.unread;
  // Nothing unread: close what the phone still shows and clear the icon number.
  // The sample office's empty inbox must not clear this phone's real alerts.
  useEffect(() => { if (unread === 0 && !inSample()) clearTray(); }, [unread]);
  const nav = useNavigation();
  const fail = useCallback((e: unknown) => toast(errorText(e, lang), true), [lang]);
  const read = useCallback(async (id: string) => { try { await api.notificationRead(id); await refresh(); } catch (e) { fail(e); } }, [refresh, fail]);
  const remove = useCallback(async (id: string) => { try { await api.notificationDelete(id); await refresh(); } catch (e) { fail(e); } }, [refresh, fail]);
  // Opening an alert marks it read and goes where a tap on its push would go.
  const open = useCallback((n: InboxItem) => {
    const s = screenFor(n.url);
    if (!s) return;
    if (!n.read) void read(n.id);
    openPlace((nav as unknown as { navigate: (name: string, params?: unknown) => void }).navigate, s);
  }, [nav, read]);
  // Reschedule goes to the lead with the booking form open; a plain tap on the alert only opens the lead.
  const reschedule = useCallback((n: InboxItem) => {
    if (!n.read) void read(n.id);
    (nav as unknown as { navigate: (name: string, params?: unknown) => void }).navigate('Lead', { ref: n.followUpRef, schedule: 'viewing' });
  }, [nav, read]);
  const followUp = useCallback(async (n: InboxItem, act: FollowUpAct) => {
    const ref = n.followUpRef;
    if (!ref || !n.targetAt || !n.targetKind) return;
    const expected = { at: n.targetAt, kind: n.targetKind, ...(n.targetEventId ? { eventId: n.targetEventId } : {}) };
    try {
      if (act === 'postpone') await api.postponeLeadFollowUp(ref, undefined, expected);
      else await api.completeLeadFollowUp(ref, (await api.lead(ref)).lead.version, undefined, undefined, undefined, expected);
      if (!n.read) await api.notificationRead(n.id).catch(() => undefined);
      toast(t(lang, act === 'postpone' ? 'fuPostponed' : 'notifSaved'));
      await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['lead', ref] })]);
    } catch (e) {
      const code = (e as { code?: string; error?: string } | null)?.code ?? (e as { error?: string } | null)?.error;
      if (code === 'stale_occurrence') {
        toast(lang === 'ar' ? 'الميعاد اتغيّر أو اتقفل — حدّثنا القائمة.' : 'This appointment changed — list refreshed.', true);
        await Promise.all([refresh(), qc.invalidateQueries({ queryKey: ['lead', ref] })]);
        return;
      }
      fail(e);
    }
  }, [lang, refresh, fail, qc]);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const askDeleteAll = () =>
    setAsk({
      title: t(lang, 'deleteAll'),
      actions: [{ label: t(lang, 'deleteAll'), variant: 'danger', onPress: () => { api.notificationsDeleteAll().then(refresh).catch(fail); } }],
    });
  const renderItem = useCallback(({ item: r }: { item: Row }) => (r.kind === 'head'
    ? <Text accessibilityRole="header" variant="body" weight="bold" style={[styles.head, { color: colors.text }]}>{r.title}</Text>
    : <InboxCard n={r.item} lang={lang} onRead={read} onDelete={remove} onOpen={open} onReschedule={reschedule} onFollowUp={followUp} />), [colors.text, lang, read, remove, open, reschedule, followUp]);
  if (list.isPending) return <View style={[styles.pad, { backgroundColor: colors.bg }]}><Loading kind="people" label={t(lang, 'loading')} /></View>;
  if (list.isError && !list.data) return <View style={[styles.pad, { backgroundColor: colors.bg }]}><ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} /></View>;
  return (
    <>
    <FlashList
      testID="inbox-list"
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.pad}
      data={rows}
      keyExtractor={(r) => (r.kind === 'head' ? r.id : r.item.id)}
      renderItem={renderItem}
      onEndReached={() => list.hasNextPage && !list.isFetching && !list.isFetchNextPageError && list.fetchNextPage()}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={
        <View style={styles.gap}>
          <View style={styles.gap}>
            <Chips<'all' | 'unread'> testID="inbox-filter" value={show} onChange={setShow} options={[{ value: 'all', label: lang === 'ar' ? 'الكل' : 'All' }, { value: 'unread', label: lang === 'ar' ? 'غير المقروء' : 'Unread' }]} />
          </View>
          {items.length ? (
            <View style={[styles.row, styles.gap]}>
              <View style={styles.flex}><Button testID="inbox-read-all" variant="secondary" label={t(lang, 'markAllRead')} onPress={async () => { try { await api.notificationsReadAll(); await refresh(); } catch (e) { fail(e); } }} /></View>
              <View style={styles.flex}><Button testID="inbox-delete-all" variant="secondary" label={t(lang, 'deleteAll')} onPress={async () => askDeleteAll()} /></View>
            </View>
          ) : <Text testID="inbox-empty" style={[styles.gap, { color: colors.muted }]}>{show === 'unread' ? (lang === 'ar' ? 'مفيش حاجة غير مقروءة.' : 'Nothing unread.') : t(lang, 'inboxEmpty')}</Text>}
          <Button testID="inbox-settings" size="sm" variant="quiet" label={t(lang, 'alertSettings')} onPress={() => (nav as unknown as { navigate: (name: string) => void }).navigate('Notifications')} />
        </View>
      }
      ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator style={styles.footer} color={colors.primaryInk} /> : list.isFetchNextPageError ? (
        <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.fetchNextPage(); }} />
      ) : null}
    />
    <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="inbox-delete-sheet" />
    </>
  );
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm },
  gap: { marginBottom: spacing.md },
  head: { paddingVertical: spacing.xs, marginBottom: spacing.xs },
  flex: { flex: 1 },
  footer: { padding: spacing.lg },
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm, marginBottom: spacing.md },
});

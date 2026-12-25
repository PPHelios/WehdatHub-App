import React, { useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { TimelineEntry } from '../components/TimelineEntry';
import { Chips } from '../components/Chips';
import { PaymentWaitingLink } from '../components/PaymentWaitingLink';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import type { RootStackParams } from '../navigation';
import { ot } from '../ownerText';
import { t } from '../i18n';
import { radius, spacing, useTheme } from '../theme';
import { toast } from '../components/Toast';

const STATUSES = ['pending', 'approved', 'declined', 'all'] as const;
type Status = (typeof STATUSES)[number];

/** Brokers' requests to see a unit's private details; a manager approves or declines (30 days). */
export function RequestsScreen() {
  const { colors, elev } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>('pending');
  const list = useInfiniteQuery({
    queryKey: ['accessRequests', status], placeholderData: keepPreviousData,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.accessRequests(status, pageParam),
    getNextPageParam: (last, all) => (all.flatMap((p) => p.items).length < last.total ? all.length : undefined),
  });
  const [busy, setBusy] = useState<number | null>(null);
  const answer = async (id: number, ok: boolean) => {
    setBusy(id);
    await api.answerAccess(id, ok).catch((e) => toast(errorText(e, lang), true));
    await qc.invalidateQueries({ queryKey: ['accessRequests'] });
    setBusy(null);
  };
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <View style={[styles.flex, { backgroundColor: colors.bg }]}>
      <View style={styles.pad}><PaymentWaitingLink /><Chips<Status> animateFilter testID="request-status" value={status} onChange={setStatus} options={STATUSES.map((s) => ({ value: s, label: ot(lang, s === 'all' ? 'all' : s) }))} /></View>
      {list.isPending ? <Loading kind="people" label={t(lang, 'loading')} /> : list.isError ? <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} /> : (
        <FlashList
          data={items}
          keyExtractor={(r) => String(r.id)}
          onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
          ListEmptyComponent={<EmptyView title={ot(lang, 'noRequests')} icon="lock" actionLabel={t(lang, 'openUnits')} onAction={() => nav.navigate('UnitsList')} />}
          extraData={busy}
          renderItem={({ item }) => (
            <View testID={`request-${item.id}`} style={[styles.card, elev('md'), { backgroundColor: colors.card, borderColor: colors.border }]}>
              <PressableScale soft accessibilityRole="button" onPress={() => nav.navigate('Unit', { code: item.code })}><Text variant="body" weight="bold" style={{ color: colors.primaryInk }}>{item.code}</Text></PressableScale>
              <Text style={{ color: colors.text }}>{item.broker_name} · {ot(lang, item.status)}{item.decided_by_name ? ` (${item.decided_by_name})` : ''}</Text>
              {item.status === 'pending' ? (
                <View style={styles.row}>
                  <Button testID={`approve-${item.id}`} label={ot(lang, 'approve')} disabled={busy !== null} onPress={() => answer(item.id, true)} />
                  <Button testID={`decline-${item.id}`} label={ot(lang, 'decline')} variant="secondary" disabled={busy !== null} onPress={() => answer(item.id, false)} />
                </View>
              ) : null}
            </View>
          )}
        />
      )}
    </View>
  );
}

const ROUTE_TEXT: [RegExp, string, string][] = [
  [/^POST \/team\/invite/, 'ضاف عضو للفريق', 'Invited a team member'],
  [/^POST \/team\/[^/]+\/deactivate/, 'أوقف عضو', 'Deactivated a member'],
  [/^POST \/team\/[^/]+\/reactivate/, 'فعّل عضو', 'Reactivated a member'],
  [/^POST \/team\/[^/]+\/delete/, 'مسح عضو', 'Deleted a member'],
];
/** Readable text for an activity row: a raw "POST /team/invite" is mapped, or humanised when the route is unknown. */
export function activityText(text: string, ar: boolean): string {
  const m = /^(GET|POST|PUT|PATCH|DELETE)\s+(\/\S*)$/.exec(text.trim());
  if (!m) return text;
  const known = ROUTE_TEXT.find(([re]) => re.test(text.trim()));
  if (known) return ar ? known[1] : known[2];
  const words = m[2].split('/').filter((x) => x && !/^[0-9a-f-]{8,}$/i.test(x) && !/^\d+$/.test(x)).join(' ').replace(/[_-]+/g, ' ').trim();
  const verb = ({ POST: ['عمل', 'Did'], PUT: ['عدّل', 'Changed'], PATCH: ['عدّل', 'Changed'], DELETE: ['مسح', 'Removed'], GET: ['فتح', 'Opened'] } as Record<string, [string, string]>)[m[1]];
  return `${ar ? verb[0] : verb[1]} ${words}`.trim();
}

/** Who did what, when (managers see data requests; the agency owner sees everything). Kept 90 days. */
export function ActivityLogScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const list = useInfiniteQuery({
    queryKey: ['activityLog'],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => api.activityLog(pageParam),
    getNextPageParam: (last, all) => (last.more ? all.length : undefined),
  });
  if (list.isPending) return <Loading kind="people" label={t(lang, 'loading')} />;
  if (list.isError && !list.data) return <ErrorView message={errorText(list.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await list.refetch(); }} />;
  const items = list.data.pages.flatMap((p) => p.items);
  return (
    <FlashList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={styles.pad}
      data={items}
      keyExtractor={(r) => String(r.id)}
      onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
      ListEmptyComponent={<EmptyView title={lang === 'ar' ? 'مفيش نشاط لسه.' : 'No activity yet.'} icon="folder" actionLabel={t(lang, 'openUnits')} onAction={() => nav.navigate('UnitsList')} />}
      renderItem={({ item, index }) => (
        <TimelineEntry at={item.at} title={activityText(item.text, lang === 'ar')} actor={item.who} lang={lang}
          first={index === 0} last={index === items.length - 1} />
      )}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  card: { marginHorizontal: spacing.lg, marginTop: spacing.sm, borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.xs },
});

import React, { useState } from 'react';
import { PressableScale } from '../components/PressableScale';
import type { LeaseRow } from '@wehdathub/shared';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { LeaseActions, type LeaseAction } from '../components/LeaseActions';
import { LeaseAssign } from '../components/LeaseAssign';
import { Chip } from '../components/Chip';
import { FlatList, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { EmptyView, ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { radius, spacing, useTheme } from '../theme';

/** Leases being tracked (own, the team's for a team lead, all for managers), soonest end first. Tap opens the unit's lease card. */
export function LeasesScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const params = useRoute().params as RootStackParams['Leases'];
  const expired = Boolean(params?.expired);
  const soon = Boolean(params?.soon);
  const unassigned = Boolean(params?.unassigned);
  const role = useAuth((s) => s.broker?.role);
  const manager = ['owner', 'manager', 'admin'].includes(role ?? '');
  const [picked, setPicked] = useState<string[]>([]);
  const [assigning, setAssigning] = useState<string[] | null>(null);
  const ar = lang === 'ar';
  const [action, setAction] = useState<{ lease: LeaseRow; mode: LeaseAction } | null>(null);
  const q = useInfiniteQuery({
    queryKey: ['leases', expired, soon, params?.scope, unassigned, params?.broker, params?.team], initialPageParam: 0,
    queryFn: ({ pageParam }) => api.leases(soon, expired, pageParam, params?.scope, unassigned, { broker: params?.broker, team: params?.team }),
    getNextPageParam: (page) => page.nextOffset ?? undefined,
  });
  if (q.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const items = [...new Map(q.data.pages.flatMap((page) => page.items).map((item) => [item.code, item])).values()];
  return (
    <>
    <FlatList
      testID="leases-list"
      style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.pad}
      data={items} keyExtractor={(z) => z.code}
      refreshing={q.isRefetching} onRefresh={() => { void q.refetch(); }}
      onEndReached={() => { if (q.hasNextPage && !q.isFetching && !q.isFetchNextPageError) void q.fetchNextPage({ cancelRefetch: false }); }}
      ListFooterComponent={q.isFetchNextPageError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.fetchNextPage({ cancelRefetch: false }); }} /> : undefined}
      ListHeaderComponent={expired || soon || unassigned ? <View style={styles.header}>
        {unassigned ? <>
          <Text weight="bold">{t(lang, 'leaseUnassigned')}</Text>
          {items.length ? <View style={styles.row}>
            <Chip testID="lease-pick-all" label={t(lang, 'leaseSelectAll')} selected={picked.length === Math.min(items.length, 200)}
              onPress={() => setPicked(picked.length === Math.min(items.length, 200) ? [] : items.slice(0, 200).map((z) => z.code))} />
            <Button home size="sm" testID="lease-assign-picked" disabled={!picked.length} label={`${t(lang, 'leaseAssignSelected')} (${picked.length})`} onPress={() => setAssigning(picked)} />
          </View> : null}
        </> : null}
        {expired ? <Text weight="bold">{t(lang, 'leaseActionExpired')}</Text> : null}
        {soon ? <Text weight="bold">{t(lang, 'leaseActionSoon')}</Text> : null}
      </View> : undefined}
      ListEmptyComponent={<EmptyView title={t(lang, unassigned ? 'leasesAllAssigned' : 'leasesEmpty')} icon="key" actionLabel={lang === 'ar' ? 'افتح الصفقات' : 'Open deals'} onAction={() => nav.navigate('DealsHub')} />}
      renderItem={({ item: z }) => {
        const days = z.daysLeft;
        const status = z.done ? (t(lang, 'leaseActionHandled'))
          : days < 0 ? (ar ? `انتهى من ${duration(-days, ar)}` : `Ended ${duration(-days, ar)} ago`)
          : days === 0 ? (t(lang, 'leaseActionToday'))
          : ar ? `فاضل ${duration(days, ar)}` : `${duration(days, ar)} left`;
        return <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <PressableScale soft testID={`lease-${z.code}`} accessibilityRole="button" accessibilityLabel={`${t(lang, 'leaseActionOpenUnit')} ${z.code} · ${status}`}
            onPress={() => nav.navigate('Unit', { code: z.code })} style={styles.header}>
            <View style={styles.row}>
              <Text variant="body" weight="bold" style={{ color: colors.text }}>{z.code}</Text>
              <Text weight="bold" style={{ color: z.done ? colors.muted : days <= 0 ? colors.danger : days <= 7 ? colors.warnInk : colors.accentInk }}>{status}</Text>
            </View>
            <Text style={{ color: colors.muted }}>{t(lang, 'leaseActionEnd')} · {displayDate(z.end)}</Text>
          </PressableScale>
          <Text style={{ color: colors.text }}>{t(lang, 'leaseActionTenant')} · {z.tenant_name || z.tenant_ref || (t(lang, 'leaseActionUnknown'))}{z.hasTenantPhone === false ? ` · ${t(lang, 'leaseNoNumber')}` : ''}</Text>
          <Text style={{ color: colors.text }}>{t(lang, 'leaseActionOwner')} · {z.ownerName || (t(lang, 'leaseActionUnknown'))}{z.hasOwnerPhone === false ? ` · ${t(lang, 'leaseNoNumber')}` : ''}</Text>
          {unassigned ? <View style={styles.row}>
            <Chip testID={`lease-pick-${z.code}`} appearance="filter" label={t(lang, 'leasePick')} selected={picked.includes(z.code)}
              onPress={() => setPicked(picked.includes(z.code) ? picked.filter((c) => c !== z.code) : [...picked, z.code])} />
          </View> : <View style={styles.person}>
            {z.broker_name && !z.unassigned ? <Avatar size={28} name={z.broker_name} uri={z.broker_avatar_url} hidden={z.broker_avatar_hidden} /> : null}
            <Text style={[styles.grow, { color: colors.text }]}>{t(lang, 'leaseActionBroker')} · {z.unassigned ? t(lang, 'leaseUnassigned') : z.broker_name}</Text>
            {manager && !z.done ? <Button home size="sm" variant="quiet" testID={`lease-assign-${z.code}`} label={t(lang, 'leaseAssign')} onPress={() => setAssigning([z.code])} /> : null}
          </View>}
          {z.dealCancelled ? <Text style={{ color: colors.danger }}>{t(lang, 'leaseDealCancelled')}</Text> : null}
          {z.doneNote ? <Text style={{ color: colors.muted }}>{t(lang, 'leaseActionReasonLabel')} · {z.doneNote}</Text> : null}
          <View style={styles.row}>
            {(['tenant', 'owner'] as const).map(mode => <View key={mode} style={styles.actionCell}>
              <Button home size="sm" icon={mode === 'tenant' ? 'leads' : 'owners'} variant="secondary" testID={`lease-${mode}-${z.code}`}
                label={mode === 'tenant' ? (t(lang, 'leaseActionTenant')) : (t(lang, 'leaseActionOwner'))} onPress={() => setAction({ lease: z, mode })} />
            </View>)}
            <View style={styles.actionCell}><Button home size="sm" variant="quiet" testID={`lease-manage-${z.code}`} label={t(lang, 'leaseActionContract')} onPress={() => setAction({ lease: z, mode: 'manage' })} /></View>
          </View>
        </View>;
      }}
    />
    {assigning ? <LeaseAssign codes={assigning} onClose={() => setAssigning(null)} onDone={() => { setAssigning(null); setPicked([]); }} /> : null}
    {action ? <LeaseActions {...action} onClose={() => setAction(null)} openUnit={() => { setAction(null); nav.navigate('Unit', { code: action.lease.code }); }} /> : null}
    </>
  );
}

const displayDate = (iso: string) => iso.split('-').reverse().join('/');
function duration(n: number, ar: boolean) {
  if (!ar) return `${n} ${n === 1 ? 'day' : 'days'}`;
  return n === 1 ? 'يوم' : n === 2 ? 'يومين' : `${n} ${n <= 10 ? 'أيام' : 'يوم'}`;
}

const styles = StyleSheet.create({
  pad: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.xs, paddingBottom: spacing.sm },
  grow: { flex: 1 },
  actionCell: { flexGrow: 1, flexShrink: 0 },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm },
  row: { gap: spacing.sm, flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});

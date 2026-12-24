import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { CommissionView } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { teamOptions } from '../queries';
import { useRights } from '../rights';
import { isSoloAccount } from '../soloAccount';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { CommissionDealCard } from './CommissionDealCard';
import { COMMISSION_HELP, CommissionNumbers, noRateText } from './CommissionNumbers';
import { FilterPicker } from './FilterPicker';
import { ErrorView, Loading } from './StateViews';
import { SectionCard } from './SectionCard';
import { StatusBanner } from './StatusBanner';

type Period = 'week' | 'month' | 'all';
const EMPTY = { collected: 'cmNoneIn', owed: 'cmNoneOwed', late: 'cmNoneLate', payout: 'cmNonePayout', office: 'cmNoneIn' } as const;

/** What a link into the money view picks: the open number, the period (or days) and the broker or team. */
export interface CommissionMoneyStart { view?: CommissionView; period?: Period; from?: string; to?: string; broker?: string; team?: string }

/** The Money tab on Commissions (the same figures as the website): the five numbers, and the deals behind the open one. */
export function CommissionMoney({ start, onMoney, onUnit, onDeveloper }: {
  start?: CommissionMoneyStart;
  onMoney?: (ref: string, first?: Record<string, string>) => void;
  onUnit: (code: string) => void;
  onDeveloper: () => void;
}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const rights = useRights();
  const solo = isSoloAccount();
  const [view, setView] = useState<CommissionView>(start?.view ?? 'owed');
  const [period, setPeriod] = useState<Period>(start?.period ?? 'month');
  const [days, setDays] = useState(start?.from && start.to ? { from: start.from, to: start.to } : null);
  const [who, setWho] = useState(start?.broker ? `broker:${start.broker}` : start?.team ? `team:${start.team}` : 'all');
  useEffect(() => {
    if (!start) return;
    if (start.view) setView(start.view);
    if (start.period) setPeriod(start.period);
    setDays(start.from && start.to ? { from: start.from, to: start.to } : null);
    setWho(start.broker ? `broker:${start.broker}` : start.team ? `team:${start.team}` : 'all');
  }, [start]);
  const manager = !solo && Boolean(rights.manager || rights.agencyOwner);
  const team = useQuery(teamOptions(manager));
  const [kind, id] = who.split(':');
  const filter = { view, ...days, ...(kind === 'broker' ? { broker: id } : kind === 'team' ? { team: id } : {}) };
  const q = useInfiniteQuery({
    queryKey: ['commission-money', period, filter], placeholderData: keepPreviousData, initialPageParam: 0,
    queryFn: ({ pageParam }) => api.commissionMoney(period, { ...filter, page: pageParam }),
    getNextPageParam: ({ current: c }) => ((c.page + 1) * c.pageSize < c.dealsTotal ? c.page + 1 : undefined),
  });
  if (q.isPending) return <Loading kind="rows" label={t(lang, 'loading')} />;
  if (!q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} />;
  const d = q.data.pages[0].current;
  const deals = q.data.pages.flatMap((p) => p.current.deals);
  const warning = noRateText(d, lang);
  const people = team.data?.items ?? [];
  return (
    <View style={styles.wrap}>
      <Chips<Period | 'days'> testID="money-period" value={days ? 'days' : period} onChange={(v) => { if (v !== 'days') { setDays(null); setPeriod(v); } }}
        options={[...(days ? [{ value: 'days' as const, label: `${days.from} – ${days.to}` }] : []), { value: 'week', label: t(lang, 'weekShort') }, { value: 'month', label: t(lang, 'monthShort') }, { value: 'all', label: t(lang, 'dlAll') }]} />
      {manager && people.length > 1 ? <FilterPicker testID="money-who" label={t(lang, 'cmBroker')} value={who} onChange={setWho} options={[
        { value: 'all', label: t(lang, 'cmAll') },
        ...people.filter((p) => p.role === 'team_lead').map((p) => ({ value: `team:${p.id}`, label: t(lang, 'cmTeam').replace('{name}', p.name) })),
        ...people.map((p) => ({ value: `broker:${p.id}`, label: p.name })),
      ]} /> : null}
      <CommissionNumbers data={d} lang={lang} solo={solo} view={d.view} onPick={setView} />
      <Text testID="cm-help" variant="bodySm" style={{ color: colors.muted }}>{t(lang, COMMISSION_HELP[d.view])}</Text>
      {warning ? <StatusBanner testID="cm-no-rate" tone="warn" message={warning} /> : null}
      {deals.length ? deals.map((deal) => (
        <CommissionDealCard key={deal.dealId} deal={deal} view={d.view} lang={lang} solo={solo} onMoney={onMoney} onUnit={onUnit} onDeveloper={onDeveloper} />
      )) : (
        <SectionCard testID="cm-empty" title={t(lang, EMPTY[d.view])}>
          {d.view === 'late' && d.counts.noDate ? <>
            <Text style={{ color: colors.muted }}>{t(lang, 'cmNoDate').replace('{n}', String(d.counts.noDate))}</Text>
            <Button size="sm" variant="secondary" label={t(lang, 'cmSetDates')} onPress={() => setView('owed')} />
          </> : <Text style={{ color: colors.muted }}>{t(lang, COMMISSION_HELP[d.view])}</Text>}
        </SectionCard>
      )}
      {q.hasNextPage ? <Button testID="cm-more" variant="secondary" loading={q.isFetchingNextPage} label={t(lang, 'cmMore')} onPress={() => q.fetchNextPage()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: spacing.md } });

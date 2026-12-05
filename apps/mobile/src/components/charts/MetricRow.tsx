import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { AR_LOCALE, formatEgp, type AssistantCard, type AssistantEvidenceFilter, type Lang } from '@wehdathub/shared';
import { api } from '../../api';
import { useAuth } from '../../auth';
import { dealStatusLabel, t } from '../../i18n';
import { waitDuration } from '../../dates';
import { Sheet } from '../Sheet';
import { AppText as Text } from '../AppText';
import { Button } from '../Button';
import { spacing } from '../../theme';
import { KpiTile } from '../SectionCard';
import { ChartFrame } from './ChartFrame';

type Card = Extract<AssistantCard, { kind: 'metric_row' }>;

/** KPI tiles; a tile shows an up or down delta against the previous period when the server sent one. */
export function MetricRow({ card, lang, num, onNavigate, onOpenLead }: {
  card: Card;
  lang: Lang;
  num: (n: number) => string;
  onNavigate?: (s: string, p?: Record<string, unknown>) => void;
  onOpenLead: (ref: string) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const item = selected == null ? undefined : card.items[selected];
  return (
    <ChartFrame testID="card-metric-row" title={card.title} subtitle={card.comparisonLabel} summary={card.summary} link={card.link} onNavigate={onNavigate}>
      <View style={styles.grid}>
        {(card.items ?? []).map((item, i) => {
          const val = typeof item.value === 'number' ? (item.unit === 'EGP' ? formatEgp(item.value) : num(item.value)) : String(item.value);
          const d = typeof item.delta === 'number' && item.delta !== 0 ? item.delta : null;
          return (
            <KpiTile
              keepZero
              key={`${item.label}-${i}`}
              label={item.label}
              value={val}
              hint={d == null ? undefined : `${d > 0 ? '▲' : '▼'} ${num(Math.abs(d))}`}
              onPress={item.evidence ? () => setSelected((current) => current === i ? null : i) : undefined}
              tone={d != null ? ((item.deltaGood ?? d > 0) ? 'ok' : 'critical') : (item.tone ?? 'neutral')}
            />
          );
        })}
      </View>
      {item?.evidence ? <EvidenceRows key={selected} filter={item.evidence} label={item.label} lang={lang} onOpenLead={onOpenLead} /> : null}
    </ChartFrame>
  );
}

function EvidenceRows({ filter, label, lang, onOpenLead }: {
  filter: AssistantEvidenceFilter;
  label: string;
  lang: Lang;
  onOpenLead: (ref: string) => void;
}) {
  const brokerId = useAuth((state) => state.broker?.id);
  const [dealRef, setDealRef] = useState<string | null>(null);
  const dealQuery = useQuery({
    queryKey: ['assistant-deal', brokerId, dealRef],
    queryFn: () => api.dealDetail(dealRef!),
    enabled: dealRef !== null,
    gcTime: 0,
    retry: false,
  });
  const deal = dealQuery.data?.deal;
  const result = useInfiniteQuery({
    queryKey: ['assistant-evidence', brokerId, filter],
    queryFn: ({ pageParam }) => api.assistantEvidence(filter, pageParam),
    initialPageParam: 0,
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    gcTime: 0,
    retry: false,
  });
  const format = new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo',
  });
  const rows = result.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <View testID="assistant-evidence" style={styles.evidence}>
      <Text accessibilityRole="header" weight="bold">{label}</Text>
      {result.isPending ? <ActivityIndicator accessibilityLabel={t(lang, 'loading')} /> : null}
      {rows.map((row) => {
        const detail = <><Text weight="bold">{row.ref}{row.name ? ` · ${row.name}` : ''}</Text>
          <Text variant="caption">
            {row.at ? format.format(new Date(row.at)) : ''}
            {row.minutes == null ? '' : ` · ${waitDuration(row.minutes, lang)}`}
            {row.value == null ? '' : ` · ${formatEgp(Number(row.value))} ${t(lang, 'egp')}`}
            {row.commission == null ? '' : ` · ${t(lang, 'dlRecorded')}: ${formatEgp(Number(row.commission))} ${t(lang, 'egp')}`}
          </Text></>;
        return <Pressable key={row.id} accessibilityRole="button" onPress={() => filter.kind === 'deals' ? setDealRef(row.ref) : onOpenLead(row.ref)}>{detail}</Pressable>;
      })}
      {dealRef ? (
        <Sheet visible title={dealRef} onClose={() => setDealRef(null)} testID="assistant-deal">
          {dealQuery.isPending ? <ActivityIndicator accessibilityLabel={t(lang, 'loading')} /> : null}
          {dealQuery.isError ? <Button label={t(lang, 'sh_retry')} onPress={() => dealQuery.refetch()} /> : null}
          {deal ? <>
            <Text weight="bold">{[deal.client_name, deal.unit_code].filter(Boolean).join(' · ')}</Text>
            <Text>{dealStatusLabel(String(deal.status), lang === 'ar')} · {format.format(new Date(String(deal.closed_at)))}</Text>
            <Text>{formatEgp(Number(deal.price))} {t(lang, 'egp')}</Text>
            <Text>{t(lang, 'dlRecorded')}: {formatEgp(Number(deal.commission_total))} {t(lang, 'egp')}</Text>
            {deal.closing_broker_name ? <Text>{t(lang, 'dlCloser')}: {String(deal.closing_broker_name)}</Text> : null}
            {deal.notes ? <ScrollView style={styles.notes}><Text>{String(deal.notes)}</Text></ScrollView> : null}
          </> : null}
          <Button variant="quiet" label={t(lang, 'closePanel')} onPress={() => setDealRef(null)} />
        </Sheet>
      ) : null}
      {!result.isPending && !result.isError && !rows.length ? <Text>{t(lang, 'ixNoData')}</Text> : null}
      {result.isError ? <Button variant="quiet" size="sm" label={t(lang, 'sh_retry')}
        onPress={() => result.isFetchNextPageError ? result.fetchNextPage() : result.refetch()} /> : null}
      {result.hasNextPage && !result.isError ? <Button testID="assistant-evidence-more" variant="quiet" size="sm" label={t(lang, 'tcMore')}
        loading={result.isFetchingNextPage} onPress={() => result.fetchNextPage()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  evidence: { gap: spacing.sm },
  notes: { maxHeight: 160 },
});

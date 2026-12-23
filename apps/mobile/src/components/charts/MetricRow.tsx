import React, { useState } from 'react';
import { PressableScale } from '../PressableScale';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { AR_LOCALE, formatEgp, type AssistantCard, type AssistantEvidenceFilter, type Lang } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang, useAuth } from '../../auth';
import { dealStatusLabel, t } from '../../i18n';
import { waitDuration } from '../../dates';
import { Sheet } from '../Sheet';
import { errorText } from '../../errors';
import { AppText as Text } from '../AppText';
import { Button } from '../Button';
import { spacing, typeScale, useTheme } from '../../theme';
import { Chevron } from '../Icon';
import type { BadgeTone } from '../SectionCard';
import { ChartFrame } from './ChartFrame';

type Card = Extract<AssistantCard, { kind: 'metric_row' }>;

export interface MetricCellItem {
  key: string;
  label: string;
  value: string;
  /** Shown beside the value: a delta such as "▲ 3" or a short note. */
  hint?: string;
  tone?: BadgeTone;
  onPress?: () => void;
}

const toneInk = (colors: ReturnType<typeof useTheme>['colors'], tone: BadgeTone | undefined) =>
  ({ critical: colors.badInk, warn: colors.warnInk, ok: colors.okInk, neutral: colors.muted })[tone ?? 'neutral'];

/** Figures in two columns, split by hairlines; each cell is as tall as its content. Zero figures stay: a zero is the answer. */
export function MetricGrid({ items }: { items: MetricCellItem[] }) {
  const { colors } = useTheme();
  const rtl = currentLang() === 'ar';
  const line = { borderColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth };
  return (
    <View style={styles.grid}>
      {items.map((it, i) => {
        const cell = [
          styles.cell,
          i >= 2 && line,
          i % 2 === 1 && { borderStartWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
        ];
        const body = (
          <>
            <View style={styles.cellLabelRow}>
              <Text numberOfLines={1} style={[styles.cellLabel, { color: colors.muted }]}>{it.label}</Text>
              {it.onPress ? <Chevron rtl={rtl} color={colors.muted} /> : null}
            </View>
            <View style={styles.cellValueRow}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.cellValue, { color: colors.text }]}>{it.value}</Text>
              {it.hint ? <Text numberOfLines={1} style={[styles.cellHint, { color: toneInk(colors, it.tone) }]}>{it.hint}</Text> : null}
            </View>
          </>
        );
        return it.onPress ? (
          <PressableScale soft key={it.key} accessibilityRole="button" accessibilityLabel={`${it.label}: ${it.value}`} onPress={it.onPress}
            style={[...cell]}>
            {body}
          </PressableScale>
        ) : <View key={it.key} accessibilityLabel={`${it.label}: ${it.value}`} style={cell}>{body}</View>;
      })}
    </View>
  );
}

/** Figures for the metric card; a figure shows an up or down delta against the previous period when the server sent one. */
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
      <MetricGrid items={(card.items ?? []).map((it, i) => {
        const val = typeof it.value === 'number' ? (it.unit === 'EGP' ? `${formatEgp(it.value)} ${t(lang, 'egp')}` : num(it.value)) : String(it.value);
        const d = typeof it.delta === 'number' && it.delta !== 0 ? it.delta : null;
        return {
          key: `${it.label}-${i}`,
          label: it.label,
          value: val,
          hint: d == null ? undefined : `${d > 0 ? '▲' : '▼'} ${num(Math.abs(d))}`,
          tone: d != null ? ((it.deltaGood ?? d > 0) ? 'ok' : 'critical') : (it.tone ?? 'neutral'),
          onPress: it.evidence ? () => setSelected((current) => current === i ? null : i) : undefined,
        };
      })} />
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
  const { colors } = useTheme();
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
        return <PressableScale soft key={row.id} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => filter.kind === 'deals' ? setDealRef(row.ref) : onOpenLead(row.ref)}>{detail}</PressableScale>;
      })}
      {dealRef ? (
        <Sheet visible title={dealRef} onClose={() => setDealRef(null)} testID="assistant-deal">
          {dealQuery.isPending ? <ActivityIndicator accessibilityLabel={t(lang, 'loading')} /> : null}
          {dealQuery.isError ? <><Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(dealQuery.error, lang)}</Text><Button label={t(lang, 'sh_retry')} onPress={() => dealQuery.refetch()} /></> : null}
          {deal ? <>
            <Text weight="bold">{[deal.client_name, deal.unit_code].filter(Boolean).join(' · ')}</Text>
            <Text>{dealStatusLabel(String(deal.status), lang === 'ar')} · {deal.closed_at ? format.format(new Date(String(deal.closed_at))) : '—'}</Text>
            <Text>{formatEgp(Number(deal.price))} {t(lang, 'egp')}</Text>
            <Text>{t(lang, 'dlRecorded')}: {formatEgp(Number(deal.commission_total))} {t(lang, 'egp')}</Text>
            {deal.closing_broker_name ? <Text>{t(lang, 'dlCloser')}: {String(deal.closing_broker_name)}</Text> : null}
            {deal.notes ? <ScrollView style={styles.notes}><Text>{String(deal.notes)}</Text></ScrollView> : null}
          </> : null}
          <Button variant="quiet" label={t(lang, 'closePanel')} onPress={() => setDealRef(null)} />
        </Sheet>
      ) : null}
      {!result.isPending && !result.isError && !rows.length ? <Text>{t(lang, 'ixNoData')}</Text> : null}
      {result.isError ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(result.error, lang)}</Text> : null}
      {result.isError ? <Button variant="quiet" size="sm" label={t(lang, 'sh_retry')}
        onPress={() => result.isFetchNextPageError ? result.fetchNextPage() : result.refetch()} /> : null}
      {result.hasNextPage && !result.isError ? <Button testID="assistant-evidence-more" variant="quiet" size="sm" label={t(lang, 'tcMore')}
        loading={result.isFetchingNextPage} onPress={() => result.fetchNextPage()} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '50%', paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, gap: spacing.xs },
  cellLabelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  cellLabel: { flex: 1, fontSize: typeScale.caption.fontSize, lineHeight: typeScale.caption.lineHeight, fontWeight: '600' },
  cellValueRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing.xs },
  cellValue: { flexShrink: 1, fontSize: typeScale.title.fontSize, lineHeight: typeScale.title.lineHeight, fontWeight: '800', fontVariant: ['tabular-nums'] },
  cellHint: { fontSize: typeScale.caption.fontSize, lineHeight: typeScale.caption.lineHeight, fontWeight: '700', fontVariant: ['tabular-nums'] },
  evidence: { gap: spacing.sm },
  notes: { maxHeight: 160 },
});

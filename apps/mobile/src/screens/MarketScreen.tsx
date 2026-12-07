import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { useQuery } from '@tanstack/react-query';
import type { Lang, MarketData, MarketFunnelRow, MarketPlace } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { Card } from '../components/Card';
import { ErrorView, Loading } from '../components/StateViews';
import { errorText } from '../errors';
import { t } from '../i18n';
import { ALL_TYPES, labelOf } from '../unitOptions';
import { radius, spacing, useTheme } from '../theme';

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const n = (v: number | null | undefined) => (v === null || v === undefined ? null : nf.format(v));
const place = (p: MarketPlace, lang: Lang) => (lang === 'en' ? p.name_en || p.name_ar : p.name_ar || p.name_en) || '—';
const kind = (p: MarketPlace, lang: Lang) => `${p.property_type === 'any' || p.property_type === 'all' ? t(lang, 'mk_allTypes') : labelOf(ALL_TYPES, p.property_type, lang) ?? p.property_type} · ${p.listing_type === 'rent' ? t(lang, 'mk_rent') : t(lang, 'mk_sale')}`;
const RATES = [['contacted_pct', 'mk_contacted'], ['viewing_pct', 'mk_viewing'], ['deals_pct', 'mk_deals'], ['lost_pct', 'mk_lost']] as const;

/** A thin bar: the value against the largest value of its list. */
function Bar({ value, max }: { value: number | null; max: number }) {
  const { colors } = useTheme();
  return <View style={[styles.track, { backgroundColor: colors.cardSubtle }]}><View style={[styles.fill, { backgroundColor: colors.primary, width: `${Math.max(2, Math.min(100, ((value ?? 0) / Math.max(1, max)) * 100))}%` }]} /></View>;
}

function Funnel({ own, market, lang }: { own: MarketFunnelRow[]; market: MarketFunnelRow[]; lang: Lang }) {
  const { colors } = useTheme();
  const months = [...new Set([...own.map((o) => o.month), ...market.map((m) => m.month)])].sort().slice(-6).reverse();
  const rate = (row: MarketFunnelRow | undefined, k: (typeof RATES)[number][0]) => (row ? n(row.rates?.[k]) : null);
  return (
    <Card testID="mk-funnel">
      <Text variant="heading" weight="bold" style={{ color: colors.text }}>{t(lang, 'mk_funnel')}</Text>
      {months.length ? months.map((mo) => {
        const o = own.find((x) => x.month === mo);
        const m = market.find((x) => x.month === mo);
        return (
          <View key={mo} testID={`mk-funnel-${mo}`} style={styles.block}>
            <Text weight="bold" style={{ color: colors.text }}>{mo}</Text>
            {([[t(lang, 'mk_agency'), o], [t(lang, 'mk_median'), m]] as const).map(([label, row]) => (
              <Text key={label} variant="caption" style={{ color: colors.muted }}>
                {label}: {row ? `${t(lang, 'mk_leads')} ${n(row.leads)} · ` : t(lang, 'mk_few')}
                {row ? RATES.map(([k, key]) => `${t(lang, key)} ${rate(row, k) === null ? '—' : `${rate(row, k)}%`}`).join(' · ') : ''}
                {row && row.response_min !== null ? ` · ${t(lang, 'mk_firstReply')} ${n(row.response_min)}` : ''}
              </Text>
            ))}
          </View>
        );
      }) : <Text style={{ color: colors.muted }}>{t(lang, 'mk_empty')}</Text>}
    </Card>
  );
}

/** Managers: the agency's lead funnel beside the market median, then demand, price per m², time to close and seasons for the places where it has units. */
export function MarketScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const q = useQuery({ queryKey: ['market'], queryFn: () => api.market() });
  if (q.isPending) return <Loading label={t(lang, 'loading')} />;
  if (q.isError && !q.data) return <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => { q.refetch(); }} />;
  const d: MarketData = q.data;
  const r = d.reports;
  const maxSearch = Math.max(1, ...r.demand.map((x) => x.searches ?? 0));
  const maxPrice = Math.max(1, ...r.prices.flatMap((x) => x.trend.map((p) => p.p50)));
  const maxSeason = Math.max(1, ...r.seasonality.map((x) => x.new_units ?? 0), ...r.seasonality.map((x) => x.searches ?? 0));
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <Text style={{ color: colors.muted }}>{t(lang, 'mk_hint')}</Text>
      <Funnel own={d.agencyFunnel} market={d.marketFunnel} lang={lang} />
      {d.placesN ? (
        <>
          <Card testID="mk-demand">
            <Text variant="heading" weight="bold" style={{ color: colors.text }}>{t(lang, 'mk_demand')}</Text>
            <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'mk_demandHint')}</Text>
            {r.demand.length ? r.demand.map((x, i) => (
              <View key={i} style={styles.block}>
                <Text weight="bold" style={{ color: colors.text }}>{place(x, lang)} · {kind(x, lang)}{x.hot ? ' 🔥' : ''}</Text>
                {x.suppressed ? <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'mk_few')}</Text> : (
                  <>
                    <Bar value={x.searches} max={maxSearch} />
                    <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'mk_searches')} {n(x.searches)} · {t(lang, 'mk_noResult')} {n(x.zero_result)} ({x.zero_pct}%) · {t(lang, 'mk_supply')} {n(x.supply) ?? t(lang, 'mk_few')}</Text>
                  </>
                )}
              </View>
            )) : <Text style={{ color: colors.muted }}>{t(lang, 'mk_empty')}</Text>}
          </Card>
          <Card testID="mk-prices">
            <Text variant="heading" weight="bold" style={{ color: colors.text }}>{t(lang, 'mk_prices')}</Text>
            <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'mk_pricesHint')}</Text>
            {r.prices.length ? r.prices.map((x, i) => (
              <View key={i} style={styles.block}>
                <Text weight="bold" style={{ color: colors.text }}>{place(x, lang)} · {kind(x, lang)}</Text>
                <Text style={{ color: colors.primaryInk }}>{n(x.last.p50)} ({n(x.last.p25)} – {n(x.last.p75)})</Text>
                {x.trend.slice(-6).map((p) => <View key={p.month} style={styles.line}><Text variant="caption" style={[styles.month, { color: colors.muted }]}>{p.month}</Text><View style={styles.flex}><Bar value={p.p50} max={maxPrice} /></View><Text variant="caption" style={{ color: colors.muted }}>{n(p.p50)}</Text></View>)}
              </View>
            )) : <Text style={{ color: colors.muted }}>{t(lang, 'mk_empty')}</Text>}
          </Card>
          <Card testID="mk-close">
            <Text variant="heading" weight="bold" style={{ color: colors.text }}>{t(lang, 'mk_close')}</Text>
            <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'mk_closeHint')}</Text>
            {r.closing.length ? r.closing.map((x, i) => (
              <View key={i} style={styles.block}>
                <Text weight="bold" style={{ color: colors.text }}>{place(x, lang)} · {kind(x, lang)}</Text>
                <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'mk_sold')} {n(x.sold)} · {t(lang, 'mk_days')} {n(x.days) ?? t(lang, 'mk_few')} · {t(lang, 'mk_gap')} {x.gap_pct === null ? t(lang, 'mk_few') : `${n(x.gap_pct)}%`}</Text>
              </View>
            )) : <Text style={{ color: colors.muted }}>{t(lang, 'mk_empty')}</Text>}
          </Card>
          <Card testID="mk-season">
            <Text variant="heading" weight="bold" style={{ color: colors.text }}>{t(lang, 'mk_season')}</Text>
            {r.seasonality.length ? r.seasonality.slice(-12).map((x) => (
              <View key={x.month} style={styles.block}>
                <Text variant="caption" style={{ color: colors.muted }}>{x.month} · {t(lang, 'mk_newUnits')} {n(x.new_units) ?? '—'} · {t(lang, 'mk_searches')} {n(x.searches) ?? '—'}</Text>
                <Bar value={x.new_units} max={maxSeason} />
              </View>
            )) : <Text style={{ color: colors.muted }}>{t(lang, 'mk_empty')}</Text>}
          </Card>
        </>
      ) : <Text testID="mk-noplaces" style={{ color: colors.muted }}>{t(lang, 'mk_noPlaces')}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.lg, gap: spacing.md },
  block: { gap: spacing.xs, marginTop: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  month: { width: 64 },
  flex: { flex: 1 },
  track: { height: 6, borderRadius: radius.md, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radius.md },
});

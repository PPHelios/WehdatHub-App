import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AR_LOCALE, formatEgp, ltr } from '@wehdathub/shared';
import type { DashboardCommission, Lang } from '@wehdathub/shared';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { VerticalBarChart } from './Charts';
import { Chips } from './Chips';
import { PressableScale } from './PressableScale';
import { MetricStrip, SectionCard } from './SectionCard';

const num = (n: number) => Number(n).toLocaleString('en-US');
const egp = (n: number, lang: Lang) => `${ltr(formatEgp(n))} ${t(lang, 'egp')}`;
const lastDay = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);

/** One line of a growth card: a name that opens something, over its numbers. */
function Line({ name, items, onPress, testID, last }: { name: string; items: { label: string; value: string }[]; onPress?: () => void; testID: string; last: boolean }) {
  const { colors } = useTheme();
  return (
    <PressableScale soft testID={testID} accessibilityRole={onPress ? 'button' : undefined} onPress={onPress}
      style={[styles.line, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}>
      <Text weight="bold" style={{ color: onPress ? colors.primaryInk : colors.text }}>{name}</Text>
      <MetricStrip items={items} />
    </PressableScale>
  );
}

/** Deals, collected and still owed for the last 6 or 12 months; a month opens its deals. */
export function MonthsCard({ months, lang, onMonth }: { months: DashboardCommission['months']; lang: Lang; onMonth?: (range: { from: string; to: string }) => void }) {
  const { colors } = useTheme();
  const [span, setSpan] = useState<'6' | '12'>('6');
  if (!months.some((m) => m.deals || m.collected || m.owed)) return null;
  const rows = months.slice(-Number(span));
  const name = (m: string, year: boolean) => new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-GB', { month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${m}-01T12:00:00Z`));
  return (
    <SectionCard testID="commission-months" title={t(lang, 'cmMonths')} subtitle={t(lang, 'cmMonthsHint')}>
      <Chips testID="months-span" value={span} onChange={setSpan} options={[{ value: '6', label: t(lang, 'cmLast6') }, { value: '12', label: t(lang, 'cmLast12') }]} />
      <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'cmThousands')}</Text>
      <VerticalBarChart labels={rows.map((m) => name(m.month, false))} values={rows.map((m) => Math.round(m.collected / 1000))}
        barColor={colors.chartBar} mutedColor={colors.muted} textColor={colors.text} highlightIndex={rows.length - 1} />
      {[...rows].reverse().filter((m) => m.deals || m.collected || m.owed).map((m, i, all) => (
        <Line key={m.month} testID={`month-${m.month}`} name={name(m.month, true)} last={i === all.length - 1}
          onPress={onMonth ? () => onMonth({ from: `${m.month}-01`, to: lastDay(m.month) }) : undefined}
          items={[{ label: t(lang, 'ixDealsCap'), value: num(m.deals) }, { label: t(lang, 'cmCollected'), value: num(m.collected) }, { label: t(lang, 'cmOwed'), value: num(m.owed) }]} />
      ))}
    </SectionCard>
  );
}

/** Team against team; the server sends no rows unless there are two teams or more. */
export function TeamsCard({ teams, lang, minutes, onTeam, onLate }: {
  teams: DashboardCommission['teams']; lang: Lang; minutes: (m: number | null) => string; onTeam: (id: string) => void; onLate: (id: string) => void;
}) {
  if (!teams.length) return null;
  return (
    <SectionCard testID="team-compare" title={t(lang, 'cmTeams')} subtitle={t(lang, 'cmTeamsHint')}>
      {teams.map((x, i) => (
        <View key={x.id} style={styles.team}>
          <Line testID={`team-${x.id}`} name={t(lang, 'cmTeam').replace('{name}', x.name)} onPress={() => onTeam(x.id)} last={i === teams.length - 1 && !x.late}
            items={[{ label: t(lang, 'ixSLeads'), value: num(x.leads) }, { label: t(lang, 'ixSResp'), value: minutes(x.responseMin) }, { label: t(lang, 'ag_viewings'), value: num(x.viewings) }, { label: t(lang, 'ixSDeals'), value: num(x.deals) }, { label: t(lang, 'ixCommission'), value: num(x.commission) }]} />
          {x.late ? <Button testID={`team-late-${x.id}`} size="sm" variant="critical" label={`${t(lang, 'cmLateCollections')}: ${egp(x.late, lang)}`} onPress={() => onLate(x.id)} /> : null}
        </View>
      ))}
    </SectionCard>
  );
}

/** What the ads cost and the commission they brought: only campaigns with a cost, and leads tied to one. */
export function AdsCard({ ads, lang, onCampaign, onAll }: { ads: NonNullable<DashboardCommission['ads']>; lang: Lang; onCampaign: (id: string) => void; onAll: () => void }) {
  const { colors } = useTheme();
  return (
    <SectionCard testID="ads-return" title={t(lang, 'cmAds')}>
      <Text style={{ color: colors.text }}>{ads.spend
        ? t(lang, 'cmAdsLine').replace('{spend}', egp(ads.spend, lang)).replace('{commission}', egp(ads.commission, lang)).replace('{n}', num(ads.deals))
        : t(lang, 'cmAdsNone')}</Text>
      {ads.campaigns.map((c, i) => (
        <Line key={c.id} testID={`ads-${c.id}`} name={c.name} onPress={() => onCampaign(c.id)} last={i === ads.campaigns.length - 1}
          items={[{ label: t(lang, 'cmSpend'), value: num(c.spend) }, { label: t(lang, 'ixSLeads'), value: num(c.leads) }, { label: t(lang, 'ixSDeals'), value: num(c.deals) }, { label: t(lang, 'ixCommission'), value: num(c.commission) }]} />
      ))}
      {ads.noCampaign.leads ? <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'cmAdsNoCampaign').replace('{n}', num(ads.noCampaign.leads))}</Text> : null}
      <Button size="sm" variant="quiet" label={t(lang, ads.campaigns.length ? 'cmAdsAll' : 'cmAdsAdd')} onPress={onAll} />
    </SectionCard>
  );
}

const styles = StyleSheet.create({ line: { gap: spacing.xs, paddingVertical: spacing.sm }, team: { gap: spacing.sm } });

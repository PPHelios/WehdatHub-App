import React from 'react';
import { StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { AR_LOCALE, LEAD_STAGES, formatEgp, type Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { stageLabel, t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { ErrorView, Loading } from '../components/StateViews';
import { StatRow } from '../components/StatRow';
import type { ReportSpec } from './thread';


/** A short version of a report, shown inside the chat. The full screen opens from the button. */
export function ReportInline({ report, lang, onOpenFull }: { report: ReportSpec; lang: Lang; onOpenFull: () => void }) {
  const { colors } = useTheme();
  const number = new Intl.NumberFormat(lang === 'ar' ? AR_LOCALE : 'en-EG');
  const period = report.dealLastMonth ? 'last' : 'recent';
  const filters = report.leadFilters;
  const deals = useQuery({ queryKey: ['chat-deals', period], queryFn: () => api.dealReport(period), enabled: report.kind === 'deals' });
  // A named broker needs the team list to resolve, so those counts are left to the full report.
  const leadsOn = report.kind === 'leads' && !report.assignee;
  const leads = useQuery({ queryKey: ['chat-lead-counts', filters?.lookup ?? '', filters?.queue ?? '', Boolean(filters?.assigned)], queryFn: () => api.leadCounts(filters?.lookup, undefined, filters?.assigned ? 'last' : undefined, filters?.queue), enabled: leadsOn });
  const board = useQuery({ queryKey: ['dashboard', '30', '', '', ''], queryFn: () => api.dashboard(30), enabled: report.kind === 'dashboard' || report.kind === 'ranking' });
  const q = report.kind === 'deals' ? deals : report.kind === 'leads' ? leads : board;
  const active = report.kind !== 'leads' || leadsOn;
  const weeks = deals.data?.summary?.weeks ?? [];
  const stages = leads.data?.counts;
  const d = board.data;
  const rows: { label: string; value: number; text?: string }[] = [];
  // The server's weeks are day blocks of one month (1–7, 8–14, …), so name the days, not "week 2".
  const from = deals.data?.summary ? new Date(deals.data.summary.from) : null;
  const to = deals.data?.summary ? Date.parse(deals.data.summary.to) : 0;
  const month = from ? new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-EG', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(from) : '';
  const monthName = from ? new Intl.DateTimeFormat(lang === 'ar' ? AR_LOCALE : 'en-EG', { month: 'long', timeZone: 'UTC' }).format(from) : '';
  if (report.kind === 'deals' && from) weeks.forEach((n, i) => {
    const start = from.getTime() + i * 7 * 86400000;
    if (start > Date.now()) return; // a week that has not started would read as "no deals"
    const last = new Date(Math.min(start + 7 * 86400000, to) - 86400000).getUTCDate();
    rows.push({ label: `\u200e${number.format(i * 7 + 1)}–${number.format(last)}\u200e ${monthName}`, value: n });
  });
  else if (report.kind === 'leads' && stages) LEAD_STAGES.forEach((s) => rows.push({ label: stageLabel(lang, s), value: stages[s] ?? 0 }));
  else if (report.kind === 'ranking' && d) [...d.board].sort((a, b) => (b.deals ?? 0) - (a.deals ?? 0) || (b.value ?? 0) - (a.value ?? 0)).slice(0, 3).forEach((r) => rows.push({
    label: r.name,
    value: r.deals ?? 0,
    text: `${number.format(r.deals ?? 0)} · ${formatEgp(r.value ?? 0)} ${t(lang, 'egp')}`,
  }));
  else if (report.kind === 'dashboard' && d) rows.push(
    { label: t(lang, 'ixNewLeads'), value: d.leads }, { label: t(lang, 'ixDealsCap'), value: d.deals.n },
    { label: t(lang, 'ixNotContacted'), value: d.uncontacted }, { label: t(lang, 'ixOverdueFu'), value: d.overdue },
  );
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card testID="report-inline" style={styles.card}>
      {active && q.isPending ? <Loading kind="lines" label={t(lang, 'loading')} /> : null}
      {active && q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => q.refetch()} /> : null}
      {report.kind === 'deals' && from ? <Text style={{ color: colors.muted }}>{`${t(lang, 'dealsClosedIn')} · ${month}`}</Text> : null}
      {report.kind === 'deals' && weeks.length ? <Text variant="display" style={{ color: colors.text }}>{number.format(weeks.reduce((a, b) => a + b, 0))}</Text> : null}
      {rows.map((r) => <StatRow key={r.label} label={r.label} value={r.text ?? number.format(r.value)} pct={r.value / max * 100} />)}
      <Button testID="report-open-full" variant="secondary" label={t(lang, 'openFullReport')} onPress={onOpenFull} />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.sm } });

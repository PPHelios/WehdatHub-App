import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ColdCallOutcomeKind, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Pill } from './Pill';
import { Sheet } from './Sheet';
import { ErrorView, Loading } from './StateViews';

const OUTCOME_LABELS: Record<ColdCallOutcomeKind, [ar: string, en: string]> = {
  no_answer: ['مردش', 'No answer'],
  call_back: ['معاودة اتصال', 'Call back'],
  not_interested: ['مش مهتم', 'Not interested'],
  wrong_number: ['رقم غلط', 'Wrong number'],
  do_not_contact: ['ممنوع الاتصال', 'Do not contact'],
  lead_created: ['ليد جديد', 'New lead'],
  lead_linked: ['ليد موجود', 'Existing lead'],
  owner_created: ['مالك جديد', 'New owner'],
  owner_linked: ['مالك موجود', 'Existing owner'],
  unit_created: ['وحدة اتعملت', 'Unit created'],
};

export function ColdCallResultsSheet({ sheetId, lang, onClose }: {
  sheetId: string;
  lang: Lang;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [runId, setRunId] = useState<string | undefined>(undefined);
  const [kind, setKind] = useState<ColdCallOutcomeKind | null>(null);
  const runs = useQuery({ queryKey: ['coldCalls', 'runs', sheetId], queryFn: () => api.coldCallRuns(sheetId) });
  const results = useQuery({
    queryKey: ['coldCalls', 'results', sheetId, runId ?? 'all'],
    queryFn: () => api.coldCallResults(sheetId, { runId }),
  });
  const compare = useQuery({
    queryKey: ['coldCalls', 'compare', sheetId],
    queryFn: () => api.coldCallCompareRuns(sheetId),
    enabled: runId === undefined,
  });
  const drill = useQuery({
    queryKey: ['coldCalls', 'resultsRows', sheetId, kind, runId ?? 'all'],
    queryFn: () => api.coldCallOutcomeRows(sheetId, kind as ColdCallOutcomeKind, { runId }),
    enabled: kind !== null,
  });
  const outcomeName = (k: ColdCallOutcomeKind) => label(...OUTCOME_LABELS[k]);
  const r = results.data;

  return (
    <Sheet visible title={label('النتايج', 'Results')} onClose={onClose} testID="cc-results-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <Button size="sm" variant={runId === undefined ? 'primary' : 'secondary'} label={label('كل الحملات', 'All campaigns')} onPress={() => setRunId(undefined)} />
          {(runs.data?.runs ?? []).map((run) => (
            <Button key={run.id} size="sm" variant={runId === run.id ? 'primary' : 'secondary'} label={run.campaign_name} onPress={() => setRunId(run.id)} />
          ))}
        </View>
        {results.isError ? (
          <ErrorView message={errorText(results.error, lang)} retryLabel={label('حاول تاني', 'Try again')} onRetry={() => results.refetch()} />
        ) : !r ? <Loading /> : r.attempts === 0 && !(r.newLeads || r.existingLeads || r.ownersAdded || r.existingOwners || r.unitsCreated) ? (
          <Text>{label('لسه مفيش مكالمات.', 'No calls yet.')}</Text>
        ) : (
          <>
            <View style={{ gap: spacing.xs }}>
              <Text testID="cc-res-attempted">
                {`${label('اتصلنا بيهم', 'Attempted')}: ${r.attempted}${r.eligible != null ? ' / ' + r.eligible : ''}${r.coverage != null ? ' · ' + r.coverage + '%' : ''}`}
              </Text>
              <Text testID="cc-res-reached">
                {`${label('ردوا', 'Reached')}: ${r.reached}${r.reachRate != null ? ` (${r.reachRate}%)` : ''}`}
              </Text>
              <Text testID="cc-res-leads">
                {`${label('ليدات جداد', 'New leads')}: ${r.newLeads}${r.existingLeads > 0 ? ` (+${r.existingLeads} ${label('موجود', 'existing')})` : ''}`}
              </Text>
              <Text testID="cc-res-owners">
                {`${label('ملاك جداد', 'New owners')}: ${r.ownersAdded}${r.existingOwners > 0 ? ` (+${r.existingOwners} ${label('موجود', 'existing')})` : ''}`}
              </Text>
              <Text testID="cc-res-units">
                {`${label('وحدات اتعملت', 'Units created')}: ${r.unitsCreated}${r.pendingUnits > 0 ? ` (+${r.pendingUnits} ${label('مستنية', 'pending')})` : ''}`}
              </Text>
              <Text testID="cc-res-callbacks">
                {`${label('معاودة اتصال', 'Callbacks')}: ${r.activeCallbacks}${r.overdueCallbacks > 0 ? ` · ${r.overdueCallbacks} ${label('متأخرة', 'overdue')}` : ''}`}
              </Text>
              {r.overdueCallbacks > 0 ? <Pill label={label('فيه معاودات متأخرة', 'Overdue callbacks')} tone="accent" testID="cc-res-overdue" /> : null}
              <Text testID="cc-res-unassigned">{`${label('مش متوزعين', 'Unassigned')}: ${r.unassigned}`}</Text>
              {r.run?.closed_at && r.atClose ? (
                <Text variant="caption" testID="cc-res-at-close" style={{ color: colors.muted }}>
                  {`${label('وقت القفل', 'At close')}: ${r.atClose.attempted} ${label('اتصلنا بيهم', 'attempted')} · ${r.atClose.reached} ${label('ردوا', 'reached')}`}
                  {r.late?.attempts ? `\n${label('بعد القفل', 'Late')}: ${r.late.attempts} ${label('مكالمة', 'calls')}` : ''}
                </Text>
              ) : null}
            </View>

            <View style={{ gap: spacing.xs }}>
              <Text weight="bold">{label('النتيجة', 'Outcomes')}</Text>
              {(Object.keys(OUTCOME_LABELS) as ColdCallOutcomeKind[])
                .filter((k) => r.outcomes[k] > 0)
                .map((k) => (
                  <Button
                    key={k}
                    testID={`cc-res-outcome-${k}`}
                    size="sm"
                    variant="secondary"
                    label={`${outcomeName(k)} · ${r.outcomes[k]}`}
                    onPress={() => setKind(kind === k ? null : k)}
                  />
                ))}
              {kind !== null ? (
                <View testID="cc-res-drill" style={{ gap: spacing.xs }}>
                  {drill.isPending ? <Loading /> : drill.isError ? (
                    <ErrorView message={errorText(drill.error, lang)} retryLabel={label('حاول تاني', 'Try again')} onRetry={() => drill.refetch()} />
                  ) : (
                    <>
                      {drill.data.rows.length === 0 ? <Text>{label('مفيش.', 'None.')}</Text> : drill.data.rows.map((row) => (
                        <View key={row.id} style={{ gap: spacing.xs }}>
                          <Text weight="bold">{row.name ?? label('بدون اسم', 'No name')}</Text>
                          <Text variant="caption" style={{ color: colors.muted }}>
                            {`${row.logged_by ?? '—'} · ${new Date(row.occurred_at).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB')}`}
                          </Text>
                        </View>
                      ))}
                      {drill.data.more ? (
                        <Text variant="caption" style={{ color: colors.muted }}>
                          {label(`أول ${drill.data.rows.length} من ${drill.data.total}`, `First ${drill.data.rows.length} of ${drill.data.total}`)}
                        </Text>
                      ) : null}
                      {drill.data.callers.length > 0 ? (
                        <Text variant="caption" style={{ color: colors.muted }}>
                          {drill.data.callers.map((c) => `${c.name}: ${c.count}`).join(' · ')}
                        </Text>
                      ) : null}
                    </>
                  )}
                </View>
              ) : null}
            </View>

            {r.downstream?.leads ? (
              <View testID="cc-res-downstream" style={{ gap: spacing.xs }}>
                <Text weight="bold">{label('بعد المكالمة', 'After the call')}</Text>
                <Text>
                  {label(
                    `${r.downstream.leads} ليد · ${r.downstream.leadsWithViewing} عندهم معاينة (${r.downstream.viewings} معاينة) · ${r.downstream.deals} صفقة · عمولة الشركة ${r.downstream.commission.toLocaleString('en')} جنيه`,
                    `${r.downstream.leads} leads · ${r.downstream.leadsWithViewing} with a viewing (${r.downstream.viewings} viewings) · ${r.downstream.deals} deals signed · agency commission ${r.downstream.commission.toLocaleString('en')} EGP`,
                  )}
                </Text>
              </View>
            ) : null}

            <View style={{ gap: spacing.xs }}>
              <Text weight="bold">{label('مين اتصل', 'Who called')}</Text>
              {r.callers.map((c) => (
                <Text key={c.id ?? c.name ?? 'unknown'}>
                  {`${c.name ?? '—'}: ${c.attempts} ${label('مكالمة', 'calls')} · ${c.reached} ${label('ردوا', 'reached')} · ${c.leads} ${label('ليد', 'leads')} · ${c.owners} ${label('مالك', 'owners')} · ${c.units} ${label('وحدة', 'units')}`}
                </Text>
              ))}
            </View>
          </>
        )}
        {runId === undefined && (compare.data?.runs.length ?? 0) >= 2 ? (
          <View style={{ gap: spacing.xs }}>
            <Text weight="bold">{label(`مقارنة (أول ${compare.data?.days} يوم)`, `Compared (first ${compare.data?.days} day(s))`)}</Text>
            {compare.data?.runs.map((c) => (
              <Text key={c.id}>
                {`${c.campaign_name}: ${c.attempted}${c.eligible != null ? '/' + c.eligible : ''} · ${c.reached} ${label('ردوا', 'reached')}${c.reachRate != null ? ' (' + c.reachRate + '%)' : ''} · ${c.newLeads} ${label('ليد', 'leads')}`}
              </Text>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

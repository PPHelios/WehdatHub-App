import React, { useState } from 'react';
import { dayText } from '../dates';
import { ScrollView, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ColdCallOutcomeKind, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t, type StringKey } from '../i18n';
import { isSoloWorkspace, useRightsState } from '../rights';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Pill } from './Pill';
import { Sheet } from './Sheet';
import { ErrorView, Loading } from './StateViews';

const OUTCOME_LABELS: Record<ColdCallOutcomeKind, StringKey> = {
  no_answer: 'iA_ccOut_no_answer',
  call_back: 'iA_ccOut_call_back',
  not_interested: 'iA_ccOut_not_interested',
  wrong_number: 'iA_ccOut_wrong_number',
  do_not_contact: 'iA_ccOut_do_not_contact',
  lead_created: 'iA_ccOut_lead_created',
  lead_linked: 'iA_ccOut_lead_linked',
  owner_created: 'iA_ccOut_owner_created',
  owner_linked: 'iA_ccOut_owner_linked',
  unit_created: 'iA_ccOut_unit_created',
};

export function ColdCallResultsSheet({ sheetId, lang, onClose }: {
  sheetId: string;
  lang: Lang;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const solo = isSoloWorkspace(useRightsState().workspace);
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
  const outcomeName = (k: ColdCallOutcomeKind) => t(lang, OUTCOME_LABELS[k]);
  const r = results.data;

  return (
    <Sheet visible title={t(lang, 'iA_ccResults')} onClose={onClose} testID="cc-results-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
        {runs.isError ? <><Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(runs.error, lang)}</Text><Button size="sm" variant="secondary" label={t(lang, 'retry')} onPress={() => runs.refetch()} /></> : null}
        <View style={{ gap: spacing.xs }}>
          <Button size="sm" variant={runId === undefined ? 'primary' : 'secondary'} label={t(lang, 'iA_ccAllCampaigns')} onPress={() => setRunId(undefined)} />
          {(runs.data?.runs ?? []).map((run) => (
            <Button key={run.id} size="sm" variant={runId === run.id ? 'primary' : 'secondary'} label={run.campaign_name} onPress={() => setRunId(run.id)} />
          ))}
        </View>
        {results.isError ? (
          <ErrorView message={errorText(results.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => results.refetch()} />
        ) : !r ? <Loading kind="lines" /> : r.attempts === 0 && !(r.newLeads || r.existingLeads || r.ownersAdded || r.existingOwners || r.unitsCreated) ? (
          <Text>{t(lang, 'iA_ccNoCalls')}</Text>
        ) : (
          <>
            <View style={{ gap: spacing.xs }}>
              <Text testID="cc-res-attempted">
                {`${t(lang, 'iA_ccAttempted')}: ${r.attempted}${r.eligible != null ? ' / ' + r.eligible : ''}${r.coverage != null ? ' · ' + r.coverage + '%' : ''}`}
              </Text>
              <Text testID="cc-res-reached">
                {`${t(lang, 'iA_ccReached')}: ${r.reached}${r.reachRate != null ? ` (${r.reachRate}%)` : ''}`}
              </Text>
              <Text testID="cc-res-leads">
                {`${t(lang, 'iA_ccNewLeads')}: ${r.newLeads}${r.existingLeads > 0 ? ` (+${r.existingLeads} ${t(lang, 'iA_ccExisting')})` : ''}`}
              </Text>
              <Text testID="cc-res-owners">
                {`${t(lang, 'iA_ccNewOwners')}: ${r.ownersAdded}${r.existingOwners > 0 ? ` (+${r.existingOwners} ${t(lang, 'iA_ccExisting')})` : ''}`}
              </Text>
              <Text testID="cc-res-units">
                {`${t(lang, 'iA_ccUnitsCreated')}: ${r.unitsCreated}${r.pendingUnits > 0 ? ` (+${r.pendingUnits} ${t(lang, 'iA_ccPending')})` : ''}`}
              </Text>
              <Text testID="cc-res-callbacks">
                {`${t(lang, 'iA_ccCallbacks')}: ${r.activeCallbacks}${r.overdueCallbacks > 0 ? ` · ${r.overdueCallbacks} ${t(lang, 'iA_ccOverdue')}` : ''}`}
              </Text>
              {r.overdueCallbacks > 0 ? <Pill label={t(lang, 'iA_ccOverdueCallbacks')} tone="accent" testID="cc-res-overdue" /> : null}
              {!solo ? <Text testID="cc-res-unassigned">{`${t(lang, 'iA_ccUnassigned')}: ${r.unassigned}`}</Text> : null}
              {r.run?.closed_at && r.atClose ? (
                <Text variant="caption" testID="cc-res-at-close" style={{ color: colors.muted }}>
                  {`${t(lang, 'iA_ccAtClose')}: ${r.atClose.attempted} ${t(lang, 'iA_ccAttemptedLc')} · ${r.atClose.reached} ${t(lang, 'iA_ccReachedLc')}`}
                  {r.late?.attempts ? `\n${t(lang, 'iA_ccLate')}: ${r.late.attempts} ${t(lang, 'iA_ccCalls')}` : ''}
                </Text>
              ) : null}
            </View>

            <View style={{ gap: spacing.xs }}>
              <Text weight="bold">{t(lang, 'iA_ccOutcomes')}</Text>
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
                  {drill.isPending ? <Loading kind="lines" /> : drill.isError ? (
                    <ErrorView message={errorText(drill.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => drill.refetch()} />
                  ) : (
                    <>
                      {drill.data.rows.length === 0 ? <Text>{t(lang, 'iA_ccNone')}</Text> : drill.data.rows.map((row) => (
                        <View key={row.id} style={{ gap: spacing.xs }}>
                          <Text weight="bold">{row.name ?? t(lang, 'iA_ccNoName')}</Text>
                          <Text variant="caption" style={{ color: colors.muted }}>
                            {solo ? dayText(lang, row.occurred_at) : `${row.logged_by ?? '—'} · ${dayText(lang, row.occurred_at)}`}
                          </Text>
                        </View>
                      ))}
                      {drill.data.more ? (
                        <Text variant="caption" style={{ color: colors.muted }}>
                          {t(lang, 'iA_ccFirstN').replace('{n}', String(drill.data.rows.length)).replace('{total}', String(drill.data.total))}
                        </Text>
                      ) : null}
                      {!solo && drill.data.callers.length > 0 ? (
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
                <Text weight="bold">{t(lang, 'iA_ccAfterCall')}</Text>
                <Text>
                  {t(lang, 'iA_ccDownstream').replace('{leads}', String(r.downstream.leads)).replace('{withViewing}', String(r.downstream.leadsWithViewing)).replace('{viewings}', String(r.downstream.viewings)).replace('{deals}', String(r.downstream.deals)).replace('{commission}', r.downstream.commission.toLocaleString('en'))}
                </Text>
              </View>
            ) : null}

            {!solo ? (
              <View style={{ gap: spacing.xs }}>
                <Text weight="bold">{t(lang, 'iA_ccWhoCalled')}</Text>
                {r.callers.map((c) => (
                  <Text key={c.id ?? c.name ?? 'unknown'}>
                    {`${c.name ?? '—'}: ${c.attempts} ${t(lang, 'iA_ccCalls')} · ${c.reached} ${t(lang, 'iA_ccReachedLc')} · ${c.leads} ${t(lang, 'iA_ccLeadsW')} · ${c.owners} ${t(lang, 'iA_ccOwnersW')} · ${c.units} ${t(lang, 'iA_ccUnitsW')}`}
                  </Text>
                ))}
              </View>
            ) : null}
          </>
        )}
        {runId === undefined && (compare.data?.runs.length ?? 0) >= 2 ? (
          <View style={{ gap: spacing.xs }}>
            <Text weight="bold">{t(lang, 'iA_ccCompared').replace('{n}', String(compare.data?.days))}</Text>
            {compare.data?.runs.map((c) => (
              <Text key={c.id}>
                {`${c.campaign_name}: ${c.attempted}${c.eligible != null ? '/' + c.eligible : ''} · ${c.reached} ${t(lang, 'iA_ccReachedLc')}${c.reachRate != null ? ' (' + c.reachRate + '%)' : ''} · ${c.newLeads} ${t(lang, 'iA_ccLeadsW')}`}
              </Text>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

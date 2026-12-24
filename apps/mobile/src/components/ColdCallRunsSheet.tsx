import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColdCallRun, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { rowDate } from '../dates';
import { errorText } from '../errors';
import { t, type StringKey } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Field } from './Field';
import { Sheet } from './Sheet';
import { ErrorView, Loading } from './StateViews';

const outcomeLabels: Record<string, StringKey> = {
  no_answer: 'cc_no_answer', call_back: 'cc_call_back', not_interested: 'cc_not_interested',
  wrong_number: 'cc_wrong_number', lead_created: 'cc_leadCreated', lead_linked: 'cc_existing_lead',
  owner_created: 'cc_ownerCreated', owner_linked: 'cc_alreadyOwner', unit_created: 'cc_unit_collected', do_not_contact: 'cc_do_not_contact',
};

function RunOutcomes({ run, lang }: { run: ColdCallRun; lang: Lang }) {
  const [selected, setSelected] = useState<string | null>(null);
  const outcomes = run.outcomes ?? [];
  const kinds = [...new Set(outcomes.map(({ kind }) => kind))];
  return kinds.map((kind) => {
    const rows = outcomes.filter((row) => row.kind === kind);
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    return (
      <View key={kind} style={{ gap: spacing.xs }}>
        <Button variant="secondary" size="sm" label={`${t(lang, outcomeLabels[kind] ?? 'cc_unworked')} · ${total}`} onPress={() => setSelected(selected === kind ? null : kind)} />
        {selected === kind && rows.map((row) => (
          <Text key={row.caller_id ?? 'previous'}>{row.caller_name ?? '—'} · {row.count}</Text>
        ))}
      </View>
    );
  });
}

export function ColdCallRunsSheet({ sheetId, archived, lang, onClose }: {
  sheetId: string;
  archived: boolean;
  lang: Lang;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const queryKey = ['coldCalls', 'runs', sheetId];
  const [name, setName] = useState('');
  const runs = useQuery({ queryKey, queryFn: () => api.coldCallRuns(sheetId) });
  const change = useMutation({
    mutationFn: async (runId: string | null) => {
      if (runId) await api.closeColdCallRun(sheetId, runId);
      else await api.startColdCallRun(sheetId, name.trim());
    },
    onSuccess: async () => {
      setName('');
      await queryClient.invalidateQueries({ queryKey });
    },
  });
  const open = runs.data?.runs.find((run) => !run.closed_at);
  const past = runs.data?.runs.filter((run) => run.closed_at) ?? [];
  const suggestions = [...new Set(past.map((run) => run.campaign_name))]
    .filter((value) => name.trim() && value.toLowerCase().includes(name.trim().toLowerCase()))
    .slice(0, 4);
  return (
    <Sheet visible title={t(lang, 'cc_campaigns')} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
        {runs.isPending ? <Loading kind="lines" /> : runs.isError ? (
          <ErrorView message={errorText(runs.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => runs.refetch()} />
        ) : (
          <>
            {open ? (
              <View style={{ gap: spacing.sm }}>
                <Text variant="heading">{open.campaign_name}</Text>
                <RunOutcomes run={open} lang={lang} />
                <Button label={t(lang, 'cc_closeRun')} variant="secondary" loading={change.isPending} onPress={() => change.mutate(open.id)} />
              </View>
            ) : archived ? null : (
              <View style={{ gap: spacing.sm }}>
                <Field label={t(lang, 'cc_campaignName')} value={name} onChangeText={setName} maxLength={120} editable={!change.isPending} required />
                {suggestions.map((value) => <Button key={value} label={value} variant="secondary" size="sm" onPress={() => setName(value)} />)}
                <Button label={t(lang, 'cc_startCampaign')} disabled={!name.trim()} loading={change.isPending} onPress={() => change.mutate(null)} />
              </View>
            )}
            {change.error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(change.error, lang)}</Text> : null}
            {past.length ? <Text variant="heading">{t(lang, 'cc_pastRuns')}</Text> : null}
            {past.map((run) => <View key={run.id} style={{ gap: spacing.xs }}><Text>{run.campaign_name} · {rowDate(lang, run.started_at)}</Text><RunOutcomes run={run} lang={lang} /></View>)}
          </>
        )}
      </ScrollView>
    </Sheet>
  );
}

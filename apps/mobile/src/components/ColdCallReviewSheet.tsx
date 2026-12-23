import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColdCallRemovalRequest, Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { ChoiceSheet, Sheet, type ChoiceAsk } from './Sheet';
import { ErrorView, Loading } from './StateViews';

export function ColdCallReviewSheet({ sheetId, lang, onClose }: {
  sheetId: string;
  lang: Lang;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [runId, setRunId] = useState<string | undefined>(undefined);
  const [approving, setApproving] = useState<ColdCallRemovalRequest | null>(null);
  const runs = useQuery({ queryKey: ['coldCalls', 'runs', sheetId], queryFn: () => api.coldCallRuns(sheetId) });
  const removals = useQuery({
    queryKey: ['coldCalls', 'removals', sheetId, runId ?? 'all'],
    queryFn: () => api.coldCallRemovals(sheetId, runId),
  });
  const decide = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) => api.decideColdCallRemoval(id, decision),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['coldCalls'] }),
  });
  const statusText: Record<ColdCallRemovalRequest['status'], string> = {
    pending: label('مستني', 'Pending'),
    approved: label('اتشال', 'Removed'),
    rejected: label('اترفض', 'Rejected'),
  };
  const effectOf = (r: ColdCallRemovalRequest) => [
    r.has_alternate ? label('الرقم التاني هيفضل على الصف.', 'The other number stays on the row.') : label('مفيش رقم تاني: الصف هيخرج من الاتصال.', 'No other number: the row leaves calling.'),
    r.cancelsCallback ? label(' ميعاد معاودة الاتصال هيتلغي.', ' Its callback will be cancelled.') : '',
    r.pendingUnit ? label(' الوحدة المستنية هتفضل في المُلّاك.', ' The pending unit stays in Owners.') : '',
  ].join('');
  const ask: ChoiceAsk | null = approving ? {
    title: label('شيل الرقم؟', 'Remove this number?'),
    body: label(`هتشيل ${approving.phone ?? 'الرقم'} من الشيت ده بس. الشيتات التانية مش هتتغير.`, `Remove ${approving.phone ?? 'this number'} from this sheet only? Other sheets are not changed.`),
    actions: [{
      label: label('شيل الرقم', 'Remove number'),
      variant: 'danger',
      testID: 'cc-review-approve-confirm',
      onPress: () => decide.mutate({ id: approving.id, decision: 'approve' }),
    }],
  } : null;

  return (
    <>
    <Sheet visible title={label('مراجعة الأرقام', 'Review numbers')} onClose={onClose} testID="cc-review-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <Button size="sm" variant={runId === undefined ? 'primary' : 'secondary'} label={label('كل الحملات', 'All campaigns')} onPress={() => setRunId(undefined)} />
          {(runs.data?.runs ?? []).map((run) => (
            <Button key={run.id} size="sm" variant={runId === run.id ? 'primary' : 'secondary'} label={run.campaign_name} onPress={() => setRunId(run.id)} />
          ))}
        </View>
        {runs.isError ? <ErrorView message={errorText(runs.error, lang)} retryLabel={label('حاول تاني', 'Try again')} onRetry={() => runs.refetch()} /> : null}
        {removals.isPending ? <Loading kind="lines" /> : removals.isError ? (
          <ErrorView message={errorText(removals.error, lang)} retryLabel={label('حاول تاني', 'Try again')} onRetry={() => removals.refetch()} />
        ) : removals.data.requests.length === 0 ? (
          <Text>{label('مفيش طلبات.', 'No requests.')}</Text>
        ) : removals.data.requests.map((r) => {
          const pressedId = decide.variables?.id === r.id ? decide.variables.decision : null;
          return (
            <View key={r.id} style={{ gap: spacing.xs }}>
              <Text weight="bold">{`${r.name || label('بدون اسم', 'No name')}${r.phone ? ' · ' + r.phone : ''}`}</Text>
              <Text variant="caption" style={{ color: colors.muted }}>
                {`${label('صف', 'Row')} ${r.row_num} · ${r.requested_by_name ?? '—'} · ${statusText[r.status]}${r.reason ? ' · ' + r.reason : ''}`}
              </Text>
              {r.status === 'pending' ? (
                <View style={{ gap: spacing.sm }}>
                  <Text variant="caption" style={{ color: colors.muted }}>{effectOf(r)}</Text>
                  <Button testID={`cc-review-approve-${r.id}`} variant="danger" label={label('شيل الرقم', 'Remove number')} disabled={decide.isPending} loading={pressedId === 'approve'} onPress={() => setApproving(r)} />
                  <Button testID={`cc-review-reject-${r.id}`} variant="secondary" label={label('ارفض', 'Reject')} disabled={decide.isPending} loading={pressedId === 'reject'} onPress={() => decide.mutate({ id: r.id, decision: 'reject' })} />
                </View>
              ) : null}
            </View>
          );
        })}
        {decide.error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(decide.error, lang)}</Text> : null}
      </ScrollView>
    </Sheet>
    <ChoiceSheet ask={ask} onClose={() => setApproving(null)} cancelLabel={label('إلغاء', 'Cancel')} testID="cc-review-choice" />
    </>
  );
}

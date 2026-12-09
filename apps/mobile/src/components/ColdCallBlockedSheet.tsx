import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Field } from './Field';
import { ChoiceSheet, Sheet, type ChoiceAsk } from './Sheet';
import { ErrorView, Loading } from './StateViews';

export function ColdCallBlockedSheet({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const label = (ar: string, en: string) => lang === 'ar' ? ar : en;
  const [search, setSearch] = useState('');
  const [lifting, setLifting] = useState<string | null>(null);
  const term = search.trim();
  const blocked = useQuery({
    queryKey: ['coldCalls', 'blocked', term],
    queryFn: () => api.coldCallDoNotContact({ q: term }),
  });
  const lift = useMutation({
    mutationFn: (phone: string) => api.liftColdCallBlock(phone),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['coldCalls'] }),
  });
  const ask: ChoiceAsk | null = lifting ? {
    title: label('شيل المنع؟', 'Lift the block?'),
    body: label('الرقم ده هيرجع للاتصال في كل الشيتات.', 'This number goes back to calling on every sheet.'),
    actions: [{
      label: label('شيل المنع', 'Lift block'),
      variant: 'primary',
      testID: 'cc-lift-confirm',
      onPress: () => lift.mutate(lifting),
    }],
  } : null;

  return (
    <>
    <Sheet visible title={label('ممنوع الاتصال', 'Do not contact')} onClose={onClose} testID="cc-blocked-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
        <Field label={label('دور برقم', 'Search a number')} value={search} onChangeText={setSearch} keyboardType="phone-pad" />
        {blocked.isPending ? <Loading /> : blocked.isError ? (
          <ErrorView message={errorText(blocked.error, lang)} retryLabel={label('حاول تاني', 'Try again')} onRetry={() => blocked.refetch()} />
        ) : blocked.data.numbers.length === 0 ? (
          <Text>{label('مفيش أرقام ممنوعة.', 'No blocked numbers.')}</Text>
        ) : blocked.data.numbers.map((n) => (
          <View key={n.phone_e164} style={{ gap: spacing.xs }}>
            <Text>{`⁦${n.phone_e164}⁩`}</Text>
            <Text variant="caption" style={{ color: colors.muted }}>{n.created_by_name ?? '—'}</Text>
            <Button testID={`cc-lift-${n.phone_e164}`} variant="secondary" size="sm" label={label('شيل المنع', 'Lift block')} disabled={lift.isPending} loading={lift.isPending && lift.variables === n.phone_e164} onPress={() => setLifting(n.phone_e164)} />
          </View>
        ))}
        {blocked.data?.more ? <Text variant="caption" style={{ color: colors.muted }}>{label('فيه أرقام أكتر، دور برقم عشان تضيّق.', 'There are more numbers. Search to narrow down.')}</Text> : null}
        {lift.error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(lift.error, lang)}</Text> : null}
      </ScrollView>
    </Sheet>
    <ChoiceSheet ask={ask} onClose={() => setLifting(null)} cancelLabel={label('إلغاء', 'Cancel')} testID="cc-lift-choice" />
    </>
  );
}

import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Field } from './Field';
import { ChoiceSheet, Sheet, type ChoiceAsk } from './Sheet';
import { ErrorView, Loading } from './StateViews';

export function ColdCallBlockedSheet({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { colors } = useTheme();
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
    title: t(lang, 'iA_ccbLiftQ'),
    body: t(lang, 'iA_ccbLiftBody'),
    actions: [{
      label: t(lang, 'iA_ccbLift'),
      variant: 'primary',
      testID: 'cc-lift-confirm',
      onPress: () => lift.mutate(lifting),
    }],
  } : null;

  return (
    <>
    <Sheet visible title={t(lang, 'iA_ccbTitle')} onClose={onClose} testID="cc-blocked-sheet">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
        <Field label={t(lang, 'iA_ccbSearch')} value={search} onChangeText={setSearch} keyboardType="phone-pad" />
        {blocked.isPending ? <Loading kind="lines" /> : blocked.isError ? (
          <ErrorView message={errorText(blocked.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => blocked.refetch()} />
        ) : blocked.data.numbers.length === 0 ? (
          <Text>{t(lang, 'iA_ccbNone')}</Text>
        ) : blocked.data.numbers.map((n) => (
          <View key={n.phone_e164} style={{ gap: spacing.xs }}>
            <Text>{`⁦${n.phone_e164}⁩`}</Text>
            <Text variant="caption" style={{ color: colors.muted }}>{n.created_by_name ?? '—'}</Text>
            <Button testID={`cc-lift-${n.phone_e164}`} variant="secondary" size="sm" label={t(lang, 'iA_ccbLift')} disabled={lift.isPending} loading={lift.isPending && lift.variables === n.phone_e164} onPress={() => setLifting(n.phone_e164)} />
          </View>
        ))}
        {blocked.data?.more ? <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'iA_ccbMore')}</Text> : null}
        {lift.error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{errorText(lift.error, lang)}</Text> : null}
      </ScrollView>
    </Sheet>
    <ChoiceSheet ask={ask} onClose={() => setLifting(null)} cancelLabel={t(lang, 'iA_ccbCancel')} testID="cc-lift-choice" />
    </>
  );
}

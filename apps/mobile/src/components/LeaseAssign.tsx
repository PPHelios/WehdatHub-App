import React, { useState } from 'react';
import { PressableScale } from './PressableScale';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { toast } from './Toast';

/** Managers hand leases to one person, or share them equally. Each name shows how many leases they already follow. */
export function LeaseAssign({ codes, onClose, onDone }: { codes: string[]; onClose: () => void; onDone: () => void }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const queries = useQueryClient();
  const people = useQuery({ queryKey: ['leases', 'assignees'], queryFn: () => api.leaseAssignees(), staleTime: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (to: { brokerId: string } | { distribute: true }) => {
    setError('');
    setBusy(true);
    try {
      const { assigned, kept } = await api.assignLeases({ codes, ...to });
      await Promise.all([['leases'], ['today'], ['dashboard']].map((queryKey) => queries.invalidateQueries({ queryKey })));
      const stayed = kept ? ` · ${kept} ${lang === 'ar' ? 'عقود خاصين فضلوا مكانهم' : 'private leases stayed where they were'}` : '';
      toast(`${t(lang, 'leaseAssigned')} (${assigned})${stayed}`);
      onDone();
    } catch (e) {
      setError(errorText(e, lang));
      setBusy(false);
    }
  };
  return (
    <Sheet visible title={`${t(lang, 'leaseAssign')} (${codes.length})`} onClose={onClose}>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: spacing.sm }}>
        {people.isPending ? <Text>{t(lang, 'loading')}</Text> : null}
        {people.isError ? <><Text style={{ color: colors.danger }}>{errorText(people.error, lang)}</Text><Button home label={t(lang, 'retry')} onPress={() => people.refetch()} /></> : null}
        {people.data ? <Button home testID="lease-share" label={t(lang, 'leaseShare')} disabled={busy} onPress={() => run({ distribute: true })} /> : null}
        {people.data?.items.map((p) => (
          <PressableScale soft key={p.id} testID={`lease-assign-to-${p.id}`} accessibilityRole="button" disabled={busy || p.away} onPress={() => run({ brokerId: p.id })}
            style={[styles.row, { borderColor: colors.border, opacity: p.away ? 0.5 : 1 }]}>
            <View style={styles.name}>
              <Text weight="bold" numberOfLines={1} style={{ color: colors.text }}>{p.name}</Text>
              {p.role === 'data_entry' || p.away ? <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, p.away ? 'awayShort' : 'leaseDataEntry')}</Text> : null}
            </View>
            <Text style={{ color: colors.muted }}>{`${p.open_leads} ${t(lang, 'leaseLeadCount')} · ${p.leases} ${t(lang, 'leaseCount')}`}</Text>
          </PressableScale>
        ))}
        {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
      </ScrollView>
      <Button home variant="quiet" label={t(lang, 'cancel')} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md, minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: spacing.sm },
  name: { flex: 1, alignItems: 'flex-start' },
});

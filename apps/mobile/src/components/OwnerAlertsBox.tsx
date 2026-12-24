import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { BusySwitch } from './BusySwitch';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { OwnerAlertSeverity } from '@wehdathub/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { Chips } from './Chips';
import { toast } from './Toast';

/** The platform owner only: which of the app's own alerts reach them, and the lowest severity they want. Each change saves as it happens. */
export function OwnerAlertsBox() {
  const { colors } = useTheme();
  const lang = useAuth((s) => s.broker?.lang) ?? 'ar';
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['owner-alerts'], queryFn: () => api.ownerAlerts() });
  if (!q.data) return null;
  const save = async (body: Parameters<typeof api.saveOwnerAlerts>[0]) => {
    try {
      qc.setQueryData(['owner-alerts'], await api.saveOwnerAlerts(body));
    } catch (e) {
      toast(errorText(e, lang), true);
      qc.invalidateQueries({ queryKey: ['owner-alerts'] });
    }
  };
  const { categories, minSeverity } = q.data;
  const allOff = categories.every((c) => !c.on);
  return (
    <View testID="owner-alerts" style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Text style={[styles.h, { color: colors.text }]}>📣 {t(lang, 'ownerAlertsTitle')}</Text>
      <Text style={{ color: colors.muted }}>{t(lang, 'ownerAlertsHint')}</Text>
      {allOff ? <Text testID="owner-alerts-warning" style={{ color: colors.danger }}>{t(lang, 'ownerAlertsAllOff')}</Text> : null}
      <Chips<OwnerAlertSeverity> testID="owner-alerts-min" soft value={minSeverity} onChange={(v) => save({ minSeverity: v })}
        options={[{ value: 'low', label: t(lang, 'ownerAlertsAll') }, { value: 'medium', label: t(lang, 'ownerAlertsMedium') }, { value: 'high', label: t(lang, 'ownerAlertsHigh') }]} />
      {categories.map((c) => (
        <View key={c.id} style={styles.row}>
          <Text style={[styles.flex, { color: colors.text }]}>{c.label[lang]}</Text>
          <BusySwitch testID={`owner-alert-${c.id}`} accessibilityLabel={c.label[lang]} value={c.on} onValueChange={(v) => save({ categories: { [c.id]: v } })} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  h: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});

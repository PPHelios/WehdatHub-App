import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppText as Text } from './AppText';
import { BusySwitch } from './BusySwitch';
import { api } from '../api';
import { useAuth } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { isSoloWorkspace, useRightsState } from '../rights';
import { radius, spacing, useTheme } from '../theme';
import { toast } from './Toast';

/** The agency owner's own switch for portal enquiry alerts (Bayut, Dubizzle, Nawy), as on the website's Settings. Managers always get them. Saves as it changes. */
export function PortalAlertsBox() {
  const { colors } = useTheme();
  const lang = useAuth((s) => s.broker?.lang) ?? 'ar';
  const { workspace } = useRightsState();
  const isSolo = isSoloWorkspace(workspace);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['portal-alerts'], queryFn: () => api.portalAlerts() });
  if (!q.data) return null;
  const save = async (on: boolean) => {
    qc.setQueryData(['portal-alerts'], { on });
    try {
      qc.setQueryData(['portal-alerts'], await api.savePortalAlerts(on));
    } catch (e) {
      toast(errorText(e, lang), true);
      qc.invalidateQueries({ queryKey: ['portal-alerts'] });
    }
  };
  return (
    <View testID="portal-alerts" style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <View style={styles.row}>
        <Text variant="body" weight="bold" style={[styles.flex, { color: colors.text }]}>{t(lang, 'portalAlertsTitle')}</Text>
        <BusySwitch testID="portal-alerts-switch" accessibilityLabel={t(lang, 'portalAlertsTitle')} value={q.data.on} onValueChange={save} />
      </View>
      <Text style={{ color: colors.muted }}>{t(lang, isSolo ? 'portalAlertsHintSolo' : 'portalAlertsHint')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});

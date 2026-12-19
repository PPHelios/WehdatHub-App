import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AR_LOCALE, type ColdCallCampaignCard, type ColdCallDue, type HomeColdOutputs, type Lang } from '@wehdathub/shared';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Card } from './Card';
import { HomeRow } from './HomeRow';
import { StatRow } from './StatRow';

/** Home's one cold-call card: progress, what is left, results, and the way back to calling. */
export function ColdCallCard({ lang, due, campaigns, outputs }: {
  lang: Lang; due?: ColdCallDue | null; campaigns?: ColdCallCampaignCard[] | null; outputs?: HomeColdOutputs | null;
}) {
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const n = (value: number) => value.toLocaleString(lang === 'ar' ? AR_LOCALE : 'en-GB');
  const open = campaigns ?? [];
  const found = outputs && (outputs.leads || outputs.units) ? outputs : null;
  if (!due?.due && !due?.remaining && !open.length && !found) return null;

  const sum = (pick: (c: ColdCallCampaignCard) => number) => open.reduce((total, c) => total + pick(c), 0);
  // A campaign with no known size has no progress to add.
  const sized = open.filter((c) => c.eligible != null);
  const total = open.length ? sized.reduce((s, c) => s + (c.eligible ?? 0), 0) : (due?.done ?? 0) + (due?.remaining ?? 0);
  const done = open.length ? sized.reduce((s, c) => s + c.attempted, 0) : due?.done ?? 0;
  const overdue = sum((c) => c.overdue);
  const stalled = open.filter((c) => c.stalled).length;
  const go = () => {
    if (due?.due) nav.navigate('ColdCallSheet', { id: 'all-due', title: t(lang, 'iC_myDueCold') });
    else if (open.length === 1) nav.navigate('ColdCallSheet', { id: open[0].sheetId, title: open[0].sheet });
    else nav.navigate('ColdCalls');
  };
  const output = (kind: 'lead_created' | 'unit_created', label: string, value: number) => found && value ? (
    <HomeRow testID={`home-cold-${kind}`} icon="phone" title={label} value={n(value)}
      onPress={() => nav.navigate('ColdCallOutputs', { kind, scope: found.scope, from: found.from, to: found.to })} />
  ) : null;

  return (
    <Card testID="home-cold-card" style={styles.card}>
      <Text accessibilityRole="header" variant="body" weight="bold" style={{ color: colors.text }}>{t(lang, 'coldCalls')}</Text>
      {total ? <StatRow testID="home-cold-progress" label={t(lang, 'ccd_progress').replace('{d}', n(done)).replace('{t}', n(total))}
        value={t(lang, 'ccd_left').replace('{n}', n(Math.max(0, total - done)))} pct={(done / total) * 100} color={colors.primary} /> : null}
      {due?.due ? <Text testID="home-cold-due" style={{ color: colors.warnInk }}>{t(lang, 'ccd_due').replace('{n}', n(due.due))}</Text> : null}
      {open.length ? <Text testID="home-cold-results" style={{ color: colors.muted }}>
        {t(lang, 'ccd_results').replace('{l}', n(sum((c) => c.newLeads))).replace('{o}', n(sum((c) => c.ownersAdded))).replace('{u}', n(sum((c) => c.unitsCreated)))}
      </Text> : null}
      {overdue || stalled ? <Text style={{ color: colors.badInk }}>
        {[overdue ? t(lang, 'ccd_overdue').replace('{n}', n(overdue)) : null,
          stalled ? t(lang, 'ccd_stalled').replace('{n}', n(stalled)) : null].filter(Boolean).join(' · ')}
      </Text> : null}
      {found && !open.length ? <View style={styles.rows}>
        {output('lead_created', t(lang, 'iA_ccoLeads'), found.leads)}
        {output('unit_created', t(lang, 'iA_ccoUnits'), found.units)}
      </View> : null}
      <Button testID="home-cold-continue" size="sm" variant={overdue ? 'critical' : 'primary'} label={t(lang, due?.due ? 'ccd_continue' : 'ccd_open')} onPress={go} />
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.sm }, rows: { gap: spacing.sm } });

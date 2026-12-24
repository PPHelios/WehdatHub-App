import React, { useState } from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { Lang, SmartAttentionData, SmartAttentionItem } from '@wehdathub/shared';
import type { RootStackParams } from '../navigation';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { SectionCard, StatusLine } from './SectionCard';

const TONE = {
  critical: 'critical' as const,
  warning: 'warn' as const,
  opportunity: 'neutral' as const,
  positive: 'ok' as const,
};

export function SmartAttentionCard({ data, lang, onDashboardTab }: {
  data?: SmartAttentionData | null;
  lang: Lang;
  onDashboardTab?: (tab: 'overview' | 'pipeline' | 'team' | 'money') => void;
}) {
  const { colors } = useTheme();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [expanded, setExpanded] = useState(false);

  if (!data) return null;
  const items = data.items ?? [];
  const visible = expanded ? items : (data.top ?? items.slice(0, 3));

  const openItem = (item: SmartAttentionItem) => {
    const { screen, params } = item.action;
    if (screen === 'Dashboard' && onDashboardTab && (params.tab === 'overview' || params.tab === 'pipeline' || params.tab === 'team' || params.tab === 'money')) {
      onDashboardTab(params.tab);
      return;
    }
    if (screen === 'LeadsList') nav.navigate('LeadsList', params as RootStackParams['LeadsList']);
    else if (screen === 'Deals') nav.navigate('Deals', params as RootStackParams['Deals']);
    else if (screen === 'Commissions') nav.navigate('Commissions', params as RootStackParams['Commissions']);
    else if (screen === 'UnitsList') nav.navigate('UnitsList', (params ?? {}) as RootStackParams['UnitsList']);
    else if (screen === 'Leases') nav.navigate('Leases', params as RootStackParams['Leases']);
    else if (screen === 'Dashboard') nav.navigate('Dashboard', params as RootStackParams['Dashboard']);
  };

  return (
    <SectionCard
      testID="smart-attention"
      title={t(lang, 'saTitle')}
      action={items.length > 0 ? (
        <StatusLine
          tone={items.some((x) => x.severity === 'critical') ? 'critical' : items.some((x) => x.severity === 'warning') ? 'warn' : 'ok'}
          label={String(items.length)}
        />
      ) : undefined}
    >
      <Text variant="caption" style={{ color: colors.muted }}>
        {t(lang, 'saLiveHint')}
      </Text>
      {!items.length ? (
        <Text variant="bodySm" style={{ color: colors.muted }}>
          {t(lang, 'saEmpty')}
        </Text>
      ) : (
        <View style={styles.list}>
          {visible.map((item, idx) => (
            <PressableScale soft
              key={item.id}
              testID={`smart-insight-${item.id}`}
              accessibilityRole={item.action.screen ? 'button' : undefined}
              disabled={!item.action.screen}
              onPress={() => openItem(item)}
              style={[styles.item, idx < visible.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }]}
            >
              <View style={styles.head}>
                <StatusLine tone={TONE[item.severity]} label={item.title} />
              </View>
              <Text variant="caption" style={{ color: colors.muted }}>{item.detail}</Text>
              {item.action.screen ? (
                <View style={styles.actionRow}>
                  <Text variant="bodySm" weight="bold" style={{ color: colors.primaryInk }}>
                    {item.actionLabel} {t(lang, 'saArrow')}
                  </Text>
                </View>
              ) : null}
            </PressableScale>
          ))}
          {items.length > (data.top?.length ?? 3) ? (
            <PressableScale soft
              testID="smart-attention-toggle"
              accessibilityRole="button"
              onPress={() => setExpanded((v) => !v)}
              style={styles.toggle}
            >
              <Text variant="bodySm" weight="bold" style={{ color: colors.primaryInk }}>
                {expanded
                  ? t(lang, 'saShowLess')
                  : t(lang, 'saViewAllN').replace('{n}', String(items.length))}
              </Text>
            </PressableScale>
          ) : null}
        </View>
      )}
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  item: { paddingVertical: spacing.sm, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  toggle: { paddingVertical: spacing.xs, alignItems: 'center' },
});

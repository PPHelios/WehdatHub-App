import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { AssistantCard } from '@wehdathub/shared';
import { spacing, typeScale, useTheme } from '../../theme';
import { AppText as Text } from '../AppText';
import { UrgencyBadge } from '../SectionCard';
import { ChartFrame } from './ChartFrame';
import { Sparkline } from '../Charts';
import { t } from '../../i18n';
import { currentLang } from '../../auth';

type Card = Extract<AssistantCard, { kind: 'trend' }>;

/** Sparkline with an area: the line draws in, the area fades in, the last point gets a dot. */
export function Trend({ card, onNavigate }: { card: Card; onNavigate?: (s: string, p?: Record<string, unknown>) => void }) {
  const { colors, chart } = useTheme();
  const last = card.points.length - 1;
  const tone = card.direction === 'rising' ? 'ok' : card.direction === 'falling' ? 'warn' : 'neutral';
  const arrow = card.direction === 'rising' ? '▲ ' : card.direction === 'falling' ? '▼ ' : '';
  return (
    <ChartFrame testID="card-trend" title={card.title} subtitle={card.changePct == null ? undefined : t(currentLang(), 'iB_trendCompare')} summary={card.summary} link={card.link} onNavigate={onNavigate}>
      {card.directionLabel ? <View style={styles.pillRow}>
        <UrgencyBadge tone={tone} label={`${arrow}${card.directionLabel}${card.changePct == null ? '' : ` ${card.changePct > 0 ? '+' : ''}${card.changePct}%`}`} />
      </View> : null}
      <Sparkline values={card.points.map((p) => p.value)} height={80} stroke={chart.svgTop} fillId="trendGrad" dot />
      <View style={styles.axis}>
        <Text style={{ color: colors.muted, fontSize: typeScale.micro.fontSize }}>{card.points[0]?.label}</Text>
        <Text style={{ color: colors.muted, fontSize: typeScale.micro.fontSize }}>{card.points[last]?.label}</Text>
      </View>
    </ChartFrame>
  );
}

const styles = StyleSheet.create({
  pillRow: { flexDirection: 'row', paddingBottom: spacing.xs },
  axis: { flexDirection: 'row', justifyContent: 'space-between', direction: 'ltr' },
});

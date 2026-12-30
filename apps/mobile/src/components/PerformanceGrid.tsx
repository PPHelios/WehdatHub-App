import React from 'react';
import { PressableScale } from './PressableScale';
import { StyleSheet, View } from 'react-native';
import type { Lang } from '@wehdathub/shared';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { Sparkline } from './Charts';
import { toast } from './Toast';
import { spacing, useTheme } from '../theme';

export function PerformanceGrid({ lang, cards }: {
  lang: Lang;
  cards: { key: string; title: string; total: number; values?: number[]; previous?: number; explanation: string; open: () => void }[];
}) {
  const { colors } = useTheme();
  // A tile with nothing in it is not shown.
  const used = cards.filter((card) => card.total !== 0);
  if (!used.length) return null;
  return (
    <View style={styles.grid}>
      {used.map((card, i) => (
        <View key={card.key} style={[styles.cell, used.length % 2 === 1 && i === used.length - 1 ? styles.fullCell : null]}>
          <Card style={styles.card}>
            <View style={styles.heading}>
              <Text weight="bold" style={styles.title}>{card.title}</Text>
              <PressableScale soft accessibilityRole="button" hitSlop={8} accessibilityLabel={(lang === 'ar' ? 'شرح ' : 'About ') + card.title}
                onPress={() => toast(card.title + '\n' + card.explanation)}>
                <Text style={{ color: colors.primaryText }}>ⓘ</Text>
              </PressableScale>
            </View>
            <PressableScale soft accessibilityRole="button" accessibilityLabel={card.title + ' ' + card.total} onPress={card.open} style={styles.metric}>
              <Text variant="title" weight="bold">{card.total.toLocaleString('en-US')}</Text>
              {card.previous !== undefined && (card.previous !== 0 || card.total !== 0) ? (
                <Text variant="caption" style={{ color: colors.muted }}>
                  {card.previous === 0 ? (lang === 'ar' ? 'جديد' : 'New') :
                    (card.total === card.previous ? '= ' : card.total > card.previous ? '▲ ' : '▼ ') +
                    (lang === 'ar' ? 'السابق ' : 'Previous ') + card.previous.toLocaleString('en-US')}
                </Text>
              ) : null}
              {card.values?.length ? <Sparkline values={card.values.length > 1 ? card.values : [...card.values, ...card.values]} height={28} stroke={colors.primaryText} /> : null}
            </PressableScale>
          </Card>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm, marginHorizontal: -spacing.xs },
  cell: { width: '50%', paddingHorizontal: spacing.xs },
  fullCell: { width: '100%' },
  card: { flex: 1, padding: spacing.sm, gap: spacing.xs },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  title: { flex: 1 },
  metric: { gap: spacing.xs },
});

import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Lang, MatchReason } from '@wehdathub/shared';
import { spacing } from '../theme';
import { Pill } from './Pill';

const TONE = { yes: 'ok', unknown: 'neutral', no: 'warn' } as const;
const MARK = { yes: '✓', unknown: '؟', no: '×' } as const;

/** Why a unit fits a client: what they asked for and it has, what it does not say, and what differs. The website shows the same. */
export function MatchReasons({ reasons, lang }: { reasons?: MatchReason[]; lang: Lang }) {
  if (!reasons?.length) return null;
  return (
    <View testID="match-reasons" accessibilityLabel={lang === 'ar' ? 'مناسبة ليه' : 'Why it fits'} style={styles.row}>
      {reasons.map((r) => <Pill key={r.key} testID={`reason-${r.key}`} tone={TONE[r.state]} label={`${r.state === 'unknown' && lang === 'en' ? '?' : MARK[r.state]} ${r.text}`} />)}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs } });

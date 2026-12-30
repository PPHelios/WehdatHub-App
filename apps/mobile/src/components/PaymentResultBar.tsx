import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Lang, PaymentResult } from '@wehdathub/shared';
import { pf, py } from '../paymentText';
import { elevation, spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { useKeyboardVisible } from './KeyboardLift';
import { first12Line, installmentsLine, money } from './PaymentResultView';

/** The result, always on screen under the calculator's fields. While the person types only the figures stay; the actions step aside. */
export function PaymentResultBar({ result: r, message, lang, option, children }: {
  result: PaymentResult | null; message?: string; lang: Lang; /** Which option the figures are for, when there are several. */ option?: number; children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const typing = useKeyboardVisible();
  const s = py(lang);
  const figure = (label: string, value: string, testID: string) => (
    <View style={styles.figure}>
      <Text variant="caption" style={{ color: colors.muted }}>{label}</Text>
      <Text testID={testID} variant="bodySm" weight="bold" style={{ color: colors.text }}>{value}</Text>
    </View>
  );
  return (
    <View testID="payment-bar" accessibilityLiveRegion="polite" style={[styles.bar, { backgroundColor: colors.card, borderTopColor: colors.border }]}>
      {option ? <Text variant="caption" weight="bold" style={{ color: colors.primaryInk }}>{pf(lang, 'option', { n: option })}</Text> : null}
      {r ? (
        <>
          {r.discount ? <Text testID="bar-discount-note" variant="caption" style={{ color: colors.muted }}>{`${s.netPrice}: ${money(lang, r.net, r.currency)}`}</Text> : null}
          <View style={styles.figures}>
            {figure(r.rows.some((row) => row.kind === 'cash') ? s.cash : s.down, money(lang, r.down, r.currency), 'bar-down')}
            {r.installments ? figure(s.installment, installmentsLine(lang, r, r.currency), 'bar-installment') : null}
            {figure(s.first12, first12Line(lang, r), 'bar-first12')}
            {figure(s.total, money(lang, r.grand_total, r.currency), 'bar-total')}
          </View>
        </>
      ) : <Text testID="bar-message" variant="bodySm" style={{ color: colors.badInk }}>{message}</Text>}
      {typing ? null : children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { ...elevation.md, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
  figures: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md, rowGap: spacing.xs },
  // Two to a row on a phone; with large text a long figure takes a row of its own.
  figure: { flexGrow: 1, flexBasis: '45%' },
});

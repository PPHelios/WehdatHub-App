import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Lang, PaymentOffer } from '@wehdathub/shared';
import { dayText } from '../dates';
import { pf, py, statusText } from '../paymentText';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Card } from './Card';
import { money } from './PaymentResultView';
import { Pill } from './Pill';

export function OfferStatusPills({ offer: o, lang }: { offer: PaymentOffer; lang: Lang }) {
  const s = py(lang);
  const tone = o.status === 'ready' ? 'ok' : o.status === 'needs_approval' ? 'warn' : 'neutral';
  return (
    <View style={styles.pills}>
      <Pill tone={tone} label={statusText(lang, o.status)} />
      {o.sent_at ? <Pill label={s.sent} /> : null}
      {o.expired ? <Pill tone="bad" label={s.expired} /> : null}
    </View>
  );
}

/** One payment offer in a list: what, for whom, the price, its state and whether it was opened. */
export function PaymentOfferRow({ offer: o, lang, onPress }: { offer: PaymentOffer; lang: Lang; onPress: () => void }) {
  const { colors } = useTheme();
  const s = py(lang);
  const who = o.lead ? o.lead.name || o.lead.ref : o.client_name;
  return (
    <Card testID={`offer-row-${o.id}`} onPress={onPress}>
      <Text variant="body" weight="bold" style={{ color: colors.text }}>{o.title || o.code}</Text>
      <Text variant="bodySm" style={{ color: colors.muted }}>{[money(lang, o.price, o.currency), who, o.mine || !o.by ? null : pf(lang, 'by', { n: o.by }), dayText(lang, o.created_at)].filter(Boolean).join(' · ')}</Text>
      <OfferStatusPills offer={o} lang={lang} />
      {o.sent_at ? <Text variant="caption" style={{ color: colors.muted }}>{o.opens ? `${s.opens}: ${o.opens}` : s.notOpened}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({ pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs } });

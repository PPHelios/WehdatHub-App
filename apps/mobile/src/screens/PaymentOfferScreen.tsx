import React, { useState } from 'react';
import { Linking, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ApiClientError, currencyLabel, type PaymentOffer } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { InfoRow } from '../components/InfoRow';
import { OfferStatusPills } from '../components/PaymentOfferRow';
import { money, PaymentDisclaimer, PaymentResultView } from '../components/PaymentResultView';
import { SectionCard } from '../components/SectionCard';
import { ChoiceSheet, Sheet, type ChoiceAsk } from '../components/Sheet';
import { ErrorView, Loading } from '../components/StateViews';
import { StatusBanner } from '../components/StatusBanner';
import { toast } from '../components/Toast';
import { dayText, rowDate } from '../dates';
import { errorText } from '../errors';
import { tick } from '../haptics';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { pf, py, reasonsText } from '../paymentText';
import { sampleStop } from '../sample';
import { sharePaymentPdf } from '../paymentPdf';
import { spacing, useTheme } from '../theme';

/** One payment offer as the client will see it, with its sending, approval and opens. */
export function PaymentOfferScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const id = useRoute<RouteProp<RootStackParams, 'PaymentOffer'>>().params.id;
  const q = useQuery({ queryKey: ['paymentOffer', id], queryFn: ({ signal }) => api.paymentOffer(id, signal) });
  if (!q.data) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.bg }]}>
        {q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} /> : <Loading kind="lines" label={t(lang, 'loading')} />}
      </View>
    );
  }
  return <Offer offer={q.data.offer} />;
}

function Offer({ offer: o }: { offer: PaymentOffer }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = py(lang);
  const qc = useQueryClient();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState('');
  const [commission, setCommission] = useState(() => (o.commission?.pct ? `${o.commission.pct}%` : String(o.commission?.amount ?? '')));
  const [currency, setCurrency] = useState(o.commission?.currency || o.currency);

  const refresh = () => Promise.all([['paymentOffer', o.id], ['paymentOffers'], ['sentLinks'], ...(o.lead ? [['lead', o.lead.ref]] : [])].map((queryKey) => qc.invalidateQueries({ queryKey })));
  const act = async (run: () => Promise<unknown>) => {
    try {
      await run();
      tick();
    } catch (e) {
      toast(e instanceof Error && e.message === s.err_commission ? e.message : errorText(e, lang), true);
    }
    await refresh();
  };
  // The server writes the message and the link, and records the send.
  const send = async (how: 'whatsapp' | 'share') => {
    if (sampleStop()) return;
    await act(async () => {
      const r = await api.sendPaymentOffer(o.id, commission.trim(), currency).catch((e) => {
        if (e instanceof ApiClientError && e.extra?.field === 'commission') throw new Error(s.err_commission);
        throw e;
      });
      if (how === 'whatsapp') await Linking.openURL(r.wa_url);
      else await Share.share({ message: r.message });
    });
  };
  const pdf = () => act(() => sharePaymentPdf(o.id));
  const withdraw = () => setAsk({ title: s.withdraw, body: s.withdrawAsk, actions: [{ label: s.withdraw, variant: 'danger', testID: 'offer-withdraw-yes', onPress: () => act(() => api.revokePaymentOffer(o.id)) }] });
  const day = (v: string) => dayText(lang, v);
  const who = o.lead ? [o.lead.name, o.lead.ref].filter(Boolean).join(' · ') : o.client_name;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.body}>
      <SectionCard>
        <Text variant="heading" accessibilityRole="header" style={{ color: colors.text }}>{o.title || o.code}</Text>
        <Text variant="display" style={{ color: colors.primaryInk }}>{money(lang, o.price, o.currency)}</Text>
        <OfferStatusPills offer={o} lang={lang} />
        {o.sent_at ? <Button testID="offer-activity" variant="quiet" label={t(lang, 'linksViewActivity')} onPress={() => nav.navigate('SentLinks', { focus: `offer:${o.id}` })} /> : null}
        {who && o.lead ? <Button size="sm" variant="quiet" testID="offer-lead" label={who} onPress={() => nav.navigate('Lead', { ref: o.lead!.ref })} /> : who ? <Text style={{ color: colors.text }}>{who}</Text> : null}
        {o.price_date ? <Text variant="caption" style={{ color: colors.muted }}>{pf(lang, 'priceAt', { d: day(o.price_date) })}</Text> : null}
      </SectionCard>
      {o.price_changed ? <StatusBanner tone="warn" testID="offer-price-changed" message={pf(lang, 'priceChanged', { v: money(lang, o.price_changed.now, o.currency) })} /> : null}
      {o.status === 'needs_approval' && o.reasons.length ? <StatusBanner tone="warn" testID="offer-reasons" message={pf(lang, 'outside', { s: reasonsText(lang, o.reasons) })} /> : null}
      {o.status === 'declined' && o.decline_note ? <StatusBanner tone="danger" message={pf(lang, 'declinedBecause', { s: o.decline_note })} /> : null}

      {o.can_decide && o.status === 'needs_approval' ? (
        <View style={styles.row}>
          <View style={styles.flex}><Button testID="offer-approve" label={s.approve} onPress={() => act(() => api.approvePaymentOffer(o.id))} /></View>
          <View style={styles.flex}><Button testID="offer-decline" variant="secondary" label={s.decline} onPress={() => setDeclining(true)} /></View>
        </View>
      ) : null}
      {o.commission_lines?.map((line) => <Text key={line} testID="offer-commission-line" weight="bold" style={{ color: colors.text }}>{line}</Text>)}
      {o.can_send ? (
        <>
          <Field testID="offer-commission" label={s.commission} value={commission} onChangeText={setCommission} maxLength={20} keyboardType="numbers-and-punctuation" />
          <Chips<string> testID="offer-commission-currency" value={currency} onChange={setCurrency} options={['EGP', 'USD', 'EUR'].map((c) => ({ value: c, label: currencyLabel(c, lang) }))} />
          <Text variant="caption" style={{ color: colors.muted }}>{s.commissionHint}</Text>
          <Button testID="offer-whatsapp" variant="whatsapp" label={s.whatsapp} onPress={() => send('whatsapp')} />
          <Button testID="offer-share" variant="secondary" icon="share" label={s.share} onPress={() => send('share')} />
        </>
      ) : null}
      {o.status === 'ready' ? <Button testID="offer-pdf" variant="secondary" label={s.pdf} onPress={pdf} /> : null}

      {o.sent_at ? (
        <SectionCard testID="offer-opens">
          <InfoRow label={s.sent} value={rowDate(lang, o.sent_at)} />
          <InfoRow label={s.opens} value={String(o.opens)} />
          <InfoRow label={s.pdfs} value={String(o.pdfs)} />
          <InfoRow label={s.showings} value={String(o.showings)} />
          <InfoRow label={s.lastOpened} value={o.last_opened_at ? rowDate(lang, o.last_opened_at) : s.notOpened} />
        </SectionCard>
      ) : null}

      {o.options.map((option, i) => (
        <SectionCard key={i} title={option.title || (o.options.length > 1 ? pf(lang, 'option', { n: i + 1 }) : undefined)}>
          <PaymentResultView result={option.result} lang={lang} testID={`result-${i}`} />
        </SectionCard>
      ))}
      <PaymentDisclaimer lang={lang} />
      {(o.mine || o.can_decide) && o.status !== 'revoked' && o.status !== 'declined' ? <Button testID="offer-withdraw" variant="quiet" label={s.withdraw} onPress={withdraw} /> : null}

      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={s.cancel} testID="offer-confirm" />
      <Sheet visible={declining} onClose={() => setDeclining(false)} testID="offer-decline-sheet" title={s.decline}>
        <Field testID="offer-decline-note" label={s.declineNote} value={note} onChangeText={setNote} maxLength={300} multiline />
        <Button testID="offer-decline-yes" variant="danger" label={s.decline} onPress={async () => { await act(() => api.declinePaymentOffer(o.id, note.trim())); setDeclining(false); }} />
      </Sheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
});

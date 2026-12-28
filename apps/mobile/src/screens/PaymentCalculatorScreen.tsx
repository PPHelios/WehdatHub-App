import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { onlineManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { compute, formatEgp, paymentFrequency, type PaymentOfferReason, type PaymentSource } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { AppText as Text } from '../components/AppText';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { InfoRow } from '../components/InfoRow';
import { PaymentOptionFields } from '../components/PaymentOptionFields';
import { PaymentResultBar } from '../components/PaymentResultBar';
import { money, PaymentDisclaimer, PaymentResultView } from '../components/PaymentResultView';
import { PaymentSendSheet, type OfferFor } from '../components/PaymentSendSheet';
import { SectionCard } from '../components/SectionCard';
import { ErrorView, Loading } from '../components/StateViews';
import { StatusBanner } from '../components/StatusBanner';
import { toast } from '../components/Toast';
import { dayText } from '../dates';
import { errorText } from '../errors';
import { tick } from '../haptics';
import { t } from '../i18n';
import type { RootStackParams } from '../navigation';
import { localReasons, optionRequest, planForm, priceOf, toInput, type OptionForm } from '../paymentForm';
import { errorLine, pf, py, reasonsText, roomsText } from '../paymentText';
import { useRights } from '../rights';
import { sampleStop } from '../sample';
import { spacing, useTheme } from '../theme';
import { ALL_TYPES, labelOf } from '../unitOptions';
import { useDebounced } from '../useDebounced';

const useOnline = () => useSyncExternalStore((cb) => onlineManager.subscribe(cb), () => onlineManager.isOnline());

/** The payment calculator of a unit or a project. The figures are worked out on the phone, so they work with no signal once loaded. */
export function PaymentCalculatorScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = py(lang);
  const params = useRoute<RouteProp<RootStackParams, 'PaymentCalculator'>>().params;
  const online = useOnline();
  // A unit picked inside a project replaces the project as the source.
  const [picked, setPicked] = useState('');
  const unit = picked || params.unit;
  const q = useQuery({ queryKey: ['paymentSource', unit ?? '', unit ? '' : params.project ?? ''], queryFn: ({ signal }) => api.paymentSource({ ...(unit ? { unit } : { project: params.project }), lead: params.lead }, signal) });
  // The project's own answer lists its units and unit types.
  const project = useQuery({ queryKey: ['paymentSource', '', params.project ?? ''], queryFn: ({ signal }) => api.paymentSource({ project: params.project, lead: params.lead }, signal), enabled: Boolean(params.project) });
  if (!q.data) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.bg }]}>
        {!online ? <StatusBanner tone="warn" testID="payment-offline" message={s.offlineNoData} style={styles.banner} /> : null}
        {q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={t(lang, 'retry')} onRetry={async () => { await q.refetch(); }} /> : online ? <Loading kind="lines" label={t(lang, 'loading')} /> : null}
      </View>
    );
  }
  return <Calculator key={unit ?? params.project} source={q.data} units={project.data?.units ?? []} types={project.data?.types ?? []} picked={picked} onPick={setPicked} lead={params.lead} online={online} />;
}

function Calculator({ source, units, types, picked, onPick, lead, online }: {
  source: PaymentSource; units: NonNullable<PaymentSource['units']>; types: NonNullable<PaymentSource['types']>;
  picked: string; onPick: (code: string) => void; lead?: string; online: boolean;
}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const s = py(lang);
  const rights = useRights();
  const qc = useQueryClient();
  const nav = useNavigation<NativeStackNavigationProp<RootStackParams>>();
  const [price, setPrice] = useState('');
  const [options, setOptions] = useState<OptionForm[]>(() => [planForm(source, source.plans[0])]);
  const [active, setActive] = useState(0);
  const [sending, setSending] = useState(false);
  // iPhone only: how far down the screen starts, so the bar stops at the keyboard's top and not below it.
  const frame = useRef<React.ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);

  const isResale = Boolean(source.unit?.resale);
  useLayoutEffect(() => nav.setOptions({ title: isResale ? s.currentPlan : s.calculator }), [nav, isResale, s]);

  const results = options.map((o) => {
    const input = toInput(o, price, source);
    const out = input ? compute(input) : null;
    return { input, out, result: out?.ok ? out : null };
  });
  const form = options[active] ?? options[0];
  const current = results[active] ?? results[0];
  const problem = current.out && !current.out.ok ? errorLine(lang, current.out.error) : errorLine(lang, isResale ? 'resale' : 'input');

  const target = source.unit ? { unit: source.unit.code } : { project: source.project?.id };
  const requests = options.map((o) => optionRequest(o, price, source));
  const complete = results.every((r) => r.result) && requests.every(Boolean);
  const body = complete ? { ...target, price: priceOf(price, source) || undefined, options: requests.map((r) => r!) } : null;
  // The server's view of the developer's limits; the phone's own check covers no signal and the moment before it answers.
  const asked = useDebounced(body ? JSON.stringify(body) : '', 500);
  const quote = useQuery({ queryKey: ['paymentQuote', asked], queryFn: ({ signal }) => api.paymentQuote(JSON.parse(asked), signal), enabled: online && Boolean(asked), retry: false, gcTime: 0 });
  const fresh = body && asked === JSON.stringify(body) ? quote.data : undefined;
  const reasons: PaymentOfferReason[][] = results.map((r, i) => fresh?.exceptions?.[i] ?? (r.input && r.result ? localReasons(r.input, source, r.result.down_pct, options[i].planKey) : []));
  const outside = reasons.some((r) => r.length);
  const approval = outside && !source.can_approve;

  const change = (next: OptionForm) => setOptions((all) => all.map((o, i) => (i === active ? next : o)));
  const add = () => { setOptions((all) => [...all, { ...form }]); setActive(options.length); };
  const remove = () => { setOptions((all) => all.filter((_, i) => i !== active)); setActive(0); };

  const create = async (who: OfferFor) => {
    if (!body) return;
    if (sampleStop()) { setSending(false); return; }
    try {
      const { offer } = await api.createPaymentOffer({ ...body, ...who });
      tick();
      setSending(false);
      toast(offer.status === 'needs_approval' ? s.waitingApproval : s.created);
      void qc.invalidateQueries({ queryKey: ['paymentOffers'] });
      nav.navigate('PaymentOffer', { id: offer.id });
    } catch (e) {
      setSending(false);
      toast(errorText(e, lang), true);
    }
  };

  const title = source.unit ? source.unit.title || source.unit.code : source.project?.name;
  // A resale's plan is fixed: shown as it stands, with nothing to edit.
  const resale = source.unit?.resale ?? null;
  const found = source.unit?.found;
  const amount = (label: string, value?: number | null) => (value ? <InfoRow label={label} value={money(lang, value, source.currency || 'EGP')} /> : null);
  const saveFound = async () => {
    if (sampleStop() || !source.unit) return;
    try {
      await api.paymentResaleFill(source.unit.code);
      tick();
      await qc.invalidateQueries({ queryKey: ['paymentSource'] });
    } catch (e) {
      toast(errorText(e, lang), true);
    }
  };
  return (
    <View ref={frame} collapsable={false} style={styles.flex} onLayout={() => frame.current?.measureInWindow?.((_x, y) => setTop(y))}>
      <KeyboardAvoidingView style={[styles.flex, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={top}>
        <ScrollView style={styles.flex} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {!online ? <StatusBanner tone="warn" testID="payment-offline" message={s.offline} /> : null}
          <Text variant="heading" accessibilityRole="header" style={{ color: colors.text }}>{title}</Text>
          {source.unit?.price ? <Text style={{ color: colors.muted }}>{money(lang, source.unit.price, source.unit.currency || 'EGP')}</Text> : null}
          {units.length ? (
            <SectionCard title={s.pickUnit}>
              <Chips<string> testID="pay-units" value={picked} onChange={onPick}
                options={[{ value: '', label: s.anyUnit }, ...units.map((u) => ({ value: u.code, label: u.price ? `${u.code} · ${formatEgp(u.price)}` : u.code }))]} />
            </SectionCard>
          ) : null}
          {!picked && types.length ? (
            <SectionCard title={s.unitTypes}>
              <Chips<string> testID="pay-types" value={price} onChange={setPrice}
                options={[...new Map(types.filter((u) => u.from).map((u) => [String(u.from), [labelOf(ALL_TYPES, u.type, lang), roomsText(lang, u.rooms), `${s.from} ${formatEgp(u.from!)}`].filter(Boolean).join(' · ')]))].map(([value, label]) => ({ value, label }))} />
            </SectionCard>
          ) : null}
          {options.length > 1 ? (
            <Chips<string> testID="pay-options" value={String(active)} onChange={(v) => setActive(Number(v))} options={options.map((_, i) => ({ value: String(i), label: pf(lang, 'option', { n: i + 1 }) }))} />
          ) : null}
          {outside ? <StatusBanner tone="warn" testID="payment-outside" message={pf(lang, 'outside', { s: reasonsText(lang, [...new Set(reasons.flat())]) })} /> : null}
          {found ? (
            <SectionCard testID="pay-found" title={s.foundTitle}>
              {amount(s.paid, found.paid)}
              {amount(s.remaining, found.remaining)}
              {amount(s.installmentValue, found.installment)}
              {found.frequency ? <InfoRow label={s.frequency} value={s[found.frequency]} /> : null}
              <Button testID="pay-found-save" variant="secondary" size="sm" label={s.foundSave} disabled={!online} onPress={saveFound} />
            </SectionCard>
          ) : null}
          {resale && source.unit ? (
            <SectionCard testID="pay-current-plan" title={s.currentPlan}>
              {amount(s.paid, resale.paid)}
              {amount(s.toOwner, resale.to_owner)}
              {amount(s.remaining, resale.remaining)}
              {resale.installment ? <InfoRow label={s.installmentValue} value={`${money(lang, resale.installment, source.currency || 'EGP')}${resale.frequency ? ` · ${s[paymentFrequency(resale.frequency)]}` : ''}`} /> : null}
              {resale.end ? <InfoRow label={s.lastDate} value={dayText(lang, resale.end)} /> : null}
              {amount(s.transferFee, resale.transfer_fee)}
              {amount(s.clubFee, resale.club_fee)}
              <Button testID="pay-edit-unit" variant="quiet" size="sm" label={s.editUnit} onPress={() => nav.navigate('Unit', { code: source.unit!.code })} />
            </SectionCard>
          ) : <SectionCard title={s.plans}>
            <PaymentOptionFields key={active} source={source} form={form} onChange={change} price={price} onPrice={setPrice} priceOnTop={!source.unit?.price} lang={lang} />
            {options.length < 3 ? <Button testID="pay-add-option" variant="secondary" size="sm" label={s.addOption} onPress={add} /> : null}
            {options.length > 1 ? <Button testID="pay-remove-option" variant="quiet" size="sm" label={s.removeOption} onPress={remove} /> : null}
          </SectionCard>}
          {results.map((r, i) => (r.result ? (
            <SectionCard key={i} testID={`pay-result-${i}`} title={options.length > 1 ? pf(lang, 'option', { n: i + 1 }) : undefined}>
              <PaymentResultView result={r.result} lang={lang} testID={`result-${i}`} />
            </SectionCard>
          ) : null))}
          <PaymentDisclaimer lang={lang} />
        </ScrollView>
        <PaymentResultBar result={current.result} message={problem} lang={lang} option={options.length > 1 ? active + 1 : undefined}>
          {rights.dataEntry ? null : <Button testID="pay-send" label={approval ? s.sendApproval : resale ? s.sendPlan : s.send} disabled={!online || !complete} onPress={() => setSending(true)} />}
          {!online && !rights.dataEntry ? <Text variant="caption" style={{ color: colors.muted }}>{s.offlineSend}</Text> : null}
        </PaymentResultBar>
        <PaymentSendSheet visible={sending && online} lead={lead} label={approval ? s.sendApproval : s.create} onClose={() => setSending(false)} onSubmit={create} lang={lang} />
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: spacing.lg, gap: spacing.md },
  banner: { margin: spacing.lg },
});

import { useConfirmWarning } from './useConfirmWarning';
import { Keyboard, View } from 'react-native';
import React, { useRef, useState } from 'react';
import { AppText as Text, AppTextInput as TextInput } from './AppText';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { Button } from './Button';
import { Chips } from './Chips';
import { Field } from './Field';
import { Section } from './Section';
import { UnitCodePicker } from './UnitCodePicker';
import { toastError } from './Toast';

const hex = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

/** Records a deal: client (L-0042), unit code, price and commission (2% or an amount), or what the buyer and the seller each pay; the same fields as the website. One idem key per form, so a double tap saves once. */
export function DealForm({ lead, unit }: { lead?: string; unit?: string }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const defaults = useQuery({ queryKey: ['deal-finance-defaults'], queryFn: () => api.dealFinanceDefaults() });
  const presets = defaults.data?.presets ?? {};
  const idem = useRef(hex());
  const saving = useRef(false);
  const unitRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const priceRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const commRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const sellerRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const empty = { lead: lead ?? '', unit: unit ?? '', price: '', commission: '', buyer_commission: '', seller_commission: '', deal_type: '', mark_sold: '0' };
  const [f, setF] = useState(empty);
  const [busy, setBusy] = useState<'signed' | 'draft' | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { guard, sheet } = useConfirmWarning(lang);
  const save = async (draft: boolean) => {
    if (!f.lead.trim() || (!draft && !(f.commission.trim() || f.buyer_commission.trim() || f.seller_commission.trim()))) {
      setMsg(toastError(lang === 'ar' ? 'كمّل البيانات المطلوبة الأول.' : 'Complete the required fields first.'));
      setFailed(true);
      return;
    }
    try {
      await guard([f.lead.trim(), f.unit.trim()].filter(Boolean).join(' · '),
        t(lang, draft ? 'dealSaveDraft' : 'dealConfirmSigned'), async (yes) => {
          if (saving.current) return;
          Keyboard.dismiss();
          saving.current = true;
          setBusy(draft ? 'draft' : 'signed');
          setMsg(null);
          setFailed(false);
          try {
            const r = await api.createDeal({ ...f, ...yes, status: draft ? 'pending' : 'signed', finance_draft: draft ? '1' : '0', idem: idem.current });
            idem.current = hex();
            setF(empty);
            setMsg(`${t(lang, 'dealSaved')} ${r.ref}`);
            await Promise.all([
              qc.invalidateQueries({ queryKey: ['deals'] }),
              qc.invalidateQueries({ queryKey: ['commissions'] }),
              qc.invalidateQueries({ queryKey: ['deal-money'] }),
              qc.invalidateQueries({ queryKey: ['leads'] }),
              qc.invalidateQueries({ queryKey: ['lead'] }),
              qc.invalidateQueries({ queryKey: ['units'] }),
              qc.invalidateQueries({ queryKey: ['unit'] }),
              qc.invalidateQueries({ queryKey: ['today'] }),
              qc.invalidateQueries({ queryKey: ['dashboard'] }),
            ]);
          } finally {
            saving.current = false;
            setBusy(null);
          }
        });
    } catch (e) {
      setMsg(toastError(errorText(e, lang)));
      setFailed(true);
    }
  };
  return (
    <>
      <View pointerEvents={busy ? 'none' : 'auto'} style={{ gap: spacing.md }}>
        <Field editable={!busy} testID="deal-lead" label={t(lang, 'dealLead')} value={f.lead} onChangeText={(v) => setF({ ...f, lead: v })} autoCapitalize="characters" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => unitRef.current?.focus()} />
        <UnitCodePicker ref={unitRef} lang={lang} editable={!busy} testID="deal-unit" label={t(lang, 'dealUnit')} value={f.unit} onChangeText={(v) => setF({ ...f, unit: v })} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => priceRef.current?.focus()} />
        <Field ref={priceRef} editable={!busy} testID="deal-price" label={t(lang, 'fPrice')} value={f.price} onChangeText={(v) => setF({ ...f, price: v })} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => commRef.current?.focus()} />
        <Field ref={commRef} editable={!busy} testID="deal-commission" label={t(lang, 'dealCommission')} value={f.commission} onChangeText={(v) => setF({ ...f, commission: v })} returnKeyType="done" />
        {Object.values(presets).some(Boolean) ? <Chips disabled={Boolean(busy)} value=""
          options={([
            ['resale', t(lang, 'dlResale')], ['rental', t(lang, 'rent')], ['developer', t(lang, 'dlDeveloper')],
          ] as const).flatMap(([key, label]) => presets[key] ? [{ value: key, label: `${label} · ${presets[key]}` }] : [])}
          onChange={(key) => setF({ ...f, commission: presets[key] ?? '' })} /> : null}
        <Section testID="deal-sides" title={t(lang, 'dealSides')}>
          <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'dealSidesHint')}</Text>
          <Field editable={!busy} testID="deal-buyer-commission" label={t(lang, 'dealBuyer')} value={f.buyer_commission} onChangeText={(v) => setF({ ...f, buyer_commission: v })} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => sellerRef.current?.focus()} />
          <Field ref={sellerRef} editable={!busy} testID="deal-seller-commission" label={t(lang, 'dealSeller')} value={f.seller_commission} onChangeText={(v) => setF({ ...f, seller_commission: v })} returnKeyType="done" />
        </Section>
        <Chips disabled={Boolean(busy)} options={[{ value: '', label: t(lang, 'dealTypeAuto') }, { value: 'sale', label: t(lang, 'sale') }, { value: 'rent', label: t(lang, 'rent') }]} value={f.deal_type} onChange={(v) => setF({ ...f, deal_type: v })} />
        {f.unit.trim() ? <Chips disabled={Boolean(busy)} options={[
          { value: '0', label: t(lang, 'dealKeepUnit') }, { value: '1', label: t(lang, f.deal_type === 'rent' ? 'dealMarkRented' : f.deal_type === 'sale' ? 'dealMarkSold' : 'dealMarkClosed') },
        ]} value={f.mark_sold} onChange={(v) => setF({ ...f, mark_sold: v })} /> : null}
      </View>
      <Button testID="deal-save" label={t(lang, 'dealConfirmSigned')} onPress={() => save(false)} loading={busy === 'signed'} disabled={Boolean(busy)} />
      <Button testID="deal-save-draft" variant="secondary" label={t(lang, 'dealSaveDraft')} onPress={() => save(true)} loading={busy === 'draft'} disabled={Boolean(busy)} />
      {sheet}
      {msg ? <Text testID="deal-msg" accessibilityRole={failed ? 'alert' : undefined} style={{ color: failed ? colors.danger : colors.accentText }}>{msg}</Text> : null}
    </>
  );
}

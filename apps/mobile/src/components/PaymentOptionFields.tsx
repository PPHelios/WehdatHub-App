import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { formatEgp, PAYMENT_STEP_MONTHS, type Lang, type PaymentFrequency, type PaymentSource } from '@wehdathub/shared';
import { CUSTOM, switchPlan, typed, type OptionForm, type ResaleForm } from '../paymentForm';
import { py } from '../paymentText';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Chip } from './Chip';
import { Chips } from './Chips';
import { Field } from './Field';
import { MoneyField } from './MoneyField';
import { Section } from './Section';

const FREQUENCIES = Object.keys(PAYMENT_STEP_MONTHS) as PaymentFrequency[];

/** The fields of one option: the plans as chips, the main terms, and the rest folded. */
export function PaymentOptionFields({ source, form, onChange, price, onPrice, priceOnTop, lang }: {
  source: PaymentSource; form: OptionForm; onChange: (next: OptionForm) => void; price: string; onPrice: (v: string) => void;
  /** A project or a unit with no price: the price is the first thing to type. */ priceOnTop: boolean; lang: Lang;
}) {
  const { colors } = useTheme();
  const s = py(lang);
  const [advanced, setAdvanced] = useState(false);
  const set = (patch: Partial<OptionForm>) => onChange({ ...form, ...patch });
  const setResale = (patch: Partial<ResaleForm>) => form.resale && set({ resale: { ...form.resale, ...patch } });
  const field = (id: string, label: string, value: string, change: (v: string) => void, placeholder?: string) => (
    <Field testID={`pay-${id}`} label={label} value={value} onChangeText={change} placeholder={placeholder} keyboardType="decimal-pad" invalid={typed(value) === null} />
  );
  const moneyField = (id: string, label: string, value: string, change: (v: string) => void, placeholder?: string) => (
    <MoneyField testID={`pay-${id}`} label={label} value={value} onChangeText={change} placeholder={placeholder} lang={lang} invalid={typed(value) === null} />
  );
  const heading = (label: string) => <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{label}</Text>;
  const priceField = moneyField('price', s.price, price, onPrice, source.unit?.price ? formatEgp(source.unit.price) : undefined);
  const frequency = (
    <View style={styles.group}>
      {heading(s.frequency)}
      <Chips<PaymentFrequency | ''> testID="pay-frequency" value={form.frequency} onChange={(f) => set({ frequency: f })} options={FREQUENCIES.map((f) => ({ value: f, label: s[f] }))} />
    </View>
  );
  return (
    <View style={styles.body}>
      {priceOnTop ? priceField : null}
      {form.resale ? (
        <>
          {moneyField('to-owner', s.toOwner, form.resale.toOwner, (v) => setResale({ toOwner: v }))}
          {moneyField('remaining', s.remaining, form.resale.remaining, (v) => setResale({ remaining: v }))}
          {moneyField('resale-installment', s.installmentValue, form.resale.installment, (v) => setResale({ installment: v }))}
          {frequency}
        </>
      ) : (
        <>
          {source.plans.length ? (
            <Chips<string> testID="pay-plans" value={form.planKey}
              onChange={(key) => onChange(switchPlan(form, source, key))}
              options={[...source.plans.map((p) => ({ value: p.key, label: [p.name, p.phase].filter(Boolean).join(' · ') })), { value: CUSTOM, label: s.customPlan }]} />
          ) : null}
          {field('down-pct', s.downPct, form.downPct, (v) => set({ downPct: v, downAmount: '' }))}
          {moneyField('down-amount', s.downAmount, form.downAmount, (v) => set({ downAmount: v }))}
          {field('years', s.years, form.years, (v) => set({ years: v }))}
          {frequency}
        </>
      )}
      <Section testID="pay-advanced" title={s.advanced} open={advanced} onToggle={setAdvanced}>
        {form.resale ? (
          <>
            {moneyField('transfer-fee', s.transferFee, form.resale.transferFee, (v) => setResale({ transferFee: v }))}
            {moneyField('club-fee', s.clubFee, form.resale.clubFee, (v) => setResale({ clubFee: v }))}
          </>
        ) : (
          <>
            {field('delivery-pct', s.deliveryPct, form.deliveryPct, (v) => set({ deliveryPct: v }))}
            {field('discount', s.discount, form.discount, (v) => set({ discount: v }))}
            {field('maintenance', s.maintenance, form.maintenance, (v) => set({ maintenance: v }))}
            {heading(s.maintenanceDue)}
            <Chips<'delivery' | 'installments' | 'contract'> value={form.maintenanceDue} onChange={(maintenanceDue) => set({ maintenanceDue })}
              options={[{ value: 'delivery', label: s.dueDelivery }, { value: 'installments', label: s.dueInstallments }, { value: 'contract', label: s.dueContract }]} />
            {source.fees.length ? (
              <>
                {heading(s.fees)}
                <View style={styles.chips}>
                  {source.fees.map((f) => {
                    const on = form.fees.includes(f.key);
                    return <Chip key={f.key} testID={`pay-fee-${f.key}`} label={`${f.label} · ${formatEgp(f.amount)}`} selected={on} onPress={() => set({ fees: on ? form.fees.filter((k) => k !== f.key) : [...form.fees, f.key] })} />;
                  })}
                </View>
              </>
            ) : null}
          </>
        )}
        {priceOnTop ? null : priceField}
      </Section>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  group: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});

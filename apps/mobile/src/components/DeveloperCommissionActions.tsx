import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { spacing } from '../theme';
import { Button } from './Button';
import { DateField } from './DayPicker';
import { Field } from './Field';
import { toast } from './Toast';

/** Record, undo or postpone a developer's payment on one tracked commission. */
export function DeveloperCommissionActions({ status, id, version, expected, paid }: { status: string; id: string; version: number; expected: number; paid: number }) {
  const lang = currentLang();
  const l = (en: string, ar: string) => lang === 'ar' ? ar : en;
  const qc = useQueryClient();
  const [action, setAction] = useState<'payment' | 'postpone' | 'remove_payment' | null>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false); // the server said the amount is above the expected commission; one more tap confirms it
  const save = async (confirmOver = false) => {
    if (!action || busy) return;
    setBusy(true);
    try {
      await api.commissionMove(id, { action, version, ...(action === 'payment' ? { amount: value, ...(confirmOver ? { confirm_over: '1' } : {}) } : action === 'remove_payment' ? { reason: value } : { remind_on: value }) });
      setAction(null);
      setOver(false);
      await Promise.all([qc.invalidateQueries({ queryKey: ['commissions'] }), qc.invalidateQueries({ queryKey: ['today'] }), qc.invalidateQueries({ queryKey: ['dashboard'] }), qc.invalidateQueries({ queryKey: ['cashActivity'] })]);
    } catch (error) {
      if (error instanceof ApiClientError && error.code === 'over_expected') setOver(true);
      toast(errorText(error, lang), true);
    } finally {
      setBusy(false);
    }
  };
  if (action) return (
    <View style={styles.form}>
      {action === 'postpone'
        ? <DateField testID="commission-remind" lang={lang} label={l('Follow-up date', 'تاريخ المتابعة')} value={value} onChange={setValue} required />
        : <Field label={action === 'payment' ? l('Amount received (EGP)', 'المبلغ اللي اتحصّل (جنيه)') : l('Why remove the last payment?', 'ليه تمسح آخر دفعة؟')}
          value={value} onChangeText={(v) => { setValue(v); setOver(false); }} keyboardType={action === 'payment' ? 'number-pad' : 'default'} />}
      {over ? <Button label={l('Confirm the bigger amount', 'أكّد المبلغ الأكبر')} variant="danger" loading={busy} onPress={() => save(true)} /> : <Button label={l('Save', 'حفظ')} loading={busy} disabled={!value.trim()} onPress={() => save()} />}
      <Button label={l('Cancel', 'إلغاء')} variant="quiet" disabled={busy} onPress={() => { setAction(null); setOver(false); }} />
    </View>
  );
  return (
    <View style={styles.actions}>
      {status === 'paid' ? null : <Button size="sm" label={l('Record collection', 'سجّل التحصيل')} onPress={() => {
        setValue(Math.max(0, expected - paid) ? String(Math.max(0, expected - paid)) : '');
        setAction('payment');
      }} />}
      {paid > 0 ? <Button size="sm" variant="quiet" label={l('Remove last payment', 'امسح آخر دفعة')} onPress={() => { setValue(''); setAction('remove_payment'); }} /> : null}
      {status === 'paid' ? null : <Button size="sm" variant="quiet" label={l('Postpone follow-up', 'أجّل المتابعة')} onPress={() => {
        setValue('');
        setAction('postpone');
      }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});

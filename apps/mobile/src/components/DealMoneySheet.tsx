import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { spacing } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { Field } from './Field';
import { SectionCard } from './SectionCard';
import { Sheet } from './Sheet';
import { ErrorView, Loading } from './StateViews';

function decimal(minor: string, currency: string) {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const sign = minor.startsWith('-') ? '-' : '';
  const raw = (sign ? minor.slice(1) : minor).padStart(digits + 1, '0');
  return sign + (digits ? `${raw.slice(0, -digits)}.${raw.slice(-digits)}` : raw);
}

const makeKey = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export function DealMoneySheet({ dealRef, onClose, onDeveloperCollections }: { dealRef: string; onClose: () => void; onDeveloperCollections?: () => void }) {
  const lang = currentLang();
  const l = (en: string, ar: string) => lang === 'ar' ? ar : en;
  const qc = useQueryClient();
  const queryKey = ['deal-money', dealRef];
  const q = useQuery({ queryKey, queryFn: () => api.dealMoney(dealRef) });
  const [form, setForm] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const start = (action: string, fields: Record<string, string> = {}) => {
    setError('');
    setForm({ action, idem: makeKey(), ...fields });
  };
  const field = (name: string, label: string, decimalPad = false) => (
    <Field label={label} value={form?.[name] ?? ''} keyboardType={decimalPad ? 'decimal-pad' : 'default'}
      autoCapitalize={name === 'currency' ? 'characters' : 'none'}
      onChangeText={(value) => setForm((prev) => prev ? { ...prev, [name]: value } : prev)} />
  );
  const save = async () => {
    if (!form || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await api.dealMoneyCommand(dealRef, form.action === 'add_balance'
        ? { ...form, currency: form.currency.trim().toUpperCase() } : form);
      setForm(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey }),
        qc.invalidateQueries({ queryKey: ['today'] }),
        qc.invalidateQueries({ queryKey: ['deals'] }),
        qc.invalidateQueries({ queryKey: ['deal-money-summary'] }),
        qc.invalidateQueries({ queryKey: ['cashActivity'] }),
      ]);
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const payer = [
    { value: 'client', label: l('Client', 'عميل') }, { value: 'buyer', label: l('Buyer', 'مشتري') },
    { value: 'seller', label: l('Seller', 'بائع') }, { value: 'developer', label: l('Developer', 'مطور') },
    { value: 'other', label: l('Other', 'جهة أخرى') },
  ];
  return (
    <Sheet visible onClose={onClose} title={l('Collections and payouts', 'التحصيل والصرف')}>
      <View style={{ gap: spacing.sm }}>
        {q.isPending ? <Loading label={l('Loading', 'جاري التحميل')} /> : null}
        {q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={l('Retry', 'حاول تاني')} onRetry={() => q.refetch()} /> : null}
        {q.data?.canConfigure && !form ? <Button label={l('Add agreed commission', 'أضف عمولة متفق عليها')} onPress={() => start('add_balance', { currency: 'EGP', payer: 'client' })} /> : null}
        {!form && q.data?.canConfigure && q.data.developerCommissionId && !q.data.balances.some((row) => row.commission_id) ? (
          <Button label={l('Enable developer commission payouts', 'اربط عمولة المطور بالصرف')} onPress={() => start('link_developer')} />
        ) : null}
        {!form && q.data?.personal?.map((row) => {
          const money = (v: string) => `${decimal(v, row.currency)} ${row.currency}`;
          return (
            <SectionCard key={row.id} title={`${payer.find((p) => p.value === row.payer)?.label ?? row.payer} · ${row.currency}`}>
              <Text>{l('Your agreed earnings', 'نصيبك المتفق عليه')} · {money(row.earn_minor)}</Text>
              <Text>{l('Eligible for payout', 'جاهز للصرف')} · {money(row.eligible_minor)}</Text>
              <Text>{l('Paid to you', 'اتدفع لك')} · {money(row.paid_minor)}</Text>
              <Text>{l('With you', 'معاك من التحصيل')} · {money(row.with_broker_minor)}</Text>
              {row.scheduled_on ? <Text>{l('Scheduled payout', 'ميعاد الصرف')} · {row.scheduled_on}</Text> : null}
              {row.can_collect ? <Button label={l('Submit collection', 'بلغ عن التحصيل')} onPress={() => start('collect', { balanceId: row.id })} /> : null}
            </SectionCard>
          );
        })}
        {!form && q.data?.personal?.length === 0 ? <Text>{l('No commission balances on this deal yet.', 'لسه مفيش عمولات متسجلة للصفقة دي.')}</Text> : null}
        {form ? (
          <SectionCard title={l('Review changes', 'راجع التغيير')}>
            {form.action === 'add_balance' ? <>
              <Chips options={payer} value={form.payer} onChange={(value) => setForm({ ...form, payer: value })} />
              {field('currency', l('Currency code', 'رمز العملة'))}
            </> : null}
            {form.action === 'void_entry' || form.action === 'void_balance' ? field('reason', l('Reason for voiding', 'سبب الإلغاء'))
              : form.action === 'override_rate' ? <>
              {field('rate', l('Earnings rate (%)', 'نسبة نصيب البروكر (%)'), true)}
              {field('reason', l('Reason', 'السبب'))}
            </> : form.action === 'link_developer' ? <Text>{l('Use the agreed developer commission and its recorded receipts for payouts.', 'الصرف هيتحسب على عمولة المطور المتفق عليها والتحصيل المسجل.')}</Text>
              : form.action === 'postpone' ? field('remindOn', l('Follow-up date (YYYY-MM-DD)', 'تاريخ المتابعة (YYYY-MM-DD)'))
              : form.action === 'set_due_date' ? field('dueOn', l('Agreed due date (YYYY-MM-DD)', 'ميعاد التحصيل المتفق عليه (YYYY-MM-DD)'))
              : form.action === 'schedule_payout' ? field('scheduledOn', l('Payout date (YYYY-MM-DD)', 'ميعاد الصرف (YYYY-MM-DD)'))
                : field('amount', l('Amount', 'المبلغ'), true)}
            {error ? <Text accessibilityRole="alert">{error}</Text> : null}
            <Button label={l('Save', 'حفظ')} loading={busy} onPress={save} />
            <Button label={l('Cancel', 'إلغاء')} variant="quiet" disabled={busy} onPress={() => setForm(null)} />
          </SectionCard>
        ) : q.data?.balances.map((row) => {
          const money = (v: string) => `${decimal(v, row.currency)} ${row.currency}`;
          return (
            <SectionCard key={row.id} title={`${payer.find((p) => p.value === row.payer)?.label ?? row.payer} · ${row.currency}`}>
              <Text>{l('Agreed', 'متفق عليه')} · {money(row.agreed_minor)}</Text>
              <Text>{l('Received by office', 'اتحصل في المكتب')} · {money(row.collected_minor)}</Text>
              <Text>{l('With brokers', 'مع الوسطاء')} · {money(row.with_brokers_minor)}</Text>
              <Text>{l('Outstanding', 'المتبقي')} · {money(row.outstanding_minor)}</Text>
              {row.due_on ? <Text>{l('Collection due', 'ميعاد التحصيل')} · {row.due_on}</Text> : null}
              {row.remind_on ? <Text>{l('Follow-up', 'المتابعة')} · {row.remind_on}</Text> : null}
              {q.data?.canConfigure && !row.commission_id && !row.entry_count ? <Button variant="quiet" label={l('Agreed amount wrong? Remove it', 'المبلغ المتفق عليه غلط؟ امسحه')} onPress={() => start('void_balance', { balanceId: row.id })} /> : null}
              {row.commission_id ? (onDeveloperCollections ? <Button variant="secondary" label={l('Open developer collections', 'افتح تحصيل المطورين')} onPress={onDeveloperCollections} /> : null) : <>
                <Button label={l('Record collection', 'سجل التحصيل')} onPress={() => start('collect', { balanceId: row.id })} />
                <Button variant="quiet" label={l('Postpone follow-up', 'أجل المتابعة')} onPress={() => start('postpone', { balanceId: row.id })} />
                <Button variant="quiet" label={l('Set collection due date', 'حدد ميعاد التحصيل')} onPress={() => start('set_due_date', { balanceId: row.id, dueOn: row.due_on ?? '' })} />
              </>}
              {q.data?.pending?.filter((entry) => entry.balance_id === row.id).map((entry) => (
                <Button key={entry.id} variant="secondary" label={`${l('Confirm handover', 'أكد الاستلام')} · ${entry.collector_name} · ${money(entry.remaining_minor)}`}
                  onPress={() => start('confirm', { entryId: entry.id, amount: decimal(entry.remaining_minor, row.currency) })} />
              ))}
              {q.data?.allocations?.filter((allocation) => allocation.balance_id === row.id).map((allocation) => (
                <View key={allocation.broker_id} style={{ gap: spacing.sm }}>
                  <Button variant="secondary" label={`${l('Mark paid', 'سجل الدفع')} · ${allocation.name}${allocation.eligible_minor ? ` · ${money(allocation.eligible_minor)}` : ''}`}
                    disabled={allocation.eligible_minor === '0' || allocation.eligible_minor?.startsWith('-')}
                    onPress={() => start('pay', { balanceId: row.id, brokerId: allocation.broker_id,
                      amount: allocation.eligible_minor ? decimal(allocation.eligible_minor, row.currency) : '' })} />
                  <Button variant="quiet" label={`${l('Schedule payout', 'حدد ميعاد الصرف')} · ${allocation.name}`}
                    onPress={() => start('schedule_payout', { balanceId: row.id, brokerId: allocation.broker_id, scheduledOn: allocation.scheduled_on ?? '' })} />
                  {q.data?.canConfigure && allocation.paid_minor === '0' ? <Button variant="quiet"
                    label={`${allocation.name} · ${allocation.exception_reason ? l('Rate exception', 'استثناء للنسبة') : l('Override earnings rate', 'عدّل نسبة النصيب')}`}
                    onPress={() => start('override_rate', { balanceId: row.id, brokerId: allocation.broker_id,
                      rate: allocation.rate_pct ?? '', reason: allocation.exception_reason ?? '' })} /> : null}
                </View>
              ))}
              {row.external_minor !== '0' ? <Button variant="secondary" label={l('Pay external broker', 'ادفع للوسيط الخارجي')}
                onPress={() => start('pay', { balanceId: row.id })} /> : null}
            </SectionCard>
          );
        })}
        {!form && Boolean(q.data?.entries?.length) ? <Button variant="quiet"
          label={showHistory ? l('Hide recent entries', 'اقفل آخر الحركات') : l('Correct a receipt or payout', 'صحّح تحصيل أو صرف')}
          onPress={() => setShowHistory(!showHistory)} /> : null}
        {!form && showHistory ? q.data?.entries?.map((entry) => {
          const currency = q.data?.balances.find((row) => row.id === entry.balance_id)?.currency;
          if (!currency) return null;
          const type = entry.kind === 'collection' ? l('Receipt', 'تحصيل') : l('Payout', 'صرف');
          return <Button key={entry.id} variant="secondary" label={`${type} · ${decimal(entry.amount_minor, currency)} ${currency} · ${entry.on_date}`}
            onPress={() => start('void_entry', { entryId: entry.id })} />;
        }) : null}
      </View>
    </Sheet>
  );
}

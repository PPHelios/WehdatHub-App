import React, { useRef, useState } from 'react';
import { currencyLabel } from '@wehdathub/shared';
import { dayText } from '../dates';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { DealMoneyData } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang } from '../auth';
import { isSoloAccount } from '../soloAccount';
import { errorText } from '../errors';
import { t } from '../i18n';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { DateField } from './DayPicker';
import { Field } from './Field';
import { MoneyRow, PersonRow } from './MoneyParts';
import { SectionCard, StatusLine } from './SectionCard';
import { Sheet } from './Sheet';
import { ErrorView, Loading } from './StateViews';
import { toastError } from './Toast';

/** The only currencies a commission can be agreed in (the server refuses others). */
export const CURRENCIES = ['EGP', 'USD', 'EUR'] as const;

function digitsOf(currency: string) {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

function decimal(minor: string, currency: string) {
  const digits = digitsOf(currency);
  const sign = minor.startsWith('-') ? '-' : '';
  const raw = (sign ? minor.slice(1) : minor).padStart(digits + 1, '0');
  return sign + (digits ? `${raw.slice(0, -digits)}.${raw.slice(-digits)}` : raw);
}

/** 5000000 (minor) → "50,000 EGP"; piastres only when there are some. */
function money(minor: string, currency: string) {
  const [whole, part] = decimal(minor, currency).split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${part && /[1-9]/.test(part) ? `.${part}` : ''} ${currencyLabel(currency, currentLang())}`;
}

const makeKey = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

type Balance = DealMoneyData['balances'][number];
type Allocation = NonNullable<DealMoneyData['allocations']>[number];
type Start = (action: string, fields?: Record<string, string>) => void;
type Say = (en: string, ar: string) => string;

const payers = (l: Say) => [
  { value: 'client', label: l('Client', 'الليد') }, { value: 'buyer', label: l('Buyer', 'المشتري') },
  { value: 'seller', label: l('Seller', 'البائع') }, { value: 'developer', label: l('Developer', 'المطور') },
  { value: 'other', label: l('Other', 'جهة تانية') },
];

/** What one broker gets from this commission, and the payout actions. */
function BrokerShare({ row, allocation, canConfigure, start, l }: { row: Balance; allocation: Allocation; canConfigure: boolean; start: Start; l: Say }) {
  const { colors } = useTheme();
  const ids = { balanceId: row.id, brokerId: allocation.broker_id };
  const due = allocation.eligible_minor && allocation.eligible_minor !== '0' && !allocation.eligible_minor.startsWith('-');
  return (
    <View style={[styles.broker, { borderColor: colors.border }]}>
      <PersonRow label={allocation.rate_pct ? `${l('Share', 'نسبته')} ${Number(allocation.rate_pct)}%` : l('Broker', 'البروكر')} name={allocation.name} />
      {allocation.earn_minor ? <MoneyRow label={l('His share', 'نصيبه')} value={money(allocation.earn_minor, row.currency)} /> : null}
      {allocation.paid_minor && allocation.paid_minor !== '0' ? <MoneyRow label={l('Paid', 'اتدفع له')} value={money(allocation.paid_minor, row.currency)} tone="ok" /> : null}
      <Button variant="secondary" size="sm" disabled={!due}
        label={due ? `${l('Mark paid', 'سجّل الدفع')} · ${money(allocation.eligible_minor!, row.currency)}` : l('Nothing to pay yet', 'لسه مفيش حاجة تتدفع')}
        onPress={() => start('pay', { ...ids, amount: decimal(allocation.eligible_minor!, row.currency) })} />
      <Button variant="quiet" size="sm" label={l('Set payout date', 'حدد ميعاد الصرف')}
        onPress={() => start('schedule_payout', { ...ids, scheduledOn: allocation.scheduled_on ?? '' })} />
      {canConfigure && allocation.paid_minor === '0' ? <Button variant="quiet" size="sm"
        label={allocation.exception_reason ? l('Special rate', 'نسبة خاصة') : l('Change the rate', 'عدّل النسبة')}
        onPress={() => start('override_rate', { ...ids, rate: allocation.rate_pct ?? '', reason: allocation.exception_reason ?? '' })} /> : null}
    </View>
  );
}

/** One agreed commission (who pays it, in which currency): what is in, what is left, and who gets what. */
function BalanceCard({ row, data, start, onDeveloperCollections, l, solo }: {
  row: Balance; data: DealMoneyData; start: Start; onDeveloperCollections?: () => void; l: Say; solo: boolean;
}) {
  const left = BigInt(row.agreed_minor) - BigInt(row.collected_minor) - BigInt(row.with_brokers_minor || '0');
  const settled = row.outstanding_minor === '0';
  return (
    <SectionCard title={`${l('From', 'من')} ${payers(l).find((p) => p.value === row.payer)?.label ?? row.payer} · ${row.currency}`}
      action={<StatusLine tone={settled ? 'ok' : 'warn'} label={settled ? l('All received', 'اتحصّلت كلها') : l('Still due', 'لسه ماتحصلتش')} />}>
      <MoneyRow label={l('Agreed commission', 'العمولة المتفق عليها')} value={money(row.agreed_minor, row.currency)} />
      <MoneyRow label={solo ? l('Collected', 'اتحصّل') : l('Reached the office', 'وصل الشركة')} value={money(row.collected_minor, row.currency)} tone="ok" />
      {row.with_brokers_minor !== '0' ? <MoneyRow label={l('Still with brokers', 'لسه مع البروكر')} value={money(row.with_brokers_minor, row.currency)} tone="warn" /> : null}
      <MoneyRow label={l('Left to collect', 'الباقي')} value={money(row.outstanding_minor, row.currency)} tone={settled ? 'muted' : 'warn'} />
      {row.due_on ? <MoneyRow label={l('Collection due', 'ميعاد التحصيل')} value={row.due_on} /> : null}
      {row.remind_on ? <MoneyRow label={l('Follow-up', 'ميعاد المتابعة')} value={row.remind_on} /> : null}
      {row.commission_id
        ? (onDeveloperCollections ? <Button label={l('Open developer collections', 'افتح تحصيل المطورين')} onPress={onDeveloperCollections} /> : null)
        : left > 0n ? <>
          <Button label={l('Record collection', 'سجّل التحصيل')} onPress={() => start('collect', { balanceId: row.id, amount: decimal(left.toString(), row.currency) })} />
          <Button variant="quiet" size="sm" label={l('Postpone follow-up', 'أجّل المتابعة')} onPress={() => start('postpone', { balanceId: row.id })} />
          <Button variant="quiet" size="sm" label={l('Set due date', 'حدد ميعاد التحصيل')} onPress={() => start('set_due_date', { balanceId: row.id, dueOn: row.due_on ?? '' })} />
        </> : null}
      {solo ? null : data.pending?.filter((entry) => entry.balance_id === row.id).map((entry) => (
        <Button key={entry.id} variant="secondary" label={`${l('Confirm handover', 'أكد الاستلام')} · ${entry.collector_name} · ${money(entry.remaining_minor, row.currency)}`}
          onPress={() => start('confirm', { entryId: entry.id, amount: decimal(entry.remaining_minor, row.currency) })} />
      ))}
      {solo ? null : data.allocations?.filter((a) => a.balance_id === row.id).map((allocation) => (
        <BrokerShare key={allocation.broker_id} row={row} allocation={allocation} canConfigure={Boolean(data.canConfigure)} start={start} l={l} />
      ))}
      {row.external_minor !== '0' ? <Button variant="secondary" label={l('Pay external broker', 'ادفع للبروكر الخارجي')}
        onPress={() => start('pay', { balanceId: row.id })} /> : null}
      {data.canConfigure && !row.commission_id && !row.entry_count ? <Button variant="quiet" size="sm" label={l('Wrong amount? Remove it', 'المبلغ غلط؟ امسحه')} onPress={() => start('void_balance', { balanceId: row.id })} /> : null}
    </SectionCard>
  );
}

/** While recording a collection: each broker's part of the typed amount, at their rate. */
function SharePreview({ row, amount, allocations, l, solo }: { row?: Balance; amount: string; allocations: Allocation[]; l: Say; solo: boolean }) {
  const typed = Number(amount);
  if (solo || !row || !(typed > 0) || !Number(row.agreed_minor)) return null;
  return <>
    {allocations.filter((a) => a.balance_id === row.id && a.earn_minor).map((a) => (
      <MoneyRow key={a.broker_id} label={`${l('Share of', 'نصيب')} ${a.name} (${Number(a.rate_pct)}%)`}
        value={`${(typed * Number(a.earn_minor) / Number(row.agreed_minor)).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${row.currency}`} />
    ))}
  </>;
}

/** `first` opens the sheet on one step (such as { action: 'set_due_date' }) and closes it once that is saved or cancelled. */
export function DealMoneySheet({ dealRef, onClose, onDeveloperCollections, first }: { dealRef: string; onClose: () => void; onDeveloperCollections?: () => void; first?: Record<string, string> }) {
  const lang = currentLang();
  const solo = isSoloAccount();
  const { colors } = useTheme();
  const l: Say = (en, ar) => lang === 'ar' ? ar : en;
  const qc = useQueryClient();
  const queryKey = ['deal-money', dealRef];
  const q = useQuery({ queryKey, queryFn: () => api.dealMoney(dealRef) });
  const [form, setForm] = useState<Record<string, string> | null>(() => (first ? { idem: makeKey(), ...first } : null));
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const start: Start = (action, fields = {}) => {
    setError('');
    setForm({ action, idem: makeKey(), ...fields });
  };
  const field = (name: string, label: string, decimalPad = false) => (
    <Field label={label} value={form?.[name] ?? ''} keyboardType={decimalPad ? 'decimal-pad' : 'default'} autoCapitalize="none"
      onChangeText={(value) => setForm((prev) => prev ? { ...prev, [name]: value } : prev)} />
  );
  const date = (name: string, label: string, required = false) => (
    <DateField testID={`money-${name}`} lang={lang} label={label} value={form?.[name] ?? ''} required={required}
      onChange={(value) => setForm((prev) => prev ? { ...prev, [name]: value } : prev)} />
  );
  const save = async () => {
    if (!form || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    try {
      await api.dealMoneyCommand(dealRef, form);
      if (!first) setForm(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey }),
        qc.invalidateQueries({ queryKey: ['today'] }),
        qc.invalidateQueries({ queryKey: ['deals'] }),
        qc.invalidateQueries({ queryKey: ['deal-money-summary'] }),
        qc.invalidateQueries({ queryKey: ['cashActivity'] }),
        qc.invalidateQueries({ queryKey: ['commissions'] }),
        qc.invalidateQueries({ queryKey: ['commission-money'] }),
        qc.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
      if (first) onClose();
    } catch (e) {
      setError(toastError(errorText(e, lang)));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  const titles: Record<string, string> = {
    add_balance: l('Add agreed commission', 'ضيف عمولة متفق عليها'), collect: l('Record collection', 'سجّل التحصيل'),
    pay: l('Record payout', 'سجّل الدفع'), confirm: l('Confirm handover', 'أكد الاستلام'), override_rate: l('Change the rate', 'عدّل النسبة'),
    void_entry: l('Void this entry', 'ألغي الحركة دي'), void_balance: l('Remove this commission', 'امسح العمولة دي'),
    postpone: l('Postpone follow-up', 'أجّل المتابعة'), set_due_date: l('Set due date', 'ميعاد التحصيل'),
    schedule_payout: l('Set payout date', 'ميعاد الصرف'), link_developer: l('Developer commission payouts', 'صرف عمولة المطور'),
    receive_all: l('All received', 'اتحصل كله'),
  };
  const rows = q.data?.balances ?? [];
  const canAdd = Boolean(!form && q.data?.canConfigure);
  /** Something agreed is still to come in (developer commissions are collected on their own page). */
  const owed = rows.some((row) => !row.commission_id && row.outstanding_minor !== '0');
  return (
    <Sheet visible onClose={onClose} title={solo ? l('Collections', 'التحصيل') : l('Commission money', 'تحصيل وصرف العمولة')}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        {q.isPending ? <Loading kind="lines" label={l('Loading', 'بنحمّل…')} /> : null}
        {q.isError ? <ErrorView message={errorText(q.error, lang)} retryLabel={l('Retry', 'حاول تاني')} onRetry={() => q.refetch()} /> : null}
        {!form && q.data?.canConfigure ? <Text variant="bodySm" style={{ color: colors.muted }}>{solo ? l('The deal turns Collected by itself once every agreed amount is collected.', 'الصفقة بتبقى «اتحصّلت» لوحدها لما كل المبلغ المتفق عليه يتحصّل.') : l('The deal turns Collected by itself once every agreed amount reaches the office.', 'الصفقة بتبقى «اتحصّلت» لوحدها لما كل المبلغ المتفق عليه يوصل الشركة.')}</Text> : null}
        {!form && q.data?.canConfigure && owed ? <Button testID="money-receive-all" label={titles.receive_all} onPress={() => start('receive_all')} /> : null}
        {!form && q.data?.personal?.map((row) => (
          <SectionCard key={row.id} title={`${l('From', 'من')} ${payers(l).find((p) => p.value === row.payer)?.label ?? row.payer} · ${row.currency}`}>
            <MoneyRow label={l('Your agreed share', 'نصيبك المتفق عليه')} value={money(row.earn_minor, row.currency)} />
            <MoneyRow label={l('Ready to be paid', 'جاهز للصرف')} value={money(row.eligible_minor, row.currency)} tone="warn" />
            <MoneyRow label={l('Paid to you', 'اتدفع لك')} value={money(row.paid_minor, row.currency)} tone="ok" />
            <MoneyRow label={l('Collected, still with you', 'معاك من التحصيل')} value={money(row.with_broker_minor, row.currency)} />
            {row.scheduled_on ? <MoneyRow label={l('Payout date', 'ميعاد الصرف')} value={row.scheduled_on} /> : null}
            {row.can_collect ? <Button label={l('Report a collection', 'سجّل تحصيل')} onPress={() => start('collect', { balanceId: row.id })} /> : null}
          </SectionCard>
        ))}
        {!form && q.data?.teamSummary ? (
          <SectionCard testID="team-deal-summary" title={l('Team deal summary (read-only)', 'ملخص صفقة الفريق (للقراءة فقط)')}
            action={<StatusLine tone={q.data.teamSummary.status === 'paid' ? 'ok' : 'warn'} label={q.data.teamSummary.status === 'paid' ? l('Collected', 'اتحصّلت') : q.data.teamSummary.status === 'signed' ? l('Signed', 'اتمضت') : q.data.teamSummary.status === 'cancelled' ? l('Cancelled', 'اتلغت') : l('Pending', 'لسه')} />}>
            <MoneyRow label={l('Team share', 'نصيب الفريق')} value={`${Number(q.data.teamSummary.team_share || 0).toLocaleString('en-US')} ${currencyLabel('EGP', currentLang())}`} />
            {q.data.teamSummary.unit_code ? <MoneyRow label={l('Unit', 'الوحدة')} value={q.data.teamSummary.unit_code} /> : null}
            {q.data.teamSummary.closed_at ? <MoneyRow label={l('Date', 'التاريخ')} value={dayText(currentLang(), q.data.teamSummary.closed_at)} /> : null}
            {q.data.teamSummary.closing_broker_name ? <PersonRow label={l('Closed by', 'اللي قفل الصفقة')} name={q.data.teamSummary.closing_broker_name} /> : null}
          </SectionCard>
        ) : null}
        {!form && q.data && !rows.length && !q.data.personal?.length && !q.data.teamSummary
          ? <Text style={{ color: colors.muted }}>{l('No commission on this deal yet.', 'لسه مفيش عمولة متسجلة للصفقة دي.')}</Text> : null}
        {form ? (
          <SectionCard title={titles[form.action]}>
            {form.action === 'add_balance' ? <>
              <Text variant="bodySm" style={{ color: colors.muted }}>{l('Who pays', 'مين هيدفع')}</Text>
              <Chips options={payers(l)} value={form.payer} onChange={(payer) => setForm({ ...form, payer })} />
              <Text variant="bodySm" style={{ color: colors.muted }}>{l('Currency', 'العملة')}</Text>
              <Chips testID="money-currency" options={CURRENCIES.map((c) => ({ value: c, label: c }))} value={form.currency}
                onChange={(currency) => setForm({ ...form, currency })} />
            </> : null}
            {form.action === 'void_entry' || form.action === 'void_balance' ? field('reason', l('Reason', 'سبب الإلغاء'))
              : form.action === 'override_rate' ? <>
                {field('rate', l('Broker rate (%)', 'نسبة البروكر (%)'), true)}
                {field('reason', l('Reason', 'السبب'))}
              </> : form.action === 'receive_all' ? <Text>{l('This records everything still due on this deal as received today, and the deal turns Collected.', 'ده هيسجل كل الباقي على الصفقة إنه اتحصل النهارده، والصفقة هتبقى «اتحصّلت».')}</Text>
              : form.action === 'link_developer' ? <Text>{l('Payouts follow the developer commission and its recorded receipts.', 'الصرف هيتحسب على عمولة المطور والتحصيل المسجل.')}</Text>
                : form.action === 'postpone' ? date('remindOn', l('Follow-up date', 'تاريخ المتابعة'), true)
                  : form.action === 'set_due_date' ? date('dueOn', l('Due date', 'ميعاد التحصيل'))
                    : form.action === 'schedule_payout' ? date('scheduledOn', l('Payout date', 'ميعاد الصرف'))
                      : field('amount', l('Amount', 'المبلغ'), true)}
            {form.action === 'set_due_date' && !form.balanceId ? <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, 'cmDueBoth')}</Text> : null}
            {form.action === 'collect'
              ? <SharePreview solo={solo} row={rows.find((r) => r.id === form.balanceId)} amount={form.amount ?? ''} allocations={q.data?.allocations ?? []} l={l} /> : null}
            {error ? <Text accessibilityRole="alert" style={{ color: colors.badInk }}>{error}</Text> : null}
            <Button label={l('Save', 'حفظ')} loading={busy} onPress={save} />
            <Button label={l('Cancel', 'إلغاء')} variant="quiet" disabled={busy} onPress={() => (first ? onClose() : setForm(null))} />
          </SectionCard>
        ) : q.data ? rows.map((row) => (
          <BalanceCard key={row.id} row={row} data={q.data} start={start} onDeveloperCollections={onDeveloperCollections} l={l} solo={solo} />
        )) : null}
        {!solo && !form && q.data?.canConfigure && q.data.developerCommissionId && !rows.some((row) => row.commission_id)
          ? <Button label={l('Enable developer commission payouts', 'اربط عمولة المطور بالصرف')} onPress={() => start('link_developer')} /> : null}
        {canAdd ? <Button variant={rows.length ? 'secondary' : 'primary'} label={titles.add_balance}
          onPress={() => start('add_balance', { currency: 'EGP', payer: 'client' })} /> : null}
        {!form && Boolean(q.data?.entries?.length) ? <Button variant="quiet"
          label={showHistory ? l('Hide recent entries', 'اقفل سجل الحركات') : solo && q.data?.entries?.every((entry) => entry.kind === 'collection') ? l('Correct a receipt', 'صحّح تحصيل') : l('Correct a receipt or payout', 'صحّح تحصيل أو صرف')}
          onPress={() => setShowHistory(!showHistory)} /> : null}
        {!form && showHistory ? q.data?.entries?.map((entry) => {
          const currency = rows.find((row) => row.id === entry.balance_id)?.currency;
          if (!currency) return null;
          const type = entry.kind === 'collection' ? l('Receipt', 'تحصيل') : l('Payout', 'صرف');
          return <Button key={entry.id} variant="secondary" label={`${type} · ${money(entry.amount_minor, currency)} · ${entry.on_date}`}
            onPress={() => start('void_entry', { entryId: entry.id })} />;
        }) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  broker: { gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
});

export { money as formatMinor, decimal as minorDecimal, payers };

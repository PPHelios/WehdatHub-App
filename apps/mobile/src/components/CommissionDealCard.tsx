import React from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import type { CommissionDeal, CommissionView, Lang } from '@wehdathub/shared';
import { t } from '../i18n';
import { spacing } from '../theme';
import { Button } from './Button';
import { amounts, COMMISSION_LABEL } from './CommissionNumbers';
import { waNumber } from './ContactRow';
import { formatMinor, minorDecimal, payers } from './DealMoneySheet';
import { AmountHero, MoneyRow } from './MoneyParts';
import { SectionCard, StatusLine } from './SectionCard';

const isOpen = (p: CommissionDeal['parties'][number]) => p.outstanding_minor !== '0' && !p.outstanding_minor.startsWith('-');

/** What a broker already took is not the client's debt: held by the broker, and what is left beyond it. */
const held = (p: CommissionDeal['parties'][number]) => BigInt(p.with_brokers_minor || '0');
const free = (p: CommissionDeal['parties'][number]) => BigInt(p.outstanding_minor) - held(p);

/** One deal of the money view: who pays and how much is left, then call, record a payment (all, or one side) and the due date. */
export function CommissionDealCard({ deal, view, lang, solo, onMoney, onUnit, onDeveloper }: {
  deal: CommissionDeal; view: CommissionView; lang: Lang; solo: boolean;
  /** Opens the deal's money sheet, on one step when `first` is given. Missing: this person only reads. */
  onMoney?: (ref: string, first?: Record<string, string>) => void;
  onUnit: (code: string) => void;
  onDeveloper: () => void;
}) {
  const ref = `D-${String(deal.ref).padStart(4, '0')}`;
  const names = Object.fromEntries(payers((en, ar) => (lang === 'ar' ? ar : en)).map((p) => [p.value, p.label]));
  const open = deal.parties.filter(isOpen);
  const sides = open.filter((p) => p.balanceId && !p.commissionId);
  const phone = open.some((p) => p.payer !== 'developer' && p.payer !== 'seller' && free(p) > 0n) ? deal.phone : null;
  const unit = open.some((p) => p.payer === 'seller' && free(p) > 0n) ? deal.unit : null;
  return (
    <SectionCard testID={`cm-deal-${deal.ref}`} title={deal.client || '—'} subtitle={[ref, deal.unit].filter(Boolean).join(' · ')}
      action={deal.daysLate ? <StatusLine tone="critical" icon="calendar" label={t(lang, 'cmDaysLate').replace('{n}', String(deal.daysLate))} /> : undefined}>
      <AmountHero label={t(lang, COMMISSION_LABEL[view])} value={amounts(deal.total)} />
      {view === 'payout'
        ? deal.payees.map((p, i) => <MoneyRow key={i} label={p.name || t(lang, 'cmOtherOffice')} value={formatMinor(p.minor, p.currency)} />)
        : deal.parties.map((p, i) => {
          const all = formatMinor(p.agreed_minor, p.currency), left = formatMinor(p.outstanding_minor, p.currency);
          return <React.Fragment key={i}>
            <MoneyRow label={[names[p.payer] ?? p.payer, p.name, isOpen(p) ? '' : t(lang, 'cmAllIn')].filter(Boolean).join(' · ')} tone={isOpen(p) ? 'warn' : 'ok'}
              value={!isOpen(p) || left === all ? all : `${left} / ${all}`} />
            {isOpen(p) && held(p) > 0n ? <MoneyRow label={`${t(lang, 'cmWithBroker')} · ${names[p.payer] ?? p.payer}`} value={formatMinor(p.with_brokers_minor, p.currency)} tone="warn" /> : null}
          </React.Fragment>;
        })}
      {open.length ? <MoneyRow label={t(lang, 'cmDue')} value={deal.dueOn || t(lang, 'cmNotSet')} tone={deal.daysLate ? 'warn' : 'plain'} /> : null}
      {!solo && deal.closer ? <MoneyRow label={t(lang, 'cmClosedBy')} value={deal.closer} /> : null}
      <View style={styles.row}>
        {phone ? <Button testID={`cm-call-${deal.ref}`} size="sm" variant="tonal" icon="phone" label={t(lang, 'call')} onPress={() => { Linking.openURL(`tel:+${waNumber(phone)}`).catch(() => undefined); }} /> : null}
        {phone ? <Button testID={`cm-wa-${deal.ref}`} size="sm" variant="whatsapp" icon="chat" label={t(lang, 'ag_whatsapp')} onPress={() => { Linking.openURL(`https://wa.me/${waNumber(phone)}`).catch(() => undefined); }} /> : null}
        {unit ? <Button size="sm" variant="secondary" icon="owners" label={t(lang, 'cmSellerContact')} onPress={() => onUnit(unit)} /> : null}
        {onMoney && open.some((p) => p.commissionId) ? <Button size="sm" label={t(lang, 'cmDeveloperPay')} onPress={onDeveloper} /> : null}
        {onMoney && view === 'payout' ? <Button testID={`cm-payout-${deal.ref}`} size="sm" label={t(lang, 'cmRecordPayout')} onPress={() => onMoney(ref)} /> : null}
      </View>
      {onMoney && deal.canReceive && view !== 'payout' ? (
        <View style={styles.row}>
          <Button testID={`cm-all-${deal.ref}`} size="sm" icon="check" label={t(lang, sides.length > 1 ? 'cmBothPaid' : 'cmAllReceived')} onPress={() => onMoney(ref, { action: 'receive_all' })} />
          {sides.length > 1 ? sides.filter((p) => free(p) > 0n).map((p) => (
            <Button key={p.balanceId} testID={`cm-only-${p.payer}-${deal.ref}`} size="sm" variant="secondary"
              label={t(lang, 'cmOnlyPaid').replace('{who}', (names[p.payer] ?? p.payer).toLowerCase())}
              onPress={() => onMoney(ref, { action: 'collect', balanceId: p.balanceId!, amount: minorDecimal(free(p).toString(), p.currency) })} />
          )) : null}
          {sides.filter((p) => free(p) <= 0n).map((p) => (
            <Button key={p.balanceId} testID={`cm-handover-${p.payer}-${deal.ref}`} size="sm" variant="secondary"
              label={`${t(lang, 'cmConfirmHandover')} · ${names[p.payer] ?? p.payer}`} onPress={() => onMoney(ref)} />
          ))}
          <Button size="sm" variant="quiet" label={t(lang, 'cmPart')} onPress={() => onMoney(ref)} />
          <Button testID={`cm-due-${deal.ref}`} size="sm" variant="quiet" icon="calendar" label={t(lang, deal.dueOn ? 'cmChangeDue' : 'cmSetDue')} onPress={() => onMoney(ref, { action: 'set_due_date', dueOn: deal.dueOn ?? '' })} />
        </View>
      ) : null}
    </SectionCard>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm } });

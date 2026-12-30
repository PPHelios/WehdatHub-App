import React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { OwnerMove } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { AmountHero, MoneyRow } from '../../components/MoneyParts';
import { Section, SectionGroup } from '../../components/Section';
import { SectionCard } from '../../components/SectionCard';
import { counted, egp, monthText } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { Renewals } from './extras';
import { LinkRow, MonthTrend, Muted, OwnerPage, PendingPayments, ownerOnly, useOwnerNav } from './parts';

const MOVES = [['new', 1], ['upgraded', 1], ['downgraded', -1], ['lost', -1]] as const;

/** This month's money: what came in, what moved the monthly value and by whom, what is left after costs. */
export const OwnerMoneyScreen = ownerOnly(function OwnerMoney() {
  const lang = currentLang();
  const navigate = useOwnerNav();
  const agency = (id: string, name: string) => navigate('OwnerAgency', { id, name });
  const q = useQuery({ queryKey: ['platform', 'money'], queryFn: ({ signal }) => api.platformMoney(signal) });
  // The server sends each move as a positive amount; what went down shows with a minus.
  const signed = (v: number, sign: 1 | -1) => egp(lang, v ? sign * Math.abs(v) : 0);
  return (
    <OwnerPage q={q} testID="owner-money">
      {(d) => (
        <>
          <PendingPayments items={d.pending} lang={lang} page="money" onAgency={agency} />
          <Renewals d={d} lang={lang} onAgency={agency} />
          <SectionCard title={monthText(lang, d.month)}>
            <AmountHero label={odt(lang, 'trendCollected')} value={egp(lang, d.collected)} />
            <MoneyRow label={odt(lang, 'aiCost')} value={egp(lang, d.aiEgp ? -Math.abs(d.aiEgp) : 0)} />
            <MoneyRow label={odt(lang, 'fixedCost')} value={egp(lang, d.fixedEgp ? -Math.abs(d.fixedEgp) : 0)} />
            <MoneyRow label={odt(lang, 'profit')} value={egp(lang, d.profit)} tone={d.profit < 0 ? 'warn' : 'ok'} />
            {d.monthlyProfit === undefined ? null : <MoneyRow label={odt(lang, 'monthlyProfit')} value={egp(lang, d.monthlyProfit)} tone={d.monthlyProfit < 0 ? 'warn' : 'ok'} />}
          </SectionCard>
          <SectionCard title={odt(lang, 'movement')} subtitle={odt(lang, 'estimate')}>
            <MoneyRow label={odt(lang, 'mv_start')} value={egp(lang, d.movement.start)} />
            <SectionGroup>
              {MOVES.map(([id, sign]) => {
                const move: OwnerMove = d.movement[id];
                return (
                  <Section key={id} testID={`move-${id}`} title={labelOf(lang, 'mv', id)} value={`${signed(move.egp, move.egp ? sign : 1)} (${move.items.length})`}>
                    {move.items.length === 0 ? <Muted>{odt(lang, 'none')}</Muted> : null}
                    {move.items.map((a, i) => <LinkRow key={a.id} testID={`move-${id}-${a.id}`} first={i === 0} title={a.name} value={signed(a.egp, sign)} onPress={() => agency(a.id, a.name)} />)}
                  </Section>
                );
              })}
            </SectionGroup>
            <MoneyRow label={odt(lang, 'mv_end')} value={egp(lang, d.movement.end)} />
          </SectionCard>
          <SectionCard title={odt(lang, 'byPlan')}>
            {d.byPlan.length === 0 ? <Muted>{odt(lang, 'none')}</Muted> : null}
            {d.byPlan.map((p, i) => <LinkRow key={p.id} first={i === 0} title={p.name[lang]} detail={counted(lang, p.count, 'agency')} value={egp(lang, p.egp)} />)}
          </SectionCard>
          <SectionCard title={odt(lang, 'costs')}>
            {d.costs.length === 0 ? <Muted>{odt(lang, 'none')}</Muted> : null}
            {d.costs.map((c, i) => (
              <LinkRow key={c.id} testID={`cost-${c.id}`} first={i === 0} title={c.name} onPress={() => agency(c.id, c.name)}
                detail={odt(lang, 'costLine', { a: egp(lang, c.aiEgp), b: egp(lang, c.paidEgp) })} />
            ))}
          </SectionCard>
          <MonthTrend trend={d.trend} lang={lang} />
        </>
      )}
    </OwnerPage>
  );
});

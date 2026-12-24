import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { SectionCard } from '../../components/SectionCard';
import { StatRow } from '../../components/StatRow';
import { dayText } from '../../dates';
import { egp, monthText, num } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { LinkRow, Muted, OwnerPage, ownerOnly, useOwnerNav } from './parts';

/** Sign-ups: how far they get, whether they stay, where they heard of us, and who left. Counts, not percents: the groups are small. */
export const OwnerGrowthScreen = ownerOnly(function OwnerGrowth() {
  const lang = currentLang();
  const navigate = useOwnerNav();
  const q = useQuery({ queryKey: ['platform', 'growth'], queryFn: ({ signal }) => api.platformGrowth(signal) });
  return (
    <OwnerPage q={q} testID="owner-growth">
      {(d) => {
        const top = Math.max(1, ...d.funnel.map((f) => f.n));
        const months = [['m1', 'month1'], ['m2', 'month2'], ['m3', 'month3']] as const;
        return (
          <>
            <SectionCard title={odt(lang, 'funnel')}>
              {d.funnel.map((f) => <StatRow key={f.id} testID={`funnel-${f.id}`} label={labelOf(lang, 'fn', f.id)} value={num(f.n)} pct={(100 * f.n) / top} />)}
            </SectionCard>
            <SectionCard title={odt(lang, 'staying')} subtitle={odt(lang, 'stayingHint')}>
              {d.staying.length === 0 ? <Muted>{odt(lang, 'noData')}</Muted> : null}
              {d.staying.map((s, i) => {
                const reached = months.filter(([k]) => s[k] !== null).map(([k, word]) => `${odt(lang, 'afterMonths', { n: odt(lang, word) })}: ${num(s[k])}`);
                return <LinkRow key={s.month} testID={`staying-${s.month}`} first={i === 0} title={odt(lang, 'stayingSize', { m: monthText(lang, s.month), n: num(s.size) })} detail={reached.join(' · ') || odt(lang, 'noData')} />;
              })}
            </SectionCard>
            <SectionCard title={odt(lang, 'sources')}>
              {d.sources.length === 0 ? <Muted>{odt(lang, 'noData')}</Muted> : null}
              {d.sources.map((s, i) => <LinkRow key={s.id} first={i === 0} title={labelOf(lang, 'so', s.id)} detail={odt(lang, 'sourceLine', { a: num(s.signups), b: num(s.paid) })} />)}
            </SectionCard>
            <SectionCard title={odt(lang, 'lost')}>
              {d.lost.length === 0 ? <Muted>{odt(lang, 'noLost')}</Muted> : null}
              {d.lost.map((a, i) => (
                <LinkRow key={`${a.id}-${a.month}`} testID={`lost-${a.id}`} first={i === 0} title={a.name} onPress={() => navigate('OwnerAgency', { id: a.id, name: a.name })}
                  detail={[odt(lang, 'lostLine', { m: monthText(lang, a.month), e: egp(lang, a.egp) }), a.lastSeen ? odt(lang, 'lastSeen', { d: dayText(lang, a.lastSeen) }) : null].filter(Boolean).join(' · ')} />
              ))}
            </SectionCard>
          </>
        );
      }}
    </OwnerPage>
  );
});

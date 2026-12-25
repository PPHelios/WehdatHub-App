import React from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { KpiTile, SectionCard } from '../../components/SectionCard';
import { rowDate } from '../../dates';
import { TONE, kpiText, num, openTarget, placeOf } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { Approvals, LinkRow, MonthTrend, Muted, OwnerPage, ownerOnly, ownerStyles, useOwnerNav } from './parts';

/** The owner's first page: what waits for a decision, the eight numbers, and a year of money. */
export const OwnerTodayScreen = ownerOnly(function OwnerToday() {
  const lang = currentLang();
  const navigate = useOwnerNav();
  const q = useQuery({ queryKey: ['platform', 'today'], queryFn: ({ signal }) => api.platformToday(signal) });
  return (
    <OwnerPage q={q} testID="owner-today">
      {(d) => (
        <>
          <Approvals lang={lang} />
          <SectionCard testID="owner-needs" title={odt(lang, 'needsYou')}>
            {d.needs.length === 0 ? <Muted>{odt(lang, 'needsNone')}</Muted> : null}
            {d.needs.map((n, i) => (
              <LinkRow key={n.id} testID={`need-${n.id}`} first={i === 0} title={labelOf(lang, 'need', n.id)} value={num(n.count)}
                detail={placeOf(n.target) ? null : odt(lang, 'onWebsite')} onPress={() => openTarget(navigate, n.target)} />
            ))}
          </SectionCard>
          <View style={ownerStyles.tiles}>
            {d.kpis.map((k) => {
              const text = kpiText(k, lang);
              return (
                <KpiTile key={k.id} testID={`kpi-${k.id}`} keepZero label={text.label} value={text.value} hint={text.change ?? undefined} note={text.note ?? undefined}
                  tone={TONE[k.tone].badge} icon={TONE[k.tone].icon} spoken={text.spoken} onPress={() => openTarget(navigate, k.open)} />
              );
            })}
          </View>
          <MonthTrend trend={d.trend} lang={lang} />
          <Muted>{odt(lang, 'updated', { t: rowDate(lang, d.asOf) })}</Muted>
        </>
      )}
    </OwnerPage>
  );
});

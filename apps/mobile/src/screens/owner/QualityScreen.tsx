import React from 'react';
import { Linking } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { Button } from '../../components/Button';
import { SectionCard } from '../../components/SectionCard';
import { StatRow } from '../../components/StatRow';
import { dayText } from '../../dates';
import { counted, num, openTarget } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { LinkRow, Muted, OwnerPage, TrendLine, ownerOnly, shortDay, useOwnerNav } from './parts';

const seconds = (ms: number) => num(Math.round(ms / 100) / 10);

/** How well the app works for people: use, speed, messages that arrive, searches that find something. */
export const OwnerQualityScreen = ownerOnly(function OwnerQuality() {
  const lang = currentLang();
  const navigate = useOwnerNav();
  const q = useQuery({ queryKey: ['platform', 'quality'], queryFn: ({ signal }) => api.platformQuality(signal) });
  const none = <Muted>{odt(lang, 'noData')}</Muted>;
  return (
    <OwnerPage q={q} testID="owner-quality">
      {(d) => (
        <>
          <SectionCard>
            <LinkRow first testID="quality-reports" title={odt(lang, 'openReports')} value={num(d.reports.open)} detail={d.reports.oldestAt ? odt(lang, 'oldest', { d: dayText(lang, d.reports.oldestAt) }) : null}
              onPress={() => openTarget(navigate, { screen: 'problems', filter: 'report' })} />
            {d.crashUrl ? <Button testID="quality-crashes" variant="secondary" label={odt(lang, 'crashes')} onPress={() => Linking.openURL(d.crashUrl as string).catch(() => undefined)} /> : null}
          </SectionCard>
          <SectionCard title={odt(lang, 'peopleTrend')}>
            {d.peopleTrend.length ? (
              <>
                <TrendLine id="people" lang={lang} label={odt(lang, 'team')} points={d.peopleTrend.map((w) => ({ at: shortDay(lang, w.week), v: w.people }))} format={num} />
                <TrendLine id="agencies" lang={lang} label={odt(lang, 'agencies')} points={d.peopleTrend.map((w) => ({ at: shortDay(lang, w.week), v: w.agencies }))} format={num} />
              </>
            ) : none}
          </SectionCard>
          <SectionCard title={odt(lang, 'slow')}>
            {d.slowScreens.length === 0 ? none : null}
            {d.slowScreens.map((s, i) => <LinkRow key={`${s.channel}-${s.screen}`} first={i === 0} title={`${s.screen} (${s.channel})`} detail={odt(lang, 'slowLine', { a: seconds(s.p50), b: seconds(s.p95), n: counted(lang, s.n, 'time') })} />)}
          </SectionCard>
          <SectionCard title={odt(lang, 'delivery')}>
            <StatRow label={odt(lang, 'sent')} value={num(d.notifications.sent)} />
            <StatRow label={odt(lang, 'failed')} value={num(d.notifications.failed)} />
            <StatRow label={odt(lang, 'stuck')} value={num(d.notifications.stuck)} />
          </SectionCard>
          <SectionCard title={odt(lang, 'searches')}>
            <StatRow label={odt(lang, 'searchTotal')} value={num(d.searches.total)} />
            <StatRow label={odt(lang, 'searchZero')} value={num(d.searches.zero)} />
          </SectionCard>
          <SectionCard title={odt(lang, 'features')}>
            {d.features.length === 0 ? none : null}
            {d.features.map((f, i) => <LinkRow key={f.id} first={i === 0} title={labelOf(lang, 'act', f.id)} detail={odt(lang, 'featureLine', { a: counted(lang, f.people, 'person'), b: counted(lang, f.uses, 'time') })} />)}
          </SectionCard>
          <SectionCard title={odt(lang, 'appVersions')}>
            {d.versions.length === 0 ? none : null}
            {d.versions.map((v, i) => <LinkRow key={`${v.platform}-${v.version}`} first={i === 0} title={`${v.platform} ${v.version}`} value={num(v.people)} />)}
          </SectionCard>
        </>
      )}
    </OwnerPage>
  );
});

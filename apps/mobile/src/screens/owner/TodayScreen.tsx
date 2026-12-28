import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { Lang } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { KpiTile, SectionCard } from '../../components/SectionCard';
import { rowDate } from '../../dates';
import { TONE, counted, kpiText, num, openTarget, placeOf } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { useTheme } from '../../theme';
import { Approvals, LinkRow, MonthTrend, Muted, OwnerPage, ownerOnly, ownerStyles, useOwnerNav } from './parts';

const barStyles = StyleSheet.create({ bar: { height: 6, borderRadius: 3 } });

/** The numbers where less is better have no bar: a full one would read as success. */
const LESS: ReadonlySet<string> = new Set(['at_risk', 'people_errors']);

function TargetBar({ share }: { share: number }) {
  const { colors } = useTheme();
  const pct = Math.min(100, Math.round(share * 100));
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }} style={[barStyles.bar, { backgroundColor: colors.border }]}>
      <View style={[barStyles.bar, { width: `${pct}%`, backgroundColor: colors.primary }]} />
    </View>
  );
}

const waited = (lang: Lang, at?: string) => {
  const days = at ? Math.floor((Date.now() - new Date(at).getTime()) / 86400000) : 0;
  return days > 0 ? odt(lang, 'oldestWait', { d: counted(lang, days, 'day') }) : null;
};

/** The owner's first page: what waits for a decision, the eight numbers, and a year of money. */
export const OwnerTodayScreen = ownerOnly(function OwnerToday() {
  const lang = currentLang();
  const navigate = useOwnerNav();
  const q = useQuery({ queryKey: ['platform', 'today'], queryFn: ({ signal }) => api.platformToday(signal) });
  const supportQ = useQuery({ queryKey: ['platform', 'support', 'summary'], queryFn: ({ signal }) => api.platformSupportSummary(signal) });
  return (
    <OwnerPage q={q} testID="owner-today">
      {(d) => (
        <>
          <Approvals lang={lang} />
          <SectionCard testID="owner-support-widget" title={lang === 'en' ? 'Support' : 'الدعم الفني'}>
            <View style={ownerStyles.tiles}>
              <KpiTile testID="support-kpi-unanswered" keepZero label={lang === 'en' ? 'Unanswered' : 'بدون رد'}
                value={String(supportQ.data?.unanswered ?? 0)} tone={(supportQ.data?.unanswered ?? 0) > 0 ? 'warn' : 'ok'}
                onPress={() => navigate('OwnerSupport')} />
              <KpiTile testID="support-kpi-overdue" keepZero label={lang === 'en' ? 'Late (> 4h)' : 'متأخرة (+4س)'}
                value={String(supportQ.data?.overdue ?? 0)} tone={(supportQ.data?.overdue ?? 0) > 0 ? 'critical' : 'ok'}
                onPress={() => navigate('OwnerSupport')} />
            </View>
            {(supportQ.data?.recentOpen ?? []).length === 0 ? (
              <Muted>{lang === 'en' ? 'No open tickets right now.' : 'مفيش تذاكر مفتوحة دلوقتي.'}</Muted>
            ) : (
              (supportQ.data?.recentOpen ?? []).map((t, i) => (
                <LinkRow key={t.id} testID={`support-widget-ticket-${t.id}`} first={i === 0}
                  title={`#${t.id} ${t.subject}`} value={t.overdue ? (lang === 'en' ? 'Late' : 'متأخرة') : ''}
                  detail={t.agencyName || (lang === 'en' ? 'Login' : 'دخول')} onPress={() => navigate('OwnerSupport')} />
              ))
            )}
          </SectionCard>
          <SectionCard testID="owner-needs" title={odt(lang, 'needsYou')}>
            {d.needs.length === 0 ? <Muted>{odt(lang, 'needsNone')}</Muted> : null}
            {d.needs.map((n, i) => (
              <LinkRow key={n.id} testID={`need-${n.id}`} first={i === 0} title={labelOf(lang, 'need', n.id)} value={num(n.count)}
                detail={placeOf(n.target) ? waited(lang, n.oldestAt) : odt(lang, 'onWebsite')} onPress={() => openTarget(navigate, n.target)} />
            ))}
          </SectionCard>
          <View style={ownerStyles.tiles}>
            {d.kpis.map((k) => {
              const text = kpiText(k, lang);
              return (
                <KpiTile key={k.id} testID={`kpi-${k.id}`} keepZero label={text.label} value={text.value} hint={text.change ?? undefined} note={text.note ?? undefined}
                  footer={k.target && k.value !== null && !LESS.has(k.id) ? <TargetBar share={k.value / k.target} /> : undefined}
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

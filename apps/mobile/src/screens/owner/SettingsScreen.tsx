import React, { useState } from 'react';
import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { OWNER_KPIS, parseMoney, type Lang, type OwnerKpiId, type OwnerSettings, type OwnerTargets, type OwnerWhatsAppUsage } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { AppText as Text } from '../../components/AppText';
import { BusySwitch } from '../../components/BusySwitch';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { OwnerAlertsBox } from '../../components/OwnerAlertsBox';
import { SectionCard } from '../../components/SectionCard';
import { toast } from '../../components/Toast';
import { errorText } from '../../errors';
import { t } from '../../i18n';
import { PCT_TARGETS } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { useTheme } from '../../theme';
import { ServiceCard } from './extras';
import { Muted, OwnerPage, ownerOnly, ownerStyles, refreshPlatform } from './parts';

/** Numbers where less is better: their target is a ceiling. */
const AT_MOST: ReadonlySet<OwnerKpiId> = new Set(['at_risk', 'people_errors']);
const shown = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));

const targetName = (lang: Lang, id: OwnerKpiId) => {
  const label = labelOf(lang, 'kpi', id) + (PCT_TARGETS.has(id) ? ' %' : '');
  return AT_MOST.has(id) ? odt(lang, 'targetMax', { l: label }) : label;
};

function Targets({ targets, lang, save }: { targets: OwnerTargets; lang: Lang; save: (work: () => Promise<unknown>) => Promise<void> }) {
  // Only what was typed is kept here, so a target changed elsewhere still shows after a refresh.
  const [typed, setTyped] = useState<Partial<Record<OwnerKpiId, string>>>({});
  const [bad, setBad] = useState<OwnerKpiId | null>(null);
  const submit = async () => {
    const body: OwnerTargets = {};
    for (const id of OWNER_KPIS) {
      const text = typed[id]?.trim();
      if (text === undefined || text === shown(targets[id])) continue;
      const v = text === '' ? null : parseMoney(text.replace(/%$/, ''));
      if (text !== '' && (v === null || (PCT_TARGETS.has(id) && v > 100))) {
        setBad(id);
        toast(odt(lang, 'targetBad', { l: labelOf(lang, 'kpi', id) }), true);
        return;
      }
      body[id] = v;
    }
    setBad(null);
    if (Object.keys(body).length === 0) { toast(odt(lang, 'saved')); return; }
    await save(async () => { await api.platformTargets(body); });
  };
  return (
    <SectionCard testID="owner-targets" title={odt(lang, 'targets')} subtitle={odt(lang, 'targetsHint')}>
      {OWNER_KPIS.map((id) => (
        <Field key={id} testID={`target-${id}`} label={targetName(lang, id)} value={typed[id] ?? shown(targets[id])} onChangeText={(v) => { setTyped((s) => ({ ...s, [id]: v })); if (bad === id) setBad(null); }}
          keyboardType="numeric" placeholder={odt(lang, 'noTarget')} invalid={bad === id} />
      ))}
      <Button testID="targets-save" label={odt(lang, 'saveTargets')} onPress={submit} />
    </SectionCard>
  );
}

function nextMonthReset(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
}

function WhatsAppUsageCard({
  wa,
  lang,
  toggle,
}: {
  wa: OwnerWhatsAppUsage;
  lang: Lang;
  toggle: (id: string, label: string, value: boolean, set: (on: boolean) => Promise<unknown>) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const other = Math.max(0, wa.total - wa.loginCodes - wa.signupCodes - wa.welcomeMsgs);
  const stopped = !wa.allowOverCap && wa.total >= wa.authCap;
  const reset = nextMonthReset(wa.month);
  const statusText = wa.total >= wa.warnAt
    ? stopped
      ? odt(lang, 'waStopped')
      : wa.allowOverCap && wa.total >= wa.authCap
        ? odt(lang, 'waPastFree')
        : odt(lang, 'waNearLimit')
    : null;
  return (
    <SectionCard testID="owner-whatsapp" title={odt(lang, 'waTitle')}>
      {toggle('wa-enabled', odt(lang, 'waSwitch'), wa.enabled, (on) => api.platformWhatsappAuth({ enabled: on }))}
      {toggle('wa-over-cap', odt(lang, 'waOverCap', { cap: wa.authCap }), wa.allowOverCap, (on) => api.platformWhatsappAuth({ allowOverCap: on }))}
      <Text variant="body" style={{ color: colors.text }}>
        {odt(lang, 'waUsed', { used: wa.total, free: wa.free })}
      </Text>
      <Muted>
        {odt(lang, 'waBreakdown', { login: wa.loginCodes, signup: wa.signupCodes, welcome: wa.welcomeMsgs, other })}
      </Muted>
      <Muted>
        {wa.allowOverCap
          ? odt(lang, 'waResetOver', { date: reset })
          : odt(lang, 'waResetCap', { authCap: wa.authCap, totalCap: wa.totalCap, date: reset })}
      </Muted>
      {statusText ? (
        <Text variant="body" style={{ color: stopped ? colors.danger : colors.warn }}>
          {statusText}
        </Text>
      ) : null}
    </SectionCard>
  );
}

/** What the owner decides for the whole app: who can sign up, how payments are read, the targets behind the colours, and which alerts arrive. */
export const OwnerSettingsScreen = ownerOnly(function OwnerSettingsPage() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['platform', 'settings'], queryFn: ({ signal }) => api.platformSettings(signal) });
  const save = async (work: () => Promise<unknown>) => {
    try { await work(); await refreshPlatform(qc, 'settings'); toast(odt(lang, 'saved')); } catch (e) { toast(errorText(e, lang), true); }
  };
  const toggle = (id: string, label: string, value: boolean, set: (on: boolean) => Promise<unknown>) => (
    <View key={id} style={ownerStyles.between}>
      <Text variant="body" style={[ownerStyles.grow, { color: colors.text }]}>{label}</Text>
      <BusySwitch testID={`setting-${id}`} accessibilityLabel={label} value={value} onValueChange={(on) => save(() => set(on))} />
    </View>
  );
  return (
    <OwnerPage<OwnerSettings> q={q} testID="owner-settings">
      {(d) => {
        const pay = d.paymentChannels;
        return (
          <>
            <SectionCard title={odt(lang, 'signupAndPay')}>
              {toggle('signup', t(lang, 'mrSignupOpen'), d.signupOpen, (on) => api.platformSignup(on))}
              {pay ? toggle('sms', t(lang, 'mrBankSms'), pay.sms, (on) => api.platformPaymentChannels({ ...pay, sms: on })) : <Muted>{odt(lang, 'noData')}</Muted>}
              {pay ? toggle('telegram', t(lang, 'mrTgApproval'), pay.telegram, (on) => api.platformPaymentChannels({ ...pay, telegram: on })) : null}
            </SectionCard>
            {d.whatsapp ? <WhatsAppUsageCard wa={d.whatsapp} lang={lang} toggle={toggle} /> : null}
            <Targets targets={d.targets} lang={lang} save={save} />
            <ServiceCard lang={lang} />
            <OwnerAlertsBox />
          </>
        );
      }}
    </OwnerPage>
  );
});

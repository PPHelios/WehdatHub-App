import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LEAVE_REASONS, type Lang, type LeaveReason, type OwnerAgencyInsight, type OwnerMoney, type OwnerService } from '@wehdathub/shared';
import { api } from '../../api';
import { BusySwitch } from '../../components/BusySwitch';
import { Button } from '../../components/Button';
import { Chips } from '../../components/Chips';
import { Field } from '../../components/Field';
import { SectionCard } from '../../components/SectionCard';
import { toast } from '../../components/Toast';
import { useConfirmAction } from '../../components/ConfirmAction';
import { API_BASE_URL, APP_VERSION } from '../../config';
import { dayText, rowDate } from '../../dates';
import { errorText } from '../../errors';
import { egp, planName } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { LinkRow, Muted, ownerStyles, paymentWhat, refreshPlatform } from './parts';

/** What the website's agency page does beyond plans and credits: undo, refunds, extensions, locks, a message and support. */
export function AgencyExtras({ a, lang }: { a: OwnerAgencyInsight; lang: Lang }) {
  const qc = useQueryClient();
  const { confirm, sheet } = useConfirmAction();
  const [title, setTitle] = useState('');
  const [phones, setPhones] = useState<Record<string, string>>({});
  const run = async (work: () => Promise<unknown>) => {
    try { await work(); toast(odt(lang, 'saved')); await refreshPlatform(qc, 'agency'); } catch (e) { toast(errorText(e, lang), true); }
  };
  const ask = (question: string, label: string, work: () => Promise<unknown>) => confirm({
    title: question, body: '', label, identity: true,
    run: async () => { await work(); await refreshPlatform(qc, 'agency'); },
  });
  const act = (path: string, body: Record<string, unknown> = {}) => api.platformAgencyDo(a.id, path, body);
  const toggle = (id: 'price-lock' | 'founding', label: string, value: boolean) => (
    <View style={ownerStyles.between}>
      <Muted>{label}</Muted>
      <BusySwitch testID={`agency-${id}`} accessibilityLabel={label} value={value} onValueChange={(on) => run(() => act(id, id === 'founding' ? { on } : { on }))} />
    </View>
  );
  const refundable = a.payments.filter((p) => p.status === 'confirmed' && !p.gift);
  return (
    <SectionCard testID="agency-extras" title={odt(lang, 'msgManagers')}>
      <Field testID="agency-message" label={odt(lang, 'msgTitle')} value={title} onChangeText={setTitle} />
      <Button testID="agency-message-send" variant="secondary" label={odt(lang, 'msgManagers')} disabled={!title.trim()}
        onPress={() => ask(odt(lang, 'msgAsk', { t: title.trim() }), odt(lang, 'msgManagers'), async () => { await act('message', { title: title.trim() }); setTitle(''); })} />
      {a.undoId ? <Button testID="agency-undo" variant="secondary" label={odt(lang, 'undoPay')} onPress={() => ask(odt(lang, 'undoAsk'), odt(lang, 'undoPay'), () => api.platformPaymentDo(a.undoId!, 'undo'))} /> : null}
      {refundable.slice(0, 3).map((p) => (
        <Button key={p.id} testID={`agency-refund-${p.id}`} size="sm" variant="quiet" label={`${odt(lang, 'refundPay')}: ${paymentWhat(lang, p)} · ${egp(lang, p.amountEgp)} · ${dayText(lang, p.at)}`}
          onPress={() => ask(odt(lang, 'refundAsk', { n: egp(lang, p.amountEgp) }), odt(lang, 'refundPay'), () => api.platformPaymentDo(p.id, 'refund'))} />
      ))}
      {a.source === 'trial' ? <Button testID="agency-trial-more" variant="secondary" label={odt(lang, 'trialMore')} onPress={() => run(() => act('extend-trial', { days: 7 }))} /> : null}
      {a.reasons.some((r) => r.id === 'lapsed') ? <Button testID="agency-grace-more" variant="secondary" label={odt(lang, 'graceMore')} onPress={() => run(() => act('extend-grace', { days: 7 }))} /> : null}
      {a.founding === undefined ? null : <>{toggle('price-lock', odt(lang, 'priceLock'), Boolean(a.priceLocked))}{toggle('founding', odt(lang, 'founding'), a.founding)}</>}
      <Muted>{odt(lang, 'leaveWhy')}</Muted>
      <Chips<LeaveReason | ''> soft value={a.leaveReason ?? ''} onChange={(r) => run(() => act('leave-reason', { reason: r === a.leaveReason ? null : r }))}
        options={LEAVE_REASONS.map((r) => ({ value: r, label: labelOf(lang, 'why', r) }))} />
      {a.people.map((p) => (
        <View key={p.id} style={ownerStyles.gap}>
          <LinkRow first title={p.name} />
          <Button testID={`person-signout-${p.id}`} size="sm" variant="quiet" label={odt(lang, 'signOutAll')}
            onPress={() => ask(odt(lang, 'signOutAsk', { a: p.name }), odt(lang, 'signOutAll'), () => act(`people/${p.id}/sign-out`))} />
          <Field testID={`person-phone-${p.id}`} label={odt(lang, 'changePhone')} value={phones[p.id] ?? ''} onChangeText={(v) => setPhones((s) => ({ ...s, [p.id]: v }))} keyboardType="phone-pad" />
          {phones[p.id]?.trim() ? <Button testID={`person-phone-save-${p.id}`} size="sm" label={odt(lang, 'changePhone')}
            onPress={() => ask(odt(lang, 'phoneAsk', { a: p.name, n: phones[p.id]!.trim() }), odt(lang, 'changePhone'), () => act(`people/${p.id}/phone`, { phone: phones[p.id]!.trim() }))} /> : null}
        </View>
      ))}
      {sheet}
    </SectionCard>
  );
}

/** Renewals on the way, payment requests that ran out, and the way to the prices (edited on the website). */
export function Renewals({ d, lang, onAgency }: { d: OwnerMoney; lang: Lang; onAgency: (id: string, name: string) => void }) {
  const qc = useQueryClient();
  const reopen = async (id: string) => {
    try { await api.platformPaymentDo(id, 'reopen'); toast(odt(lang, 'saved')); await refreshPlatform(qc, 'money'); } catch (e) { toast(errorText(e, lang), true); }
  };
  return (
    <>
      {d.renewals?.length ? (
        <SectionCard testID="owner-renewals" title={odt(lang, 'renewals')}>
          {d.renewals.map((r, i) => <LinkRow key={r.id} first={i === 0} title={r.name} detail={`${planName(lang, r.plan)} · ${dayText(lang, r.until)}`} value={egp(lang, r.egp)} onPress={() => onAgency(r.id, r.name)} />)}
        </SectionCard>
      ) : null}
      {d.expired?.length ? (
        <SectionCard testID="owner-expired" title={odt(lang, 'expiredPays')}>
          {d.expired.map((p) => (
            <View key={p.id} style={ownerStyles.gap}>
              <LinkRow first title={p.agencyName} value={egp(lang, p.amountEgp)} onPress={() => onAgency(p.agencyId, p.agencyName)} />
              <Button testID={`reopen-${p.id}`} size="sm" variant="secondary" label={odt(lang, 'reopenPay')} onPress={() => reopen(p.id)} />
            </View>
          ))}
        </SectionCard>
      ) : null}
      <SectionCard>
        <LinkRow first testID="owner-plans-web" title={odt(lang, 'plansWeb')} detail={odt(lang, 'onWeb')} onPress={() => Linking.openURL(`${API_BASE_URL}/app/owner?tab=more&section=plans`).catch(() => undefined)} />
      </SectionCard>
    </>
  );
}

function isNewerVersion(typed: string, current: string): boolean {
  const a = typed.trim().split('.').map(Number);
  const b = current.trim().split('.').map(Number);
  if (a.length < 2 || a.some((n) => !Number.isFinite(n))) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

function ServiceForm({ s, lang }: { s: OwnerService; lang: Lang }) {
  const qc = useQueryClient();
  const { confirm, sheet } = useConfirmAction();
  const [maintenance, setMaintenance] = useState(s.maintenance);
  const [message, setMessage] = useState(s.message);
  const [min, setMin] = useState(s.minAppVersion === '0.0.0' ? '' : s.minAppVersion);
  const b = s.backup;
  const newerMin = Boolean(min.trim()) && isNewerVersion(min, APP_VERSION);
  const backupText = !b.setUp ? odt(lang, 'backupNone') : !b.ok ? odt(lang, 'backupError') : !b.at ? odt(lang, 'backupNone') : `${rowDate(lang, b.at)} ${b.stale ? odt(lang, 'backupOld') : ''}`;
  return (
    <SectionCard testID="owner-service" title={odt(lang, 'service')}>
      <View style={ownerStyles.between}>
        <Muted>{odt(lang, 'maintenance')}</Muted>
        <BusySwitch testID="service-maintenance" accessibilityLabel={odt(lang, 'maintenance')} value={maintenance} onValueChange={async (on) => setMaintenance(on)} />
      </View>
      <Field testID="service-message" label={odt(lang, 'maintenanceMsg')} value={message} onChangeText={setMessage} />
      <Field testID="service-version" label={odt(lang, 'minVersion')} value={min} onChangeText={setMin} placeholder="1.0.0" />
      <Button testID="service-save" label={odt(lang, 'saveService')} onPress={() => confirm({
        title: odt(lang, 'serviceAsk'), body: newerMin ? odt(lang, 'minVersionWarn', { v: APP_VERSION }) : '', label: odt(lang, 'saveService'), identity: true,
        run: async () => { await api.platformSaveService({ maintenance, message, minAppVersion: min.trim() }); await qc.invalidateQueries({ queryKey: ['platform', 'service'] }); },
      })} />
      <LinkRow first title={odt(lang, 'lastBackup')} value={backupText} />
      {sheet}
    </SectionCard>
  );
}

export function ServiceCard({ lang }: { lang: Lang }) {
  const q = useQuery({ queryKey: ['platform', 'service'], queryFn: ({ signal }) => api.platformService(signal) });
  return q.data ? <ServiceForm s={q.data} lang={lang} /> : null;
}

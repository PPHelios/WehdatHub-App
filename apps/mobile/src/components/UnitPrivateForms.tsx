import React, { useState } from 'react';
import { dayText } from '../dates';
import { Linking } from 'react-native';
import { AppText as Text } from './AppText';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, latinDigits } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { sx } from '../sharedStyles';
import { useTheme } from '../theme';
import { Button } from './Button';
import { DateField } from './DayPicker';
import { Field } from './Field';
import { Section } from './Section';
import { ErrorView } from './StateViews';
import { toastError } from './Toast';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';

/** Lease of a rented unit (the server says whether the unit is for rent) and the agency-only details. The server checks who may change them. */
export function UnitPrivateForms({ code, prefill, leaseOnly = false, noLease = false }: { code: string; noLease?: boolean; leaseOnly?: boolean; prefill?: { tenantName?: string; startDate?: string; rent?: string; dealId?: string } }) {
  const lang = currentLang();
  const { colors } = useTheme();
  const queries = useQueryClient();
  const lease = useQuery({ queryKey: ['unit', code, 'lease'], queryFn: () => api.unitLease(code), retry: false, enabled: !noLease });
  const [f, setF] = useState({ startDate: prefill?.startDate ?? '', months: '12', rent: prefill?.rent ?? '', increasePct: '', tenantName: prefill?.tenantName ?? '', tenantPhone: '' });
  const contacts = useQuery({ queryKey: ['unit', code, 'lease-contacts'], queryFn: () => api.unitLeaseContacts(code), enabled: Boolean(lease.data?.lease), retry: false });
  const [seen, setSeen] = useState<unknown>(null);
  const [extra, setExtra] = useState('12');
  const [priv, setPriv] = useState({ pin: '', unitNo: '', address: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  // What is saved, so the form starts filled: saving only one field must not erase the others.
  const entry = useAuth((s) => s.broker?.role === 'data_entry');
  const saved = useQuery({ queryKey: ['unit', code, 'private'], queryFn: () => api.unitPrivate(code), enabled: !leaseOnly, retry: false });
  const [privLoaded, setPrivLoaded] = useState(false);
  if (saved.data && !privLoaded) {
    setPrivLoaded(true);
    setPriv(saved.data);
  }
  // Refill whenever the server's copy changes (after a save or an extend), never from the copy already shown.
  if (lease.data && lease.data !== seen) {
    setSeen(lease.data);
    const l = lease.data.lease;
    if (l && !prefill) setF({ startDate: l.startDate, months: String(l.months), rent: l.rent === null ? '' : String(l.rent), increasePct: l.increasePct === null ? '' : String(l.increasePct), tenantName: l.tenantName ?? '', tenantPhone: l.tenantPhone ?? '' });
  }
  const run = async (fn: () => Promise<unknown>, bad: string) => {
    setMsg(null);
    setFailed(false);
    try {
      await fn();
      setMsg(t(lang, 'savedOk'));
      await Promise.all([
        queries.invalidateQueries({ queryKey: ['unit', code] }),
        queries.invalidateQueries({ queryKey: ['leases'] }),
        queries.invalidateQueries({ queryKey: ['today'] }),
        queries.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);
    } catch (e) {
      setMsg(toastError(e instanceof ApiClientError && e.code === 'need_phone' ? t(lang, 'leaseNeedPhone') : e instanceof ApiClientError && e.status === 422 ? bad : errorText(e, lang)));
      setFailed(true);
    }
  };
  return (
    <>
      {lease.isError && !lease.data && !(lease.error instanceof ApiClientError && lease.error.status === 403) ? <ErrorView message={errorText(lease.error, lang)} retryLabel={t(lang, 'retry')} onRetry={() => { lease.refetch(); }} /> : null}
      {lease.data?.rent && (lease.data.lease || (!leaseOnly && lease.data.canWrite !== false)) || prefill?.dealId ? (
        <Section testID="sec-lease" title={t(lang, 'leaseTitle')}>
          <DateField testID="lease-start" lang={lang} label={t(lang, 'leaseStart')} value={f.startDate} onChange={(v) => setF({ ...f, startDate: v })} />
          <Field label={t(lang, 'leaseMonths')} value={f.months} onChangeText={(v) => setF({ ...f, months: v })} keyboardType="number-pad" />
          <Field label={t(lang, 'leaseRent')} value={f.rent} onChangeText={(v) => setF({ ...f, rent: v })} keyboardType="number-pad" />
          <Field label={t(lang, 'leaseIncrease')} value={f.increasePct} onChangeText={(v) => setF({ ...f, increasePct: v })} keyboardType="decimal-pad" />
          <Field label={t(lang, 'leaseTenant')} value={f.tenantName} onChangeText={(v) => setF({ ...f, tenantName: v })} />
          <Field testID="lease-tenant-phone" label={t(lang, 'leaseTenantPhone')} value={f.tenantPhone} onChangeText={(v) => setF({ ...f, tenantPhone: v })} keyboardType="phone-pad" />
          <Text style={{ color: colors.muted }}>{t(lang, 'leaseAutoHint')}</Text>
          {lease.data?.canWrite !== false ? <Button testID="lease-save" label={t(lang, 'save')} onPress={() => run(() => api.saveUnitLease(code, { ...f, ...(prefill?.dealId ? { dealId: prefill.dealId } : {}) }), t(lang, 'leaseBad'))} /> : null}
          {lease.data?.lease ? (
            <>
              {contacts.data?.tenant ? <Button testID="lease-wa-tenant" variant="whatsapp" label={`${t(lang, 'leaseWaTenant')}${contacts.data.tenant.name ? ` · ${contacts.data.tenant.name}` : ''}`} onPress={() => { Linking.openURL(`https://wa.me/${contacts.data!.tenant!.phone}`).catch(() => undefined); }} /> : null}
              {contacts.data?.owner ? <Button testID="lease-wa-owner" variant="whatsapp" label={`${t(lang, 'leaseWaOwner')}${contacts.data.owner.name ? ` · ${contacts.data.owner.name}` : ''}`} onPress={() => { Linking.openURL(`https://wa.me/${contacts.data!.owner!.phone}`).catch(() => undefined); }} /> : null}
              {lease.data.lease.done ? (
                <Text style={{ color: colors.accentText }}>✅ {t(lang, 'leaseHandled')}</Text>
              ) : lease.data.canWrite === false ? null : (
                (['leaving', 'relist'] as const).map((k) => <Button key={k} testID={`lease-done-${k}`} variant="secondary" icon="check" label={t(lang, k === 'leaving' ? 'leaseLeaving' : 'leaseRelist')} onPress={() => run(() => api.unitLeaseDone(code, k), t(lang, 'leaseBad'))} />)
              )}
            </>
          ) : null}
          {lease.data?.lease?.dealCancelled ? <Text testID="lease-cancelled" style={{ color: colors.danger }}>{t(lang, 'leaseDealCancelled')}</Text> : null}
          {lease.data?.lease?.end && lease.data.lease.canManage !== false ? <>
            <Field testID="lease-extend-months" label={t(lang, 'leaseActionAddMonths')} value={extra} onChangeText={setExtra} keyboardType="number-pad" />
            <Button testID="lease-extend-save" variant="secondary" label={t(lang, 'leaseActionExtend')} onPress={() => run(() => api.extendLease(code, lease.data!.lease!.end!, Number(latinDigits(extra))), t(lang, 'leaseBad'))} />
          </> : null}
          {lease.data?.lease?.history?.length ? <>
            <Text weight="bold">{t(lang, 'leaseHistory')}</Text>
            {lease.data.lease.history.map((h) => <Text key={`${h.startDate}-${h.months}`} style={{ color: colors.muted }}>{[dayText(lang, h.startDate), `${h.months} ${t(lang, 'leaseMonthsShort')}`, h.tenantName, h.rent?.toLocaleString('en-US')].filter(Boolean).join(' · ')}</Text>)}
          </> : null}
          {lease.data?.lease && !entry && lease.data.canWrite !== false ? <Button variant="secondary" label={t(lang, 'leaseRemove')} onPress={() => setAsk({ title: t(lang, 'leaseRemoveAsk'), actions: [{ label: t(lang, 'leaseRemove'), variant: 'danger', onPress: () => { run(() => api.saveUnitLease(code, { remove: true }), t(lang, 'leaseBad')).catch(() => {}); } }] })} /> : null}
        </Section>
      ) : null}
      {!leaseOnly ? <Section testID="sec-private" title={t(lang, 'privateTitle')}>
        <Field label={t(lang, 'privPin')} value={priv.pin} onChangeText={(v) => setPriv({ ...priv, pin: v })} autoCapitalize="none" />
        <Field label={t(lang, 'privUnitNo')} value={priv.unitNo} onChangeText={(v) => setPriv({ ...priv, unitNo: v })} />
        <Field label={t(lang, 'privAddress')} value={priv.address} onChangeText={(v) => setPriv({ ...priv, address: v })} />
        <Button testID="private-save" label={t(lang, 'save')} disabled={saved.isPending} onPress={() => run(() => api.saveUnitPrivate(code, priv), t(lang, 'privBad'))} />
      </Section> : null}
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="lease-remove-sheet" />
      {msg ? <Text testID="unit-private-message" accessibilityRole={failed ? 'alert' : undefined} style={[{ color: failed ? colors.danger : colors.accentText }, sx.padding12]}>{msg}</Text> : null}
    </>
  );
}

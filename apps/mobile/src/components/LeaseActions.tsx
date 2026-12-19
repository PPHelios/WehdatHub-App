import React, { useState } from 'react';
import { Linking, ScrollView } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, latinDigits, normalizePhoneDigits, type LeaseRow } from '@wehdathub/shared';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { t } from '../i18n';
import { errorText } from '../errors';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Field } from './Field';
import { LeaseOpportunity } from './LeaseOpportunity';
import { Sheet } from './Sheet';
import { toast } from './Toast';

export type LeaseAction = 'tenant' | 'owner' | 'manage';

// Use the original start day so a February end doesn't shift a 31st renewal.
export function extendedEnd(lease: LeaseRow, extra: number) {
  if (!lease.startDate || !lease.months || !Number.isInteger(extra) || extra < 1 || lease.months + extra > 120) return null;
  const [year, month, day] = lease.startDate.split('-').map(Number);
  const target = month - 1 + lease.months + extra;
  const last = new Date(Date.UTC(year, target + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, target, Math.min(day, last))).toISOString().slice(0, 10);
}

export function LeaseActions({ lease, mode, onClose, openUnit }: {
  lease: LeaseRow; mode: LeaseAction; onClose: () => void; openUnit: () => void;
}) {
  const { colors } = useTheme();
  const lang = currentLang();
  const queries = useQueryClient();
  // Data entry follows up on the lease; it has no access to leads.
  const role = useAuth((s) => s.broker?.role);
  const entry = role === 'data_entry';
  // Only these roles can hand a lead to someone else.
  const assigns = ['owner', 'manager', 'admin', 'team_lead'].includes(role ?? '');
  const [step, setStep] = useState<'menu' | 'extend' | 'dismiss' | 'lead' | 'note'>('menu');
  const [months, setMonths] = useState('12');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const party = mode === 'manage' ? undefined : mode;
  const contactQuery = useQuery({
    queryKey: ['unit', lease.code, 'lease-contact', party],
    queryFn: () => api.unitLeaseContacts(lease.code, party),
    enabled: !!party, retry: false, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const contact = party ? contactQuery.data?.[party] : null;
  const phone = normalizePhoneDigits(contact?.phone);
  const caption = mode === 'tenant' ? (t(lang, 'leaseActionTenant')) : mode === 'owner' ? (t(lang, 'leaseActionOwner')) : (t(lang, 'leaseActionManage'));
  const extra = Number(latinDigits(months));
  const next = extendedEnd(lease, extra);
  const save = async () => {
    setSaving(true);
    setError('');
    try {
      if (step === 'note') await api.addLeaseNote(lease.code, note.trim());
      else if (step === 'dismiss') await api.dismissLease(lease.code, lease.end, note.trim());
      else await api.extendLease(lease.code, lease.end, extra);
      await Promise.all([['leases'], ['today'], ['dashboard'], ['unit', lease.code], ['deals']].map(queryKey => queries.invalidateQueries({ queryKey })));
      onClose();
      toast(step === 'note' ? t(lang, 'savedOk') : step === 'dismiss' ? (t(lang, 'leaseActionDismissed')) : (t(lang, 'leaseActionExtended')));
    } catch (e) {
      setError(e instanceof ApiClientError && e.code === 'stale' ? (t(lang, 'leaseActionStale')) : errorText(e, lang));
    } finally {
      setSaving(false);
    }
  };
  const open = async (url: string) => {
    try { await Linking.openURL(url); } catch { setError(t(lang, 'leaseActionAppError')); }
  };
  return <Sheet visible title={`${caption} · ${lease.code}`} onClose={() => { if (!saving) onClose(); }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
      {party && step !== 'note' ? contactQuery.isPending ? <Text>{t(lang, 'loading')}</Text> : contactQuery.isError ? <>
        <Text style={{ color: colors.danger }}>{errorText(contactQuery.error, lang)}</Text>
        <Button home label={t(lang, 'retry')} onPress={() => contactQuery.refetch()} />
      </> : step === 'lead' ? <LeaseOpportunity code={lease.code} party={party} contact={contact ?? null} onClose={onClose} /> : <>
        {contact?.name ? <Text weight="bold">{contact.name}</Text> : null}
        {phone ? <>
          <Button home testID="lease-call" icon="phone" label={t(lang, 'call')} onPress={() => open(`tel:+${phone}`)} />
          <Button home variant="secondary" label={t(lang, 'ag_whatsapp')} onPress={() => open(`https://wa.me/${phone}`)} />
        </> : <Text style={{ color: colors.muted }}>{t(lang, 'leaseActionUnavailable')}</Text>}
        {lease.canManage ? <Button home variant="secondary" testID="lease-note-open" label={t(lang, 'leaseNote')} onPress={() => setStep('note')} /> : null}
        {entry || !contact ? null : <Button home variant="secondary" testID="lease-lead" label={t(lang, assigns ? 'leaseActionFollowUp' : 'leaseActionAddLead')} onPress={() => setStep('lead')} />}
        {contactQuery.data?.notes?.slice(0, 3).map((x) => <Text key={x.at} style={{ color: colors.muted }}>{x.by ? `${x.by}: ` : ''}{x.note}</Text>)}
      </> : step === 'note' ? <>
        <Field required multiline testID="lease-note-text" label={t(lang, 'leaseNote')} value={note} onChangeText={setNote} maxLength={500} />
        <Button home testID="lease-note-save" disabled={!note.trim()} label={t(lang, 'leaseNoteSave')} onPress={save} />
      </> : step === 'extend' ? <>
        <Field required testID="lease-months" label={t(lang, 'leaseActionAddMonths')} value={months} onChangeText={setMonths} keyboardType="number-pad" maxLength={3} />
        <Text style={{ color: next ? colors.text : colors.danger }}>{next ? (t(lang, 'leaseActionNewEnd')) + ' · ' + next.split('-').reverse().join('/') : (t(lang, 'leaseActionLimit'))}</Text>
        <Button home testID="lease-confirm-extend" disabled={!next} label={t(lang, 'leaseActionConfirmExtend')} onPress={save} />
      </> : step === 'dismiss' ? <>
        <Text>{t(lang, 'leaseActionDismissHint')}</Text>
        <Field required multiline testID="lease-note" label={t(lang, 'leaseActionReason')} value={note} onChangeText={setNote} maxLength={500} />
        <Button home testID="lease-confirm-dismiss" variant="danger" disabled={!note.trim()} label={t(lang, 'leaseActionConfirmDismiss')} onPress={save} />
      </> : <>
        {lease.canManage && lease.startDate && lease.months ? <Button home testID="lease-extend" label={t(lang, 'leaseActionExtend')} onPress={() => setStep('extend')} /> : null}
        <Button home variant="secondary" label={t(lang, 'leaseActionOpenUnit')} onPress={openUnit} />
        {lease.canManage && !lease.done ? <Button home testID="lease-dismiss" variant="critical" label={t(lang, 'leaseActionDismiss')} onPress={() => setStep('dismiss')} /> : null}
      </>}
      {error ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text> : null}
      <Button home variant="quiet" disabled={saving} label={t(lang, 'cancel')} onPress={onClose} />
    </ScrollView>
  </Sheet>;
}

import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '../components/AppText';
import { CopyButton } from '../components/CopyButton';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { currentLang } from '../auth';
import { Button } from '../components/Button';
import { Chips } from '../components/Chips';
import { Field } from '../components/Field';
import { PhoneField } from '../components/PhoneField';
import { errorText } from '../errors';
import { ot } from '../ownerText';
import { useRightsState } from '../rights';
import { spacing, useTheme } from '../theme';
import { toastError } from '../components/Toast';

type Role = 'broker' | 'manager' | 'team_lead' | 'data_entry';

/** Add a member: managers add brokers, team leads and data entry; only the agency owner adds managers. */
export function InviteScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const { rights, inviteRoles, workspace } = useRightsState();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('broker');
  const [botLang, setBotLang] = useState<'ar' | 'en'>('ar');
  const [msg, setMsg] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const allRoles: { value: Role; label: string }[] = [
    { value: 'broker', label: ot(lang, 'broker') },
    ...(rights.agencyOwner ? [{ value: 'manager' as Role, label: ot(lang, 'manager') }] : []),
    { value: 'team_lead', label: ot(lang, 'teamLead') },
    { value: 'data_entry', label: ot(lang, 'dataEntry') },
  ];
  const isTeamTier = workspace?.tier === 'team';
  const roles = Array.isArray(inviteRoles) && inviteRoles.length
    ? allRoles.filter((r) => inviteRoles.includes(r.value))
    : workspace?.tier === 'solo'
      ? []
      : isTeamTier
        ? allRoles.filter((r) => r.value === 'broker' || r.value === 'manager')
        : allRoles;
  const send = async () => {
    setMsg(null);
    setUrl(null);
    try {
      const r = await api.invite({ name: name.trim(), phone: phone.trim(), role, lang: botLang });
      await qc.invalidateQueries({ queryKey: ['team'] });
      setMsg(r.url ? `${ot(lang, 'linkReady')} ${r.url}` : ot(lang, 'done'));
      setUrl(r.url || null);
    } catch (e) {
      setMsg(toastError(errorText(e, lang)));
    }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Field label={ot(lang, 'inviteName')} value={name} onChangeText={setName} testID="invite-name" />
      <PhoneField lang={lang} label={ot(lang, 'invitePhone')} value={phone} onChangeText={setPhone} testID="invite-phone" />
      <Chips<Role> testID="invite-role" options={roles} value={role} onChange={setRole} />
      <Text style={{ color: colors.muted }}>{lang === 'ar' ? 'لغة رسايل البوت' : 'Bot message language'}</Text>
      <Chips<'ar' | 'en'> testID="invite-lang" options={[{ value: 'ar', label: 'عربي' }, { value: 'en', label: 'English' }]} value={botLang} onChange={setBotLang} />
      {msg ? <View style={styles.row}><Text testID="invite-msg" selectable style={[styles.flex, { color: colors.text }]}>{msg}</Text>{url ? <CopyButton testID="invite-copy" text={url} kind="invite" /> : null}</View> : null}
      <Button testID="invite-send" label={ot(lang, 'send')} onPress={send} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { padding: spacing.lg, gap: spacing.md }, row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, flex: { flex: 1 } });

import React, { useState } from 'react';
import { ScrollView, StyleSheet, View, Share } from 'react-native';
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
import { t } from '../i18n';
import { useRightsState } from '../rights';
import { sampleStop } from '../sample';
import { spacing, useTheme } from '../theme';
import { toastError } from '../components/Toast';
import { ChoiceSheet, type ChoiceAsk } from '../components/Sheet';
import { ApiClientError } from '@wehdathub/shared';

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
  // The number belonged to a suspended member: the owner says whether it is the same person.
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [share, setShare] = useState<string | null>(null);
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
  const send = async (samePerson?: boolean) => {
    setMsg(null);
    setUrl(null);
    setShare(null);
    try {
      const r = await api.invite({ name: name.trim(), phone: phone.trim(), role, lang: botLang, ...(samePerson === undefined ? {} : { samePerson }) });
      await qc.invalidateQueries({ queryKey: ['team'] });
      const ready = r.pending
        ? (lang === 'ar' ? 'الرقم ده عنده حساب خاص بيه. ابعتله اللينك؛ هينضم بعد ما يوافق.' : 'This number has its own account. Send them the link; they join once they accept.')
        : ot(lang, 'linkReady');
      setMsg(r.url ? `${ready} ${r.url}` : ot(lang, 'done'));
      setUrl(r.url || null);
      setShare(r.shareText || null);
    } catch (e) {
      if (e instanceof ApiClientError && e.code === 'former_member' && samePerson === undefined) {
        const who = typeof e.extra.name === 'string' ? e.extra.name : '';
        setAsk({
          title: lang === 'ar' ? `الرقم ده كان مع ${who}. هو نفس الشخص؟` : `This number belonged to ${who}. Same person?`,
          actions: [
            { label: lang === 'ar' ? 'أيوه، رجّعه' : 'Yes, bring them back', variant: 'primary', testID: 'invite-same-person', onPress: () => { send(true); } },
            { label: lang === 'ar' ? 'لأ، شخص جديد' : 'No, new person', testID: 'invite-new-person', onPress: () => { send(false); } },
          ],
        });
        return;
      }
      setMsg(toastError(errorText(e, lang)));
    }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <Field label={ot(lang, 'inviteName')} value={name} onChangeText={setName} testID="invite-name" />
      <PhoneField lang={lang} label={ot(lang, 'invitePhone')} value={phone} onChangeText={setPhone} testID="invite-phone" />
      <Chips<Role> testID="invite-role" options={roles} value={role} onChange={setRole} />
      <Text style={{ color: colors.muted }}>{lang === 'ar' ? 'لغة التطبيق والرسايل' : 'App & message language'}</Text>
      <Chips<'ar' | 'en'> testID="invite-lang" options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} value={botLang} onChange={setBotLang} />
      {msg ? <View style={styles.row}><Text testID="invite-msg" selectable style={[styles.flex, { color: colors.text }]}>{msg}</Text>{url ? <CopyButton testID="invite-copy" text={url} kind="invite" /> : null}</View> : null}
      {share ? <Button testID="invite-share" variant="secondary" label={lang === 'ar' ? 'ابعت الدعوة' : 'Share the invite'} onPress={() => { if (!sampleStop()) Share.share({ message: share }).catch(() => {}); }} /> : null}
      <Button testID="invite-send" label={ot(lang, 'send')} onPress={() => send()} />
      <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="invite-former-sheet" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({ content: { padding: spacing.lg, gap: spacing.md }, row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs }, flex: { flex: 1 } });

import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { NEW_AGENCY_PLANS, type NewAgencyPlan } from '@wehdathub/shared';
import { api } from '../../api';
import { currentLang } from '../../auth';
import { AppText as Text } from '../../components/AppText';
import { Button } from '../../components/Button';
import { Chips } from '../../components/Chips';
import { useConfirmAction } from '../../components/ConfirmAction';
import { CopyButton } from '../../components/CopyButton';
import { Field } from '../../components/Field';
import { PhoneField } from '../../components/PhoneField';
import { SectionCard } from '../../components/SectionCard';
import { toast } from '../../components/Toast';
import { errorText } from '../../errors';
import { t } from '../../i18n';
import { counted } from '../../ownerDash';
import { labelOf, odt } from '../../ownerDashText';
import { useTheme } from '../../theme';
import { Muted, ownerOnly, ownerStyles } from './parts';

/** A message to every agency manager. It cannot be taken back, so it asks first. */
export const OwnerAnnounceScreen = ownerOnly(function OwnerAnnounce() {
  const { colors } = useTheme();
  const lang = currentLang();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const { confirm, sheet } = useConfirmAction();
  const send = () => {
    if (!title.trim() || !body.trim()) { toast(odt(lang, 'announceNeed'), true); return; }
    confirm({
      title: odt(lang, 'announceAsk'), body: odt(lang, 'announceBody', { t: title.trim() }), label: t(lang, 'mrSend'),
      run: async () => {
        const r = await api.platformAnnounce(title.trim(), body.trim());
        setTitle('');
        setBody('');
        return odt(lang, 'announceDone', { n: counted(lang, r.sent, 'person') });
      },
    });
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={ownerStyles.page} keyboardShouldPersistTaps="handled">
      <SectionCard subtitle={odt(lang, 'announceHint')}>
        <Field testID="announce-title" label={t(lang, 'mrTitle')} value={title} onChangeText={setTitle} required />
        <Field testID="announce-body" label={t(lang, 'mrText')} value={body} onChangeText={setBody} multiline required />
        <Button testID="announce-send" label={t(lang, 'mrSend')} onPress={send} />
      </SectionCard>
      {sheet}
    </ScrollView>
  );
});

/** Creates an agency and gives the link its owner opens to come in. */
export const OwnerNewAgencyScreen = ownerOnly(function OwnerNewAgency() {
  const { colors } = useTheme();
  const lang = currentLang();
  const qc = useQueryClient();
  const [agency, setAgency] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [plan, setPlan] = useState<NewAgencyPlan>('pilot');
  const [link, setLink] = useState<string | null>(null);
  const create = async () => {
    setLink(null);
    try {
      const r = await api.platformNewAgency({ agency, ownerName, ownerPhone, plan });
      setLink(r.url);
      setAgency('');
      setOwnerName('');
      setOwnerPhone('');
      toast(t(lang, 'mrDone'));
      qc.invalidateQueries({ queryKey: ['platform'] });
    } catch (e) { toast(errorText(e, lang), true); }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={ownerStyles.page} keyboardShouldPersistTaps="handled">
      <SectionCard>
        <Field testID="new-agency-name" label={t(lang, 'mrAgencyName')} value={agency} onChangeText={setAgency} required />
        <Field testID="new-agency-owner" label={t(lang, 'mrOwnerName')} value={ownerName} onChangeText={setOwnerName} required />
        <PhoneField testID="new-agency-phone" lang={lang} label={t(lang, 'mrOwnerMobile')} value={ownerPhone} onChangeText={setOwnerPhone} required />
        <Muted>{odt(lang, 'startPlan')}</Muted>
        <Chips<NewAgencyPlan> testID="new-agency-plan" value={plan} onChange={setPlan} options={NEW_AGENCY_PLANS.map((p) => ({ value: p, label: labelOf(lang, 'np', p) }))} />
        <Button testID="new-agency-create" label={t(lang, 'mrCreateAgency')} disabled={!agency.trim() || !ownerName.trim() || !ownerPhone.trim()} onPress={create} />
      </SectionCard>
      {link ? (
        <SectionCard testID="new-agency-link" title={t(lang, 'mrOwnerLink')} action={<CopyButton text={link} kind="invite" />}>
          <View><Text selectable style={{ color: colors.text }}>{link}</Text></View>
        </SectionCard>
      ) : null}
    </ScrollView>
  );
});

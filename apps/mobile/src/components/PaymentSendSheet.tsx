import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { ApiLead, Lang } from '@wehdathub/shared';
import { clientLang } from '../prefs';
import { pf, py } from '../paymentText';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Chips } from './Chips';
import { Field } from './Field';
import { LeadPicker } from './LeadPicker';
import { PhoneField, phoneOk } from './PhoneField';
import { Sheet } from './Sheet';

export interface OfferFor { lead?: string; to?: string; client_name?: string; lang: Lang; valid_days: number }

/** Who the offer is for, its language and how long it holds. A lead given by the screen is not asked again. */
export function PaymentSendSheet({ visible, lead, label, onClose, onSubmit, lang }: {
  visible: boolean; lead?: string; label: string; onClose: () => void; onSubmit: (v: OfferFor) => Promise<void>; lang: Lang;
}) {
  const { colors } = useTheme();
  const s = py(lang);
  const [picked, setPicked] = useState<ApiLead | null>(null);
  const [picking, setPicking] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [messageLang, setMessageLang] = useState<Lang>(() => clientLang());
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const ref = lead ?? picked?.ref;
  const submit = async () => {
    setBusy(true);
    try {
      await onSubmit({ ...(ref ? { lead: ref } : { ...(phone.trim() ? { to: phone.trim() } : {}), ...(name.trim() ? { client_name: name.trim() } : {}) }), lang: messageLang, valid_days: Number(days) });
    } finally {
      setBusy(false);
    }
  };
  const heading = (text: string) => <Text variant="bodySm" weight="bold" style={{ color: colors.muted }}>{text}</Text>;
  return (
    <Sheet visible={visible} onClose={onClose} locked={busy} testID="offer-sheet" title={s.forWhom}>
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.body}>
        {picking ? <LeadPicker onPick={(l) => { setPicked(l); setPicking(false); if (l.lang) setMessageLang(l.lang); }} /> : (
          <>
            {lead ? <Text style={{ color: colors.text }}>{lead}</Text> : (
              <>
                {picked ? <Text style={{ color: colors.text }}>{[picked.name, picked.ref].filter(Boolean).join(' · ')}</Text> : null}
                <Button testID="offer-pick-lead" variant="secondary" label={picked ? s.changeLead : s.pickLead} onPress={() => setPicking(true)} />
                {picked ? null : (
                  <>
                    <Field testID="offer-client-name" label={s.clientName} value={name} onChangeText={setName} maxLength={120} />
                    <PhoneField testID="offer-client-phone" lang={lang} label={s.clientPhone} value={phone} onChangeText={setPhone} />
                  </>
                )}
              </>
            )}
            {heading(s.messageLang)}
            <Chips<Lang> value={messageLang} onChange={setMessageLang} options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} />
            {heading(s.validFor)}
            <Chips<string> testID="offer-days" value={days} onChange={setDays} options={['7', '14', '30'].map((d) => ({ value: d, label: pf(lang, 'days', { n: d }) }))} />
          </>
        )}
      </ScrollView>
      <View style={styles.body}>
        {picking ? null : <Button testID="offer-create" label={label} loading={busy} disabled={!ref && !phoneOk(phone)} onPress={submit} />}
        <Button variant="quiet" label={s.cancel} disabled={busy} onPress={() => (picking ? setPicking(false) : onClose())} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ scroll: { flexGrow: 0, flexShrink: 1 }, body: { gap: spacing.sm } });

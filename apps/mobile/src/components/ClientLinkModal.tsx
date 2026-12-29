import React, { useState } from 'react';
import { Sheet } from './Sheet';
import { ScrollView, StyleSheet } from 'react-native';
import { AppText as Text } from './AppText';
import { currentLang } from '../auth';
import { pickContact } from '../contacts';
import { t } from '../i18n';
import { spacing, typeScale, useTheme } from '../theme';
import { Button } from './Button';
import { Field } from './Field';

/** Asks who a client link is for: a CRM lead, a lead code, a mobile number, a phone contact, or nobody. */
export function ClientLinkModal({ visible, busy, error, onSubmit, onCancel, onPickLead, headline }: { headline?: string; visible: boolean; busy: boolean; error: string | null; onSubmit: (to: string) => void; onCancel: () => void; onPickLead?: () => void }) {
  const { colors } = useTheme();
  const lang = currentLang();
  const [text, setText] = useState('');
  const [pickError, setPickError] = useState(false);
  // The phone's own picker returns one number; cancel leaves the field as it was.
  const pick = () => {
    setPickError(false);
    pickContact().then((c) => { if (c) setText(c.phone); }).catch(() => setPickError(true));
  };
  return (
    <Sheet visible={visible} onClose={onCancel} locked={busy} testID="client-link-sheet" title={t(lang, 'linkToClient')}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.card} keyboardShouldPersistTaps="handled">
          {headline ? <Text testID="client-headline" style={[styles.h, { color: colors.primaryText }]}>{headline}</Text> : null}
          <Field testID="client-to" label={t(lang, 'clientHint')} value={text} onChangeText={setText} autoCapitalize="characters" autoCorrect={false} />
          {onPickLead ? <Button testID="client-pick-lead" icon="user-plus" label={t(lang, 'unitToLead')} variant="secondary" disabled={busy} onPress={onPickLead} /> : null}
          <Button testID="client-pick-contact" icon="user-plus" label={t(lang, 'pickContact')} variant="secondary" onPress={pick} />
          {pickError ? <Text testID="client-contact-error" style={{ color: colors.danger }}>{t(lang, 'contactsFailed')}</Text> : null}
          {error ? <Text testID="client-error" style={{ color: colors.danger }}>{error}</Text> : null}
          <Button testID="client-make" label={t(lang, 'sendLinkTo')} loading={busy} disabled={!text.trim()} onPress={() => onSubmit(text.trim())} />
          <Button testID="client-skip" label={t(lang, 'skipClient')} variant="secondary" disabled={busy} onPress={() => onSubmit('')} />
          <Button label={t(lang, 'cancel')} variant="secondary" disabled={busy} onPress={onCancel} />
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  card: { gap: spacing.sm },
  h: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
});

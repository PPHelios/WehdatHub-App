import React, { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { currentLang } from '../auth';
import { pickContact } from '../contacts';
import { t } from '../i18n';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { Button } from './Button';
import { KeyboardLift } from './KeyboardLift';
import { Field } from './Field';

/** Asks who a client link is for: a lead code, a mobile number, a phone contact, or nobody. */
export function ClientLinkModal({ visible, busy, error, onSubmit, onCancel, headline }: { headline?: string; visible: boolean; busy: boolean; error: string | null; onSubmit: (to: string) => void; onCancel: () => void }) {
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
    <Modal visible={visible} transparent animationType="fade" onRequestClose={busy ? () => undefined : onCancel}>
      <KeyboardLift style={styles.back}>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          {headline ? <Text testID="client-headline" style={[styles.h, { color: colors.primaryText }]}>{headline}</Text> : null}
          <Text style={[styles.h, { color: colors.text }]}>{t(lang, 'linkToClient')}</Text>
          <Field testID="client-to" label={t(lang, 'clientHint')} value={text} onChangeText={setText} autoCapitalize="characters" autoCorrect={false} />
          <Button testID="client-pick-contact" icon="user-plus" label={t(lang, 'pickContact')} variant="secondary" onPress={pick} />
          {pickError ? <Text testID="client-contact-error" style={{ color: colors.danger }}>{t(lang, 'contactsFailed')}</Text> : null}
          {error ? <Text testID="client-error" style={{ color: colors.danger }}>{error}</Text> : null}
          <Button testID="client-make" label={t(lang, 'sendLinkTo')} loading={busy} disabled={!text.trim()} onPress={() => onSubmit(text.trim())} />
          <Button testID="client-skip" label={t(lang, 'skipClient')} variant="secondary" disabled={busy} onPress={() => onSubmit('')} />
          <Button label={t(lang, 'cancel')} variant="secondary" disabled={busy} onPress={onCancel} />
        </View>
      </KeyboardLift>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.lg },
  card: { borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  h: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
});

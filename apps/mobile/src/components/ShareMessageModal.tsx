import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { AppText as Text, AppTextInput as TextInput } from './AppText';
import type { Lang } from '@wehdathub/shared';
import { api } from '../api';
import { radius, spacing, typeScale, useTheme } from '../theme';
import { Button } from './Button';
import { KeyboardLift } from './KeyboardLift';
import { Chips } from './Chips';
import { CopyButton } from './CopyButton';
import { BusySwitch } from './BusySwitch';
import { t } from '../i18n';
import { usePrefs } from '../prefs';

/**
 * The client message for a unit, shown before it is sent: the broker edits it or switches its language (the server writes both).
 * When the agency has a logo, a switch puts it on the photos (remembered on the phone); `onSend` gets that choice.
 */
export function ShareMessageModal({ visible, code, startLang, lang, hasLogo = false, onSend, onCancel }: { visible: boolean; code: string; startLang: Lang; lang: Lang; hasLogo?: boolean; onSend: (text: string, logo: boolean) => void | Promise<void>; onCancel: () => void }) {
  const { colors } = useTheme();
  const logo = usePrefs((p) => p.photoLogo) && hasLogo;
  const setLogo = usePrefs((p) => p.setPhotoLogo);
  const [msgLang, setMsgLang] = useState<Lang>(startLang);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const align = /[؀-ۿ]/.test(text.trim()[0] ?? '') ? ({ textAlign: 'right', writingDirection: 'rtl' } as const) : ({ textAlign: 'left', writingDirection: 'ltr' } as const);
  useEffect(() => {
    if (!visible) return;
    let live = true;
    setFailed(false);
    setText(''); // the old language's text must not stay while the new one loads
    api.unitMessage(code, msgLang).then((r) => { if (live) setText(r.message); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [visible, code, msgLang, attempt]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardLift style={styles.back}>
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <Text style={[styles.h, { color: colors.text }]}>{t(lang, 'iB_sm1')}</Text>
          <Text style={{ color: colors.muted }}>{t(lang, 'iB_sm2')}</Text>
          <Chips testID="msg-lang" options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} value={msgLang} onChange={(v) => setMsgLang(v === 'en' ? 'en' : 'ar')} />
          <TextInput testID="msg-text" multiline value={text} onChangeText={setText} editable={!failed} style={[styles.box, align, { color: colors.text, borderColor: colors.fieldBorder, backgroundColor: colors.bg }]} />
          {hasLogo ? (
            <View style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{t(lang, 'iB_sm3')}</Text>
              <BusySwitch testID="msg-logo" accessibilityLabel={t(lang, 'iB_sm4')} value={logo} onValueChange={setLogo} />
            </View>
          ) : null}
          {failed ? <><Text style={{ color: colors.danger }}>{t(lang, 'iB_sm5')}</Text><Button testID="msg-retry" variant="secondary" label={t(lang, 'retry')} onPress={() => setAttempt((n) => n + 1)} /></> : null}
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button testID="msg-send" label={t(lang, 'iB_sm6')} loading={busy} disabled={busy || failed || !text.trim()} onPress={async () => { if (busy) return; setSendFailed(false); setBusy(true); try { await onSend(text.trim(), logo); } catch { setSendFailed(true); } finally { setBusy(false); } }} />
            </View>
            {text.trim() && !failed ? <CopyButton testID="msg-copy" text={text.trim()} kind="share_text" /> : null}
          </View>
          {sendFailed ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{t(lang, 'iB_sm7')}</Text> : null}
          <Button label={t(lang, 'cancel')} variant="secondary" disabled={busy} onPress={onCancel} />
        </View>
      </KeyboardLift>
    </Modal>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.lg },
  card: { borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
  h: { fontSize: typeScale.heading.fontSize, fontWeight: '700' },
  box: { minHeight: 160, maxHeight: 320, borderWidth: 1, borderRadius: radius.md, padding: spacing.md, fontSize: typeScale.body.fontSize, textAlignVertical: 'top' },
});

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
          <Text style={[styles.h, { color: colors.text }]}>{lang === 'en' ? 'Message to the client' : 'الرسالة للعميل'}</Text>
          <Text style={{ color: colors.muted }}>{lang === 'en' ? 'Edit it before you send, or change its language.' : 'عدّلها قبل ما تبعت، أو غيّر لغتها.'}</Text>
          <Chips testID="msg-lang" options={[{ value: 'ar', label: 'العربية' }, { value: 'en', label: 'English' }]} value={msgLang} onChange={(v) => setMsgLang(v === 'en' ? 'en' : 'ar')} />
          <TextInput testID="msg-text" multiline value={text} onChangeText={setText} editable={!failed} style={[styles.box, align, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]} />
          {hasLogo ? (
            <View style={styles.row}>
              <Text style={[styles.flex, { color: colors.text }]}>{lang === 'en' ? 'Agency logo on photos' : 'لوجو الشركة على الصور'}</Text>
              <BusySwitch testID="msg-logo" accessibilityLabel={lang === 'en' ? 'Agency logo on photos' : 'لوجو الشركة على الصور'} value={logo} onValueChange={setLogo} />
            </View>
          ) : null}
          {failed ? <><Text style={{ color: colors.danger }}>{lang === 'en' ? 'Could not load the message.' : 'مقدرتش أحمّل الرسالة.'}</Text><Button testID="msg-retry" variant="secondary" label={lang === 'en' ? 'Try again' : 'حاول تاني'} onPress={() => setAttempt((n) => n + 1)} /></> : null}
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button testID="msg-send" label={lang === 'en' ? 'Send' : 'ابعت'} loading={busy} disabled={busy || failed || !text.trim()} onPress={async () => { setBusy(true); try { await onSend(text.trim(), logo); } finally { setBusy(false); } }} />
            </View>
            {text.trim() && !failed ? <CopyButton testID="msg-copy" text={text.trim()} kind="share_text" /> : null}
          </View>
          <Button label={lang === 'en' ? 'Cancel' : 'إلغاء'} variant="secondary" onPress={onCancel} />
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

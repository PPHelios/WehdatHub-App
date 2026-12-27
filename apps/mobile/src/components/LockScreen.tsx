import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from './AppText';
import { api } from '../api';
import { currentLang, useAuth } from '../auth';
import { t } from '../i18n';
import { useLock } from '../lock';
import { stopPush } from '../push';
import { spacing, typeScale, useTheme } from '../theme';
import { Button } from './Button';

export function LockScreen() {
  const { colors } = useTheme();
  const lang = currentLang();
  const unlock = useLock((s) => s.unlock);
  const keyMissing = useLock((s) => s.keyMissing);
  const [failed, setFailed] = React.useState(false);
  const [leaving, setLeaving] = React.useState(false);
  // The way out when unlocking can't work: sign out, then sign in again with the phone number.
  const signOut = async () => {
    setLeaving(true);
    try {
      await stopPush().catch(() => undefined);
      await api.logout().catch(() => undefined);
      await useLock.getState().disable();
      await useAuth.getState().signOut();
    } finally {
      setLeaving(false);
    }
  };
  const tryUnlock = async () => {
    setFailed(false);
    try { if (!(await unlock(t(lang, 'lockTitle')))) setFailed(true); } catch { setFailed(true); }
  };
  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]} testID="lock-screen">
      <Text style={[styles.title, { color: colors.text }]}>{t(lang, 'lockTitle')}</Text>
      <View style={styles.btn}><Button testID="unlock" label={t(lang, 'unlock')} onPress={tryUnlock} /></View>
      {keyMissing ? <Text style={{ color: colors.muted, textAlign: 'center' }}>{t(lang, 'lockKeyGone')}</Text> : null}
      <View style={styles.btn}><Button testID="lock-signout" variant="secondary" loading={leaving} label={t(lang, 'signOut')} onPress={signOut} /></View>
      {failed ? <Text accessibilityRole="alert" style={{ color: colors.danger }}>{t(lang, 'unlockFailed')}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: "absolute", top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, zIndex: 100 },
  title: { fontSize: typeScale.title.fontSize, fontWeight: '800' },
  btn: { alignSelf: 'stretch', paddingHorizontal: spacing.xl },
});

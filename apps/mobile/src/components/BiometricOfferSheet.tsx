import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { currentLang, useAuth } from '../auth';
import { disableBiometricSignIn, enableBiometricSignIn, getBiometricHint, useBiometricOffer } from '../biometricAuth';
import { t } from '../i18n';
import { useLock } from '../lock';
import { spacing, useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { BusySwitch } from './BusySwitch';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { toast } from './Toast';

/** Post-login opt-in sheet for biometric sign-in and app lock. Rendered at app root so it survives login unmount. */
export function BiometricOfferSheet() {
  const { colors } = useTheme();
  const signedIn = useAuth((s) => s.status === 'signedIn' && !s.own);
  const visible = useBiometricOffer((s) => s.visible);
  const close = useBiometricOffer((s) => s.close);
  const lockEnabled = useLock((s) => s.enabled);
  const enableLock = useLock((s) => s.enable);
  const disableLock = useLock((s) => s.disable);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const lang = currentLang();

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    getBiometricHint()
      .then((h) => { if (alive) setBioEnabled(Boolean(h?.enabled)); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [visible]);

  if (!visible || !signedIn) return null;

  const toggleBio = async (on: boolean) => {
    setBusy(true);
    try {
      if (!on) {
        await disableBiometricSignIn();
        setBioEnabled(false);
        return;
      }
      const ok = await enableBiometricSignIn(t(lang, 'bioPromptTitle'));
      if (ok) setBioEnabled(true);
      else toast(t(lang, 'lockUnavailable'), true);
    } finally {
      setBusy(false);
    }
  };

  const toggleLock = async (on: boolean) => {
    setBusy(true);
    try {
      if (!on) {
        await disableLock();
        return;
      }
      const ok = await enableLock();
      if (!ok) toast(t(lang, 'lockUnavailable'), true);
    } finally {
      setBusy(false);
    }
  };

  const anyOn = bioEnabled || lockEnabled;

  return (
    <Sheet visible onClose={() => { if (!busy) close(); }} testID="biometric-offer-sheet" title={t(lang, 'bioOfferTitle')}>
      <Text style={{ color: colors.muted }}>{t(lang, 'bioOfferBody')}</Text>
      <View style={styles.list}>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <Text style={{ color: colors.text }}>{t(lang, 'bioSetting')}</Text>
            <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'bioSettingHint')}</Text>
          </View>
          <BusySwitch
            testID="biometric-offer-bio-switch"
            value={bioEnabled}
            onValueChange={toggleBio}
            disabled={busy}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={bioEnabled ? colors.onPrimary : colors.muted}
          />
        </View>
        <View style={[styles.switchRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.sm }]}>
          <View style={styles.flex}>
            <Text style={{ color: colors.text }}>{t(lang, 'lockSetting')}</Text>
            <Text variant="caption" style={{ color: colors.muted }}>{t(lang, 'lockSettingHint')}</Text>
          </View>
          <BusySwitch
            testID="biometric-offer-lock-switch"
            value={lockEnabled}
            onValueChange={toggleLock}
            disabled={busy}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={lockEnabled ? colors.onPrimary : colors.muted}
          />
        </View>
      </View>
      <Button
        testID="biometric-offer-close"
        variant={anyOn ? undefined : 'quiet'}
        label={t(lang, anyOn ? 'bioOfferDone' : 'bioOfferNo')}
        onPress={close}
        disabled={busy}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});

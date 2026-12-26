import React, { useState } from 'react';
import { currentLang, useAuth } from '../auth';
import { enableBiometricSignIn, useBiometricOffer } from '../biometricAuth';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { toast } from './Toast';

/** Post-login one-tap opt-in sheet for biometric re-sign-in. Rendered at app root so it survives login unmount. */
export function BiometricOfferSheet() {
  const { colors } = useTheme();
  const signedIn = useAuth((s) => s.status === 'signedIn' && !s.own);
  const visible = useBiometricOffer((s) => s.visible);
  const close = useBiometricOffer((s) => s.close);
  const [busy, setBusy] = useState(false);
  const lang = currentLang();

  if (!visible || !signedIn) return null;

  const onEnable = async () => {
    setBusy(true);
    try {
      const ok = await enableBiometricSignIn(t(lang, 'bioPromptTitle'));
      if (!ok) toast(t(lang, 'lockUnavailable'), true);
    } finally {
      setBusy(false);
      close();
    }
  };

  return (
    <Sheet visible onClose={() => { if (!busy) close(); }} testID="biometric-offer-sheet" title={t(lang, 'bioOfferTitle')}>
      <Text style={{ color: colors.muted }}>{t(lang, 'bioOfferBody')}</Text>
      <Button testID="biometric-offer-yes" label={t(lang, 'bioOfferYes')} onPress={onEnable} loading={busy} />
      <Button testID="biometric-offer-no" variant="quiet" label={t(lang, 'bioOfferNo')} onPress={close} disabled={busy} />
    </Sheet>
  );
}

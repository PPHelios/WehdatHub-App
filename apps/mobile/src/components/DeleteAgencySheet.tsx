import React, { useEffect, useState } from 'react';
import { ApiClientError, codeSchema } from '@wehdathub/shared';
import type { Lang } from '@wehdathub/shared';
import { api } from '../api';
import { errorText } from '../errors';
import { t } from '../i18n';
import { useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Field } from './Field';
import { Sheet } from './Sheet';

/** The owner of an agency with a team deletes it here: a code goes to their Telegram, and typing it back confirms. */
export function DeleteAgencySheet({ visible, lang, onClose, onDone, onSignedOut }: { visible: boolean; lang: Lang; onClose: () => void; onDone: () => void; /** The team left meanwhile, so the account closed at once. */ onSignedOut: () => void | Promise<unknown> }) {
  const { colors } = useTheme();
  const [requestId, setRequestId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Each opening starts from the explanation, with no old code.
  useEffect(() => {
    if (visible) { setRequestId(null); setCode(''); setError(null); }
  }, [visible]);

  const say = (e: unknown) => {
    const known = e instanceof ApiClientError ? e.code : '';
    if (known === 'code_not_sent') return t(lang, 'deleteCodeNotSent');
    if (known === 'changed' || known === 'not_needed') return t(lang, 'deleteChanged');
    return errorText(e, lang);
  };
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(say(e));
    } finally {
      setBusy(false);
    }
  };
  const send = () => run(async () => {
    const sent = await api.sendDeletionCode();
    setCode('');
    setRequestId(sent.requestId);
  });
  const confirm = () => {
    const typed = codeSchema.safeParse(code);
    if (!typed.success || !requestId) return setError(t(lang, 'badCode'));
    return run(async () => {
      const out = await api.deleteAccount({ code: typed.data, requestId });
      if (out.scope === 'account') await onSignedOut();
      else onDone();
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t(lang, 'deleteAgencyTitle')} testID="delete-agency-sheet">
      <Text variant="bodySm" style={{ color: colors.muted }}>{t(lang, requestId ? 'deleteCodeSent' : 'deleteAgencyCodeBody')}</Text>
      {requestId ? (
        <Field testID="delete-agency-code" label={t(lang, 'codeLabel')} value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} editable={!busy} />
      ) : null}
      {error ? <Text testID="delete-agency-error" accessibilityLiveRegion="polite" variant="bodySm" style={{ color: colors.danger }}>{error}</Text> : null}
      {requestId ? (
        <>
          <Button testID="delete-agency-confirm" variant="danger" label={t(lang, 'deleteAgencyNow')} onPress={confirm} loading={busy} />
          <Button testID="delete-agency-resend" variant="secondary" label={t(lang, 'resend')} onPress={send} disabled={busy} />
        </>
      ) : (
        <Button testID="delete-agency-send" variant="danger" label={t(lang, 'deleteSendCode')} onPress={send} loading={busy} />
      )}
      <Button testID="delete-agency-cancel" variant="quiet" label={t(lang, 'cancel')} onPress={onClose} disabled={busy} />
    </Sheet>
  );
}

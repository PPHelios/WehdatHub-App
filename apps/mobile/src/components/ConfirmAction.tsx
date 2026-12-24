import React, { useRef, useState } from 'react';
import { currentLang } from '../auth';
import { errorText } from '../errors';
import { t } from '../i18n';
import { confirmIdentity } from '../lock';
import { odt } from '../ownerDashText';
import { useTheme } from '../theme';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { toast } from './Toast';

export interface ConfirmAsk {
  title: string;
  body: string;
  /** The button that does it. */
  label: string;
  danger?: boolean;
  /** Ask for the fingerprint, face or passcode first; without it nothing is sent. */
  identity?: boolean;
  /** Sends the action, then refreshes what is on screen. The words it returns, or else `done`, say it worked. */
  run: () => Promise<string | void>;
  done?: string;
}

/**
 * One confirmation for actions that others feel: a sheet that says what will happen, then (when asked for) "confirm it's you",
 * then the action. Closing the sheet or failing the identity check sends nothing.
 */
export function useConfirmAction() {
  const { colors } = useTheme();
  const lang = currentLang();
  const [ask, setAsk] = useState<ConfirmAsk | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef(ask);
  if (ask) last.current = ask;
  const shown = ask ?? last.current; // the words stay while the sheet slides away
  const go = async () => {
    if (!ask) return;
    setBusy(true);
    try {
      if (ask.identity && !(await confirmIdentity(ask.title))) {
        toast(odt(lang, 'identityFailed'), true);
        return;
      }
      const said = (await ask.run()) || ask.done;
      setAsk(null);
      if (said) toast(said);
    } catch (e) {
      toast(errorText(e, lang), true);
    } finally {
      setBusy(false);
    }
  };
  const sheet = (
    <Sheet visible={Boolean(ask)} locked={busy} onClose={() => setAsk(null)} title={shown?.title} testID="confirm-action">
      <Text variant="body" style={{ color: colors.text }}>{shown?.body}</Text>
      {shown?.identity ? <Text variant="bodySm" style={{ color: colors.muted }}>{odt(lang, 'identityHint')}</Text> : null}
      <Button testID="confirm-action-go" variant={shown?.danger ? 'danger' : 'primary'} label={shown?.label ?? ''} onPress={go} />
      <Button testID="confirm-action-cancel" variant="quiet" label={t(lang, 'cancel')} onPress={() => setAsk(null)} />
    </Sheet>
  );
  return { confirm: setAsk, sheet };
}

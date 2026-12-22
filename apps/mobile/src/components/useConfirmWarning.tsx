import React, { useState } from 'react';
import { ApiClientError, type Lang } from '@wehdathub/shared';
import { errorText } from '../errors';
import { t } from '../i18n';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';
import { toast } from './Toast';

/** The server's "confirm if you want to continue" answers, and the yes each one is waiting for. */
const YES: Record<string, string> = { duplicate_live_unit: 'confirm_duplicate', lead_other_unit_live: 'confirm_lead_second_unit', lead_has_live_deal: 'confirmLiveDeal' };

/** `guard(run)` calls run; a warning asks first, then calls it again with the yes added. Other errors are thrown. Render `sheet` once. */
export function useConfirmWarning(lang: Lang) {
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const guard = async (run: (yes: Record<string, string>) => Promise<unknown>, yes: Record<string, string> = {}): Promise<void> => {
    try {
      await run(yes);
    } catch (e) {
      const flag = e instanceof ApiClientError ? YES[String(e.extra.warning)] : undefined;
      if (!flag) throw e;
      setAsk({ title: String((e as ApiClientError).extra.message ?? ''), actions: [{ testID: 'confirm-warning', label: lang === 'ar' ? 'أيوه، كمّل' : 'Yes, continue', onPress: () => { void guard(run, { ...yes, [flag]: '1' }).catch((err) => toast(errorText(err, lang), true)); } }] });
    }
  };
  const sheet = <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="warning-sheet" />;
  return { guard, sheet };
}

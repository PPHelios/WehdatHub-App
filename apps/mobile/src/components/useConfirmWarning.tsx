import React, { useState } from 'react';
import { ApiClientError, type Lang } from '@wehdathub/shared';
import { toast } from './Toast';
import { errorText } from '../errors';
import { t } from '../i18n';
import { ChoiceSheet, type ChoiceAsk } from './Sheet';

const YES: Record<string, string> = { duplicate_live_unit: 'confirm_duplicate', lead_other_unit_live: 'confirm_lead_second_unit', lead_has_live_deal: 'confirmLiveDeal' };

// Finish the first button's action before asking. A pending button disables the sheet too.
export function useConfirmWarning(lang: Lang) {
  const [ask, setAsk] = useState<ChoiceAsk | null>(null);
  const guard = async (reference: string, label: string, run: (yes: Record<string, string>) => Promise<unknown>, yes: Record<string, string> = {}): Promise<void> => {
    try {
      await run(yes);
    } catch (e) {
      if (!(e instanceof ApiClientError)) throw e;
      const flag = YES[String(e.extra.warning)];
      if (!flag || yes[flag]) throw e;
      const nextAsk: ChoiceAsk = {
        title: String(e.extra.message || e.message),
        body: reference,
        actions: [{
          testID: 'confirm-warning', label, variant: 'primary',
          onPress: async () => {
            try {
              await guard(reference, label, run, { ...yes, [flag]: '1' });
            } catch (err) {
              toast(errorText(err, lang), true);
            } finally {
              setAsk((cur) => (cur === nextAsk ? null : cur));
            }
          },
        }],
      };
      setAsk(nextAsk);
    }
  };
  const sheet = <ChoiceSheet ask={ask} onClose={() => setAsk(null)} cancelLabel={t(lang, 'cancel')} testID="warning-sheet" />;
  return { guard, sheet };
}

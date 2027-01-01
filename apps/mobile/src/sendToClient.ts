import { Alert, AppState, Linking } from 'react-native';
import type { QueryClient } from '@tanstack/react-query';
import { api } from './api';
import { currentLang } from './auth';
import { errorText } from './errors';
import { toast } from './components/Toast';

let pending: { remove: () => void } | undefined;

/**
 * Opens WhatsApp with the unit for this lead. Back in the app, asks whether it was sent; only "yes" records it.
 * shortcut: asks only if the app went to the background; the lead's "Confirm sent" button covers the rest.
 */
export async function sendUnitToClient(queries: QueryClient, ref: string, code: string, messageLang: 'ar' | 'en'): Promise<void> {
  const { url } = await api.leadSend(ref, code, messageLang);
  void queries.invalidateQueries({ queryKey: ['sentLinks'] });
  pending?.remove();
  const sub = AppState.addEventListener('change', (state) => {
    if (state !== 'active') return;
    sub.remove();
    const lang = currentLang();
    Alert.alert(lang === 'ar' ? 'بعتها لليد؟' : 'Did you send it?', `${code} · ${ref}`, [
      { text: lang === 'ar' ? 'لأ' : 'No', style: 'cancel' },
      {
        text: lang === 'ar' ? 'أيوه، اتبعتت' : 'Yes, sent',
        onPress: () => {
          api.confirmUnitShare(ref, code)
            .then(() => Promise.all([['lead', ref], ['unit', code], ['clientRequests']].map((queryKey) => queries.invalidateQueries({ queryKey }))))
            .catch((e) => toast(errorText(e, lang), true));
        },
      },
    ]);
  });
  pending = sub;
  try {
    await Linking.openURL(url);
  } catch (e) {
    sub.remove();
    throw e;
  }
}

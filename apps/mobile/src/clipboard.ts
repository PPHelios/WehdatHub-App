import { Share } from 'react-native';
import { currentLang } from './auth';
import { toast } from './components/Toast';
import { tick } from './haptics';
import { t } from './i18n';
import { sampleStop } from './sample';
import { usage } from './usage';

/** What was copied, for the owner's usage board (never the text itself). */
export type CopyKind = 'share_text' | 'client_link' | 'phone' | 'unit_code' | 'lead_ref' | 'compare_link' | 'invite' | 'payment' | 'assistant' | 'support_email' | 'ad_text' | 'ad_title' | 'ad_description';

type NativeClipboard = { setString: (text: string) => void };

// Loaded on first use: the library throws at import when the native module is missing (an older build that received a JS update).
function nativeClipboard(): NativeClipboard | null {
  try {
    return require('@react-native-clipboard/clipboard').default as NativeClipboard;
  } catch {
    return null;
  }
}

/** Copies `text`, ticks, says "Copied" and counts the copy by `kind`. Without the native module it opens the share sheet instead. */
export async function copy(text: string, kind: CopyKind): Promise<void> {
  const lang = currentLang();
  const clip = nativeClipboard();
  try {
    if (clip) clip.setString(text);
    else if (!sampleStop()) await Share.share({ message: text });
  } catch {
    toast(t(lang, 'cp_failed'), true);
    usage('copy', false, undefined, { kind });
    return;
  }
  usage('copy', true, undefined, { kind });
  if (!clip) return;
  tick();
  toast(t(lang, 'cp_copied'));
}

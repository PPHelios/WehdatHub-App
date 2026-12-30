import { AppState, NativeModules, Platform } from 'react-native';
import * as RNFS from '@dr.pogodin/react-native-fs';
import type { UploadFile } from '@wehdathub/shared';
import { looksLikeZip } from './whatsappImport';

export const MAX_SHARE_VOICES = 2;
export interface SharedItems { text?: string; photos?: UploadFile[]; /** Duplicate photo filenames/URIs spotted in this shared batch. */ duplicatePhotos?: number; voices?: UploadFile[]; /** Extra voice notes dropped beyond MAX_SHARE_VOICES. */ voicesDropped?: number; /** A WhatsApp "Export chat" zip: opens the import screen instead of Add unit. */ zip?: UploadFile; /** A shared file was over its size limit and was not copied. */ tooBig?: boolean }
interface RawShare { pending?: boolean; tooBig?: boolean; text?: string | null; files?: { uri: string; mimeType?: string | null; name?: string | null }[] }
interface ShareModule { getPending(): Promise<RawShare | null>; clear(): Promise<void> }

const native: ShareModule | undefined = (NativeModules as { ShareIntent?: ShareModule }).ShareIntent;

/** Sorts what another app shared (photos, up to 2 voice notes, text, or a WhatsApp chat zip) into what the app takes. */
export function classifyShare(raw: RawShare | null): SharedItems | null {
  if (!raw || raw.pending) return null;
  const photos: UploadFile[] = [];
  const seenPhotos = new Set<string>();
  let duplicatePhotos = 0;
  const voices: UploadFile[] = [];
  let voicesDropped = 0;
  let zip: UploadFile | undefined;
  let chatGuess: UploadFile | undefined;
  (raw.files ?? []).forEach((f, i) => {
    const type = (f.mimeType || '').toLowerCase();
    const name = f.name || `shared_${i}`;
    // WhatsApp's "Export chat" with media is a .zip (some phones give no type, so the name counts too).
    if (looksLikeZip({ name: f.name, type })) { if (!zip) zip = { uri: f.uri, name, type: 'application/zip' }; }
    else if (type.startsWith('image/')) {
      const key = (f.name ? f.name.trim().toLowerCase() : f.uri);
      if (seenPhotos.has(key)) duplicatePhotos += 1;
      else seenPhotos.add(key);
      photos.push({ uri: f.uri, name, type: type || 'image/jpeg' });
    }
    // WhatsApp voice notes arrive as .opus/.ogg; the server's voice reader accepts ogg, m4a, mp4, mpeg, aac and wav.
    else if (type.startsWith('audio/')) {
      if (voices.length < MAX_SHARE_VOICES) voices.push({ uri: f.uri, name, type: type === 'audio/opus' ? 'audio/ogg' : type });
      else voicesDropped += 1;
    }
    // Safety net: a file named like a WhatsApp export, with no zip name or type, is still taken as the chat zip.
    else if (!chatGuess && /^WhatsApp Chat/i.test(f.name || '')) chatGuess = { uri: f.uri, name, type: 'application/zip' };
  });
  const tooBig = raw.tooBig || undefined;
  const foundZip = zip || chatGuess;
  // A WhatsApp chat export zip owns the whole share: drop anything else shared alongside it.
  if (foundZip) return { zip: foundZip, ...(tooBig ? { tooBig } : {}) };
  const text = (raw.text || '').trim();
  if (!photos.length && !voices.length && !text && !tooBig) return null;
  return { text: text || undefined, photos: photos.length ? photos : undefined, ...(duplicatePhotos ? { duplicatePhotos } : {}), voices: voices.length ? voices : undefined, ...(voicesDropped ? { voicesDropped } : {}), tooBig };
}

/** Reads what another app shared into this one (Android: Share menu; iPhone: the Share extension) and clears it. */
export async function takeShared(): Promise<SharedItems | null> {
  if (!native) return null;
  try {
    // The native side copies a big share in the background: wait (up to ~2 minutes) until it is done.
    let raw = await native.getPending();
    for (let i = 0; raw?.pending && i < 240; i += 1) {
      await new Promise<void>((r) => { setTimeout(r, 500); });
      raw = await native.getPending();
    }
    const items = classifyShare(raw);
    if (items?.photos && items.photos.length > 1) {
      const seen = new Set<string>();
      let dups = 0;
      for (const p of items.photos) {
        let key: string;
        try {
          key = await RNFS.hash(p.uri, 'md5');
        } catch {
          key = p.name ? p.name.trim().toLowerCase() : p.uri;
        }
        if (seen.has(key)) dups += 1;
        else seen.add(key);
      }
      items.duplicatePhotos = dups || undefined;
    }
    await native.clear();
    return items;
  } catch {
    return null;
  }
}

/** Calls `onShare` when the app opens or returns to the front with something waiting. Returns the unsubscribe. */
export function watchShares(onShare: (s: SharedItems) => void): () => void {
  const check = async () => {
    const s = await takeShared();
    if (s) onShare(s);
  };
  check();
  const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
  return () => sub.remove();
}

export const shareSupported = Boolean(native) && (Platform.OS === 'android' || Platform.OS === 'ios');

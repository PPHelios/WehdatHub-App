import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './auth';
import type { UnitFields, UploadFile } from '@wehdathub/shared';
import { isStaging } from './config';

// Each server keeps its own half-filled unit (src/server.ts).
const key = () => (isStaging() ? 'wehdathub.draft.unit.v1.staging' : 'wehdathub.draft.unit.v1');
export interface UnitDraft { fields: UnitFields; photos: UploadFile[]; describe: string }

/** In the sample office the person's own saved unit is neither shown nor changed. */
const inSample = () => useAuth.getState().own !== null;

/** A half-filled unit survives a closed app or a dead connection. Plain storage is fine: no client phone numbers are kept except the owner's typed number, so it is cleared on save and on sign-out. */
export async function saveDraft(d: UnitDraft): Promise<void> {
  try {
    if (inSample()) return;
    await AsyncStorage.setItem(key(), JSON.stringify(d));
  } catch {
    /* a full or unreadable disk must never block typing */
  }
}

export async function loadDraft(): Promise<UnitDraft | null> {
  try {
    if (inSample()) return null;
    const raw = await AsyncStorage.getItem(key());
    if (!raw) return null;
    const d = JSON.parse(raw) as UnitDraft;
    return d && typeof d === 'object' && d.fields ? { fields: d.fields, photos: Array.isArray(d.photos) ? d.photos.map(({ pct: _pct, failed: _failed, ...p }) => p) : [], describe: d.describe || '' } : null;
  } catch {
    return null;
  }
}

export async function clearDraft(signingOut = false): Promise<void> {
  try {
    if (!signingOut && inSample()) return;
    await AsyncStorage.removeItem(key());
  } catch {
    /* nothing to clear */
  }
}

export const isEmptyDraft = (d: UnitDraft): boolean => !d.describe.trim() && d.photos.length === 0 && Object.values(d.fields).every((v) => v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length));

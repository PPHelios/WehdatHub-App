import { createMMKV } from 'react-native-mmkv';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';

export const DAY = 24 * 60 * 60 * 1000;
const mmkv = createMMKV({ id: 'wh-lists' });
/** The last units, and the calculator's loaded prices and plans, are kept on the phone so they still show with no signal. Leads and the today list hold client phone numbers, so they are never saved. Logout clears them. */
export const listsStore = createSyncStoragePersister({
  storage: {
    getItem: (k) => mmkv.getString(k) ?? null,
    setItem: (k, v) => { mmkv.set(k, v); },
    removeItem: (k) => { mmkv.remove(k); },
  },
  key: 'wh-lists',
});
/** A queued write can finish after logout. Only restore a cache owned by the current broker. */
export const listsBuster = (brokerId: string | undefined) => `v4:${brokerId ?? ''}`;
export const KEPT = ['me', 'units', 'unit', 'paymentSource'];
/** A unit's contact, lease and lease-contact queries share the 'unit' prefix but hold owner and tenant phones: only the plain unit key (`['unit', code]`) is saved. */
export const shouldKeep = (key: readonly unknown[]) => KEPT.includes(String(key[0])) && (key[0] !== 'unit' || key.length <= 2);

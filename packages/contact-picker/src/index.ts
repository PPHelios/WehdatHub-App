import { NativeModules } from 'react-native';

export interface PickedContact { name: string; phone: string }

type ContactPickerModule = { pickContact: () => Promise<PickedContact | null> };
const native: ContactPickerModule | undefined = (NativeModules as { ContactPicker?: ContactPickerModule }).ContactPicker;

let open: Promise<PickedContact | null> | null = null;

/**
 * Opens the phone's own contact picker (its search and A-Z list). Resolves null when the person cancels.
 * Rejects only on a real error. A second call while the picker is open gets the same pending result.
 */
export function pickContact(): Promise<PickedContact | null> {
  if (open) return open;
  if (!native) return Promise.reject(new Error('ContactPicker native module is not linked'));
  open = native.pickContact().finally(() => { open = null; });
  return open;
}

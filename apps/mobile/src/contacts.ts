import { pickContact as pickFromPhone } from '@wehdathub/contact-picker';

export interface PhoneContact { name: string; phone: string }

/** Opens the phone's own contact picker. Null when the person cancels. Only the name and number are kept. */
export async function pickContact(): Promise<PhoneContact | null> {
  const c = await pickFromPhone();
  return c ? { name: c.name.trim(), phone: c.phone.trim() } : null;
}

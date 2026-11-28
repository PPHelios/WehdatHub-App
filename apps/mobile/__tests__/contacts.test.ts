import { NativeModules } from 'react-native';
import { pickContact as pickFromPhone } from '@wehdathub/contact-picker';
import { pickContact } from '../src/contacts';
import { waNumber } from '../src/components/ContactRow';

const picker = jest.mocked(pickFromPhone);

test('a picked contact keeps its name and number, trimmed', async () => {
  picker.mockResolvedValueOnce({ name: ' Ahmed Samir ', phone: ' 010 1234 5678 ' });
  await expect(pickContact()).resolves.toEqual({ name: 'Ahmed Samir', phone: '010 1234 5678' });
});

test('cancelling the picker gives null', async () => {
  picker.mockResolvedValueOnce(null);
  await expect(pickContact()).resolves.toBeNull();
});

test('a real picker error is passed on', async () => {
  picker.mockRejectedValueOnce(new Error('no_picker'));
  await expect(pickContact()).rejects.toThrow('no_picker');
});

test('a second tap while the picker is open gets the same pick, not a second picker', async () => {
  let finish!: (v: unknown) => void;
  const native = jest.fn(() => new Promise((resolve) => { finish = resolve; }));
  (NativeModules as { ContactPicker?: unknown }).ContactPicker = { pickContact: native };
  // Loaded after the native module is in place: the package reads it once, on load.
  const actual = jest.requireActual('@wehdathub/contact-picker') as typeof import('@wehdathub/contact-picker');
  const first = actual.pickContact();
  const second = actual.pickContact();
  expect(native).toHaveBeenCalledTimes(1);
  finish({ name: 'Mona', phone: '0111' });
  await expect(first).resolves.toEqual({ name: 'Mona', phone: '0111' });
  await expect(second).resolves.toEqual({ name: 'Mona', phone: '0111' });
  // Once it has settled, the next tap opens the picker again.
  native.mockImplementationOnce(() => Promise.resolve(null));
  await expect(actual.pickContact()).resolves.toBeNull();
  expect(native).toHaveBeenCalledTimes(2);
});

test('whatsapp numbers get the Egypt code', () => {
  expect(waNumber('01012345678')).toBe('201012345678');
  expect(waNumber('+20 101 234 5678')).toBe('201012345678');
  expect(waNumber('0020101234567')).toBe('20101234567');
});

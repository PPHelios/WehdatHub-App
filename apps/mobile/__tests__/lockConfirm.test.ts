import * as Keychain from 'react-native-keychain';
import { confirmIdentity } from '../src/lock';

const k = Keychain as unknown as Record<string, jest.Mock>;
beforeEach(() => {
  jest.clearAllMocks();
  k.isPasscodeAuthAvailable.mockResolvedValue(true);
  k.setGenericPassword.mockResolvedValue({});
  k.getGenericPassword.mockResolvedValue({ username: 'confirm', password: '1' });
});

test('confirmed: one fresh secret, read back, and removed; the app lock is left alone', async () => {
  await expect(confirmIdentity('Suspend?')).resolves.toBe(true);
  expect(k.setGenericPassword).toHaveBeenCalledTimes(1);
  expect(k.getGenericPassword).toHaveBeenCalledWith(expect.objectContaining({ service: 'wehdathub.confirm', authenticationPrompt: { title: 'Suspend?' } }));
  for (const [o] of k.resetGenericPassword.mock.calls) expect(o).toEqual({ service: 'wehdathub.confirm' });
});

test('cancelled or failed on the read (iPhone) is a no', async () => {
  k.getGenericPassword.mockRejectedValue(new Error('cancelled'));
  await expect(confirmIdentity('x')).resolves.toBe(false);
  k.getGenericPassword.mockResolvedValue(false);
  await expect(confirmIdentity('x')).resolves.toBe(false);
});

test('cancelled on the write (Android) is a no, without a second prompt', async () => {
  k.setGenericPassword.mockRejectedValue(Object.assign(new Error('cancelled'), { code: 'E_AUTH_CANCELED' }));
  await expect(confirmIdentity('x')).resolves.toBe(false);
  expect(k.setGenericPassword).toHaveBeenCalledTimes(1);
});

test('a storage fault under every rule is a no, never a yes', async () => {
  k.setGenericPassword.mockRejectedValue(new Error('keystore'));
  await expect(confirmIdentity('x')).resolves.toBe(false);
});

test('a phone with no lock at all goes on: the sheet was the question', async () => {
  k.isPasscodeAuthAvailable.mockResolvedValue(false);
  k.getSupportedBiometryType.mockResolvedValue(null);
  await expect(confirmIdentity('x')).resolves.toBe(true);
  expect(k.setGenericPassword).not.toHaveBeenCalled();
});

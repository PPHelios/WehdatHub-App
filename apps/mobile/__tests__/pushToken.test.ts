import { getApps } from '@react-native-firebase/app';
import { deleteToken } from '@react-native-firebase/messaging';
import { createApiClient } from '@wehdathub/shared';
import '../src/api';
import { forgetPushToken, pushToken, pushTokenForgotten, setPushToken } from '../src/pushToken';

jest.mock('@wehdathub/shared', () => ({ ...jest.requireActual('@wehdathub/shared'), createApiClient: jest.fn(() => ({})) }));
const options = (createApiClient as unknown as jest.Mock).mock.calls[0][0] as { onUnauthorized: () => void };
const apps = getApps as unknown as jest.Mock;
const del = deleteToken as unknown as jest.Mock;

beforeEach(() => { del.mockReset().mockResolvedValue(undefined); apps.mockReturnValue([{}]); setPushToken('tok'); });

test('a session the server ended deletes this phone\'s alert token', async () => {
  options.onUnauthorized();
  await pushTokenForgotten();
  expect(del).toHaveBeenCalledTimes(1);
  expect(pushToken()).toBeNull();
});

test('a failed delete never blocks signing out', async () => {
  del.mockRejectedValueOnce(new Error('offline'));
  await expect(forgetPushToken()).resolves.toBeUndefined();
  expect(pushToken()).toBeNull();
});

test('nothing is deleted before Firebase has started', async () => {
  apps.mockReturnValue([]);
  await forgetPushToken();
  expect(del).not.toHaveBeenCalled();
});

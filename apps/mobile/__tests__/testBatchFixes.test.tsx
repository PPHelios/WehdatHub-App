import { PermissionsAndroid, Platform } from 'react-native';
import { launchCamera } from 'react-native-image-picker';
import { CameraDenied, takePhoto } from '../src/photos';
import { plain, withCommas } from '../src/readback';

jest.mock('react-native-image-picker', () => ({ launchCamera: jest.fn(), launchImageLibrary: jest.fn() }));

test('a minus sign is kept so the server refuses it', () => {
  expect(plain('-5')).toBe('-5');
  expect(withCommas('-')).toBe('-');
  expect(withCommas('-9500000')).toBe('-9,500,000');
  expect(withCommas('9500000')).toBe('9,500,000');
});

test('a refused camera permission is reported, not ignored', async () => {
  const os = Platform.OS;
  Platform.OS = 'android';
  jest.spyOn(PermissionsAndroid, 'request').mockResolvedValueOnce('denied');
  await expect(takePhoto()).rejects.toBeInstanceOf(CameraDenied);
  expect(launchCamera).not.toHaveBeenCalled();
  Platform.OS = os;
});

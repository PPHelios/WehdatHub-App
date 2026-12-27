import { isSafeZipPath } from '../src/zipImport';

jest.mock('react-native-zip-archive', () => ({}));

test('zip entries that would leave their folder are refused', () => {
  expect(isSafeZipPath('media/IMG-1.jpg')).toBe(true);
  expect(isSafeZipPath('a..b/_chat.txt')).toBe(true);
  for (const bad of ['', '/etc/_chat.txt', '../_chat.txt', 'a/../../x.jpg', 'a\\b.txt']) expect(isSafeZipPath(bad)).toBe(false);
});

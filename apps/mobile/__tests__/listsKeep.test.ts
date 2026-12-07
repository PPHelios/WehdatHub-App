import { shouldKeep } from '../src/lists';

test('only the plain unit list is saved on the phone; contact, lease and lease-contact keys never are', () => {
  expect(shouldKeep(['units', 'a'])).toBe(true);
  expect(shouldKeep(['unit', 'U-1'])).toBe(true);
  expect(shouldKeep(['unit', 'U-1', 'contact'])).toBe(false);
  expect(shouldKeep(['unit', 'U-1', 'lease'])).toBe(false);
  expect(shouldKeep(['unit', 'U-1', 'lease-contacts'])).toBe(false);
  expect(shouldKeep(['leads'])).toBe(false);
}) ;

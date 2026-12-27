import { storeSafeUrl } from '../src/storeSafe';

test('marks a website link as opened from the app, once, keeping the anchor', () => {
  expect(storeSafeUrl('https://x.test/app/guide?tab=questions#q-units')).toBe('https://x.test/app/guide?tab=questions&app=1#q-units');
  expect(storeSafeUrl('https://x.test/app/guide?app=1')).toBe('https://x.test/app/guide?app=1');
});

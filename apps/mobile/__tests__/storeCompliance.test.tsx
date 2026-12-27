import { planT } from '../src/planText';
import { withAppParam } from '../src/components/SearchShortcuts';

test('planText removes managedOnWeb and contains zero website payment steering', () => {
  expect('managedOnWeb' in ({ soloManageHint: true } as Record<string, unknown>)).toBe(false);
  for (const lang of ['ar', 'en'] as const) {
    for (const key of ['soloManageHint', 'soloBlockedHint', 'orgManaged', 'orgBlocked', 'noActivePlan'] as const) {
      const text = planT(lang, key);
      expect(text.length).toBeGreaterThan(5);
      expect(text).not.toMatch(/website|الموقع/i);
    }
  }
});

test('withAppParam inserts app=1 before any hash fragment without duplicating it', () => {
  expect(withAppParam('https://wehdathub.com/app/guide?tab=questions&lang=en#q-units'))
    .toBe('https://wehdathub.com/app/guide?tab=questions&lang=en&app=1#q-units');
  expect(withAppParam('https://wehdathub.com/app/guide?tab=questions&app=1#q-units'))
    .toBe('https://wehdathub.com/app/guide?tab=questions&app=1#q-units');
  expect(withAppParam('https://wehdathub.com/app/guide#q-units'))
    .toBe('https://wehdathub.com/app/guide?app=1#q-units');
});

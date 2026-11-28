import { waitDuration } from '../src/dates';

test('waits read in plain Egyptian Arabic and English', () => {
  expect(waitDuration(1500, 'en')).toBe('1 day 1 hour');
  expect(waitDuration(1500, 'ar')).toBe('يوم وساعة');
  expect(waitDuration(2 * 1440 + 120, 'ar')).toBe('يومين وساعتين');
  expect(waitDuration(3 * 1440 + 300, 'ar')).toMatch(/^[3٣] أيام و[5٥] ساعات$/);
  expect(waitDuration(12 * 1440, 'ar')).toMatch(/^(12|١٢) يوم$/);
  expect(waitDuration(5, 'ar')).toMatch(/^[5٥] دقايق$/);
  expect(waitDuration(45, 'en')).toBe('45 min');
});

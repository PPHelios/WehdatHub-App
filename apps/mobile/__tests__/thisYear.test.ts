import { thisYear } from '../src/components/FilterPicker';

test('"This year" is 1 January to today, as a custom range', () => {
  expect(thisYear(new Date('2026-12-12T10:00:00Z'))).toEqual({ days: 'custom', from: '2026-01-01', to: '2026-12-12' });
  // 23:30 UTC on 31 Dec is already 1 Jan in Cairo
  expect(thisYear(new Date('2026-12-31T23:30:00Z'))).toEqual({ days: 'custom', from: '2027-01-01', to: '2027-01-01' });
});

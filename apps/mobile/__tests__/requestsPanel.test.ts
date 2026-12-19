import { ageLabel } from '../src/components/RequestsPanel';

test('request ages use natural Arabic and handle invalid dates', () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-19T12:00:00Z'));
  try {
    expect(ageLabel('2026-12-17T12:00:00Z', 'ar')).toBe('من يومين');
    expect(ageLabel('2026-12-19T10:00:00Z', 'ar')).toBe('من ساعتين');
    expect(ageLabel('2026-12-19T11:58:00Z', 'ar')).toBe('من دقيقتين');
    expect(ageLabel('2026-12-17T12:00:00Z', 'en')).toBe('2d ago');
    expect(ageLabel('invalid', 'ar')).toBeUndefined();
  } finally {
    now.mockRestore();
  }
});

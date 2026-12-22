import { describe, expect, it } from 'vitest';
import { arCount } from './arabicCount';

// The same cases as the server's tests/unit/arabic-count.test.js.
describe('arCount', () => {
  const hours = (n: number) => arCount(n, 'ساعة', 'ساعتين', 'ساعات');
  it('counts the Egyptian way', () => {
    expect([0, 1, 2, 3, 10, 11, 100].map(hours)).toEqual(['0 ساعة', 'ساعة', 'ساعتين', '3 ساعات', '10 ساعات', '11 ساعة', '100 ساعة']);
  });
  it('takes a separate form for 0 and 11+, and a number writer', () => {
    expect(arCount(11, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة')).toBe('11 دقيقة');
    expect(arCount(1000, 'يوم', 'يومين', 'أيام', 'يوم', (n) => n.toLocaleString('en-US'))).toBe('1,000 يوم');
  });
});

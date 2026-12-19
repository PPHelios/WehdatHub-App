import { homeTileCopy } from '../src/assistant/homeCopy';

test('Home explains the recorded state in both languages and keeps unknown server labels', () => {
  expect(homeTileCopy('waiting', 'ar').hint).toContain('إضافتها');
  expect(homeTileCopy('waiting-over-1h', 'en')).toEqual(homeTileCopy('waiting', 'en'));
  expect(homeTileCopy('hot', 'ar').hint).toMatch(/3.*48/);
  expect(homeTileCopy('overdue_viewings', 'en').title).toMatch(/without a result/);
  expect(homeTileCopy('future', 'ar')).toEqual({});
});

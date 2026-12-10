import { shiftFor, slotFor } from '../src/dragSlots';

test('slotFor rounds to the nearest row and stays inside the list', () => {
  expect(slotFor(1, 80, 72, 5)).toBe(2);
  expect(slotFor(1, 30, 72, 5)).toBe(1);
  expect(slotFor(1, -500, 72, 5)).toBe(0);
  expect(slotFor(3, 500, 72, 5)).toBe(4);
  expect(slotFor(0, 999, 72, 1)).toBe(0); // single photo never moves
});

test('shiftFor slides only the rows between the old and the new place', () => {
  const shifts = (from: number, to: number) => [0, 1, 2, 3].map((i) => shiftFor(i, from, to, 76));
  expect(shifts(1, 3)).toEqual([0, 0, -76, -76]);
  expect(shifts(3, 1)).toEqual([0, 76, 76, 0]);
  expect(shifts(2, 2)).toEqual([0, 0, 0, 0]);
  expect(shifts(0, 3)).toEqual([0, -76, -76, -76]); // first to last
});

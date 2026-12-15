import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { DateField } from '../src/components/DayPicker';
import { monthPeriod, periodLabel } from '../src/components/FilterPicker';

function Box({ initial, onChange, ...rest }: { initial: string; onChange: (v: string) => void; min?: string; max?: string; required?: boolean }) {
  const [value, setValue] = useState(initial);
  return <DateField testID="d" lang="en" label="Date" value={value} onChange={(v) => { setValue(v); onChange(v); }} {...rest} />;
}

test('picks a day inside min and max, moves by month and year, and clears an optional date', async () => {
  const onChange = jest.fn();
  await render(<Box initial="2026-05-10" onChange={onChange} min="2026-05-05" max="2028-01-15" />);
  await fireEvent.press(screen.getByTestId('d'));
  expect(screen.getByTestId('d-2026-05-04').props.accessibilityState.disabled).toBe(true);
  expect(screen.getByTestId('d-prev').props.accessibilityState?.disabled).toBe(true);
  await fireEvent.press(screen.getByTestId('d-next-year'));
  await fireEvent.press(screen.getByTestId('d-next-year')); // past max: stops at the last allowed month
  await fireEvent.press(screen.getByTestId('d-2028-01-15'));
  expect(onChange).toHaveBeenLastCalledWith('2028-01-15');
  expect(screen.queryByTestId('d-2028-01-15')).toBeNull(); // picking closes the calendar
  await fireEvent.press(screen.getByTestId('d-clear'));
  expect(onChange).toHaveBeenLastCalledWith('');
});

test('a required date has no clear button', async () => {
  await render(<Box initial="2026-05-10" onChange={jest.fn()} required />);
  expect(screen.queryByTestId('d-clear')).toBeNull();
});

test('this month and last month are whole Cairo months with their own names', () => {
  const now = new Date('2026-01-15T10:00:00Z');
  expect(monthPeriod(0, now)).toEqual({ days: 'custom', from: '2026-01-01', to: '2026-01-15' });
  expect(monthPeriod(1, now)).toEqual({ days: 'custom', from: '2025-12-01', to: '2025-12-31' });
  expect(periodLabel(monthPeriod(0), 'en')).toBe('This month');
  expect(periodLabel(monthPeriod(1), 'en')).toBe('Last month');
});

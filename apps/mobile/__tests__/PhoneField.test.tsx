import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PhoneField, phoneOk } from '../src/components/PhoneField';

test('the phone box shows the mobile note only after a wrong number is typed and left', async () => {
  const Box = ({ v }: { v: string }) => <PhoneField lang="en" label="Phone" value={v} onChangeText={() => undefined} testID="p" />;
  const { rerender } = await render(<Box v="0101" />);
  expect(screen.queryByTestId('field-hint')).toBeNull();
  expect(screen.getByTestId('p').props.keyboardType).toBe('phone-pad');
  await fireEvent(screen.getByTestId('p'), 'blur');
  expect(screen.getByTestId('field-hint').props.children).toContain('Mobile only');
  await rerender(<Box v="01012345678" />);
  expect(screen.getByTestId('field-hint').props.children).toContain('✅ 0101 234 5678');
  await rerender(<Box v="" />);
  expect(screen.queryByTestId('field-hint')).toBeNull();
});

test('phoneOk takes empty, mobiles and foreign numbers with a plus', () => {
  expect(phoneOk('')).toBe(true);
  expect(phoneOk('01012345678')).toBe(true);
  expect(phoneOk('+971501234567')).toBe(true);
  expect(phoneOk('0101')).toBe(false);
});

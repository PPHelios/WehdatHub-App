import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { InitialAvatar } from '../../src/components/InitialAvatar';

describe('InitialAvatar Arabic & English initials', () => {
  test.each([
    ['هنا لطفي', 'ه ل'],
    ['منى علي', 'م ع'],
    ['علي حسن', 'ع ح'],
    ['Youssef Labib', 'YL'],
    ['خالد', 'خ'],
    ['Sherif', 'S'],
  ])('renders %s as %s', async (name, expected) => {
    await render(<InitialAvatar name={name} />);
    expect(screen.getByText(expected, { includeHiddenElements: true })).toBeTruthy();
  });

  test('renders fallback icon when name is null or empty', async () => {
    await render(<InitialAvatar name={null} />);
    expect(screen.queryByText(/.+/, { includeHiddenElements: true })).toBeNull();
  });
});

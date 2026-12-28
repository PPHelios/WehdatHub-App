import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { KeypadDoneBar } from '../src/components/KeypadDoneBar';

let mockLang: 'en' | 'ar' = 'en';
jest.mock('../src/auth', () => ({ useAuth: (sel: (s: { broker: { lang: string } }) => unknown) => sel({ broker: { lang: mockLang } }) }));

describe('KeypadDoneBar', () => {
  it('renders KeyboardToolbar with English Done label', async () => {
    mockLang = 'en';
    await render(<KeypadDoneBar />);
    expect(screen.getByTestId('keyboard-toolbar')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
  });

  it('renders KeyboardToolbar with Arabic Done label', async () => {
    mockLang = 'ar';
    await render(<KeypadDoneBar />);
    expect(screen.getByTestId('keyboard-toolbar')).toBeTruthy();
    expect(screen.getByText('تم')).toBeTruthy();
  });
});

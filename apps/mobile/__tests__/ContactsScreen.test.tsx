import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ContactsScreen } from '../src/screens/ContactsScreen';
import { pickContact } from '../src/contacts';

const mockNav = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));
jest.mock('../src/contacts', () => ({ pickContact: jest.fn() }));
const picker = jest.mocked(pickContact);

beforeEach(() => {
  jest.clearAllMocks();
});

test('opens the phone picker on arrival and puts the chosen person on the new-lead form', async () => {
  picker.mockResolvedValueOnce({ name: 'Mona', phone: '01111222333' });
  await render(<ContactsScreen />);
  await waitFor(() => expect(mockNav.navigate).toHaveBeenCalledWith('NewLead', { name: 'Mona', phone: '01111222333' }));
  expect(picker).toHaveBeenCalledTimes(1);
});

test('cancelling the picker goes back and fills nothing', async () => {
  picker.mockResolvedValueOnce(null);
  await render(<ContactsScreen />);
  await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
  expect(mockNav.navigate).not.toHaveBeenCalled();
});

test('an error shows a message, and retry opens the picker again', async () => {
  picker.mockRejectedValueOnce(new Error('no_picker'));
  picker.mockResolvedValueOnce(null);
  await render(<ContactsScreen />);
  expect(await screen.findByTestId('contacts-error')).toBeTruthy();
  fireEvent.press(screen.getByTestId('contacts-retry'));
  await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
  expect(picker).toHaveBeenCalledTimes(2);
});

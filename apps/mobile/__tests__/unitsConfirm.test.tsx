import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UnitsConfirmScreen } from '../src/screens/UnitsConfirmScreen';
import { api } from '../src/api';

const mockNav = { navigate: jest.fn(), goBack: jest.fn() };
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav, useRoute: () => ({}) }));
jest.mock('../src/api', () => ({ api: { unitsToConfirm: jest.fn(), confirmOwnerByPhone: jest.fn() } }));
const load = api.unitsToConfirm as jest.Mock;

const row = (code: string, missing: string[] = []) => ({ code, compound: 'Hyde Park', property_type: 'apartment', broker: 'Sara', missing });
const due = { answered: [], waiting: [], due: [{ code: 'D-1', compound: null, property_type: null, answer: null }] };
const fixes = { confirm: 1, photos: { total: 1, rows: [row('P-1')] }, details: { total: 2, rows: [row('M-1', ['price']), row('M-2', ['location'])] }, brokers: [{ id: 's', name: 'Sara', confirm: 0, photos: 1, details: 2 }] };
const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })}><UnitsConfirmScreen /></QueryClientProvider>);

beforeEach(() => jest.clearAllMocks());

test('each tab opens the part of the form that needs the work', async () => {
  load.mockResolvedValue({ ...due, fixes });
  await wrap();
  expect(await screen.findByTestId('confirm-D-1')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('fix-tab-photos'));
  await fireEvent.press(screen.getByTestId('fix-open-P-1'));
  expect(mockNav.navigate).toHaveBeenLastCalledWith('AddUnit', { edit: 'P-1', at: 'photos' });
  await fireEvent.press(screen.getByTestId('fix-tab-details'));
  await fireEvent.press(screen.getByTestId('fix-open-M-1'));
  expect(mockNav.navigate).toHaveBeenLastCalledWith('AddUnit', { edit: 'M-1', at: 2 });
  await fireEvent.press(screen.getByTestId('fix-open-M-2'));
  expect(mockNav.navigate).toHaveBeenLastCalledWith('AddUnit', { edit: 'M-2', at: 1 });
  await fireEvent.press(screen.getByTestId('fix-broker-s'));
  await waitFor(() => expect(load).toHaveBeenLastCalledWith('s'));
});

test('an older server shows the plain list with no tabs', async () => {
  load.mockResolvedValue(due);
  await wrap();
  expect(await screen.findByTestId('confirm-D-1')).toBeTruthy();
  expect(screen.queryByTestId('units-fix-tabs')).toBeNull();
});

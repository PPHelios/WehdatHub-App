import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LeaseOpportunity } from '../src/components/LeaseOpportunity';
import { api } from '../src/api';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../src/auth', () => ({ currentLang: () => 'en', useAuth: (s: (v: unknown) => unknown) => s({ broker: { role: 'broker' } }) }));
jest.mock('../src/api', () => ({ api: { lead: jest.fn(), leadNote: jest.fn() } }));

const wrap = (party: 'tenant' | 'owner', contact: { name: string; phone: string; ref?: string } | null) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })}><LeaseOpportunity code="U-123" party={party} contact={contact} onClose={jest.fn()} /></QueryClientProvider>);

beforeEach(() => jest.clearAllMocks());

test('manual tenant goes to the existing lead form with purchase intent', async () => {
  await wrap('tenant', null);
  await act(async () => { fireEvent.press(screen.getByTestId('lease-opportunity-buyer')); });
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('NewLead', { name: undefined, phone: undefined, kind: 'buyer', notes: 'U-123 · Looking to buy' }));
});

test('existing owner gets a note on the existing lead before opening it', async () => {
  (api.lead as jest.Mock).mockResolvedValue({ lead: { ref: 'L-123', version: 4 } });
  (api.leadNote as jest.Mock).mockResolvedValue({});
  await wrap('owner', { name: 'Sam', phone: '01012345678', ref: 'L-123' });
  await act(async () => { fireEvent.press(screen.getByTestId('lease-opportunity-seller')); });
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-123' }));
  expect(api.leadNote).toHaveBeenCalledWith('L-123', 4, 'U-123 · Owner seeks a buyer');
});

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NewLeadScreen } from '../src/screens/NewLeadScreen';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { extractLead: jest.fn(), createLead: jest.fn(), campaignPick: jest.fn() } }));
jest.mock('../src/rights', () => ({ useRightsState: () => ({ rights: {} }) }));
jest.mock('../src/planState', () => ({ usePlanState: () => ({ phase: 'none' }) }));
jest.mock('../src/usage', () => ({ timed: (_: unknown, call: () => unknown) => call() }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ replace: jest.fn() }), useRoute: () => ({ params: undefined }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

test('replacing a pasted message replaces its previous phone numbers before saving', async () => {
  (api.extractLead as jest.Mock).mockResolvedValueOnce({ phones: ['01012345678', '01112345678'] })
    .mockResolvedValueOnce({ phones: ['01212345678'] });
  (api.createLead as jest.Mock).mockResolvedValue({ outcome: 'created', lead: { ref: 'L-0001' } });
  await render(<QueryClientProvider client={new QueryClient()}><NewLeadScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('lead-paste'), 'First message');
  await fireEvent.press(screen.getByTestId('lead-fill'));
  expect(await screen.findByTestId('lead-phone-2')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('lead-paste'), 'Replacement message');
  await fireEvent.press(screen.getByTestId('lead-fill'));
  await waitFor(() => expect(screen.queryByTestId('lead-phone-2')).toBeNull());
  await fireEvent.press(screen.getByTestId('lead-save'));
  expect(api.createLead).toHaveBeenCalledWith(expect.objectContaining({ phone1: '01212345678', phone2: undefined }));
});

test('a picked campaign is sent with the lead', async () => {
  (api.campaignPick as jest.Mock).mockResolvedValue({ items: [{ id: 'c1', name: 'Zayed launch', platform: 'Facebook' }] });
  (api.createLead as jest.Mock).mockResolvedValue({ outcome: 'created', lead: { ref: 'L-0002' } });
  await render(<QueryClientProvider client={new QueryClient()}><NewLeadScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('lead-phone'), '01012345678');
  await fireEvent.press(await screen.findByText('Zayed launch'));
  await fireEvent.press(screen.getByTestId('lead-save'));
  await waitFor(() => expect(api.createLead).toHaveBeenCalledWith(expect.objectContaining({ campaignId: 'c1' })));
});

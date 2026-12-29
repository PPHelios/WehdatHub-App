import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NewLeadScreen } from '../src/screens/NewLeadScreen';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { extractLead: jest.fn(), createLead: jest.fn(), leadStage: jest.fn(), campaignPick: jest.fn() } }));
jest.mock('../src/rights', () => ({ useRightsState: () => ({ rights: {} }) }));
jest.mock('../src/planState', () => ({ usePlanState: () => ({ phase: 'none' }) }));
jest.mock('../src/usage', () => ({ timed: (_: unknown, call: () => unknown) => call() }));
const mockReplace = jest.fn();
let mockParams: { paste?: string; reviewItem?: string } | undefined;
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ replace: mockReplace }), useRoute: () => ({ params: mockParams }) }));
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

test('a portal enquiry opened from the review list auto-reads on open and takes its item to the portal enquiry screen', async () => {
  const portalMsg = 'You have received a new enquiry on Nawy.\nProperty Link: https://www.nawy.com/p/123456';
  mockParams = { paste: portalMsg, reviewItem: 'r1' };
  (api.createLead as jest.Mock).mockResolvedValue({ outcome: 'created', lead: { ref: 'L-0003' } });
  (api.extractLead as jest.Mock).mockResolvedValueOnce({ portal: true, enquiry: { portal: 'Nawy' }, phones: [] });
  await render(<QueryClientProvider client={new QueryClient()}><NewLeadScreen /></QueryClientProvider>);
  await waitFor(() => expect(api.extractLead).toHaveBeenCalledWith(portalMsg));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('PortalEnquiry', { message: portalMsg, enquiry: { portal: 'Nawy' }, reviewItem: 'r1' }));
  await fireEvent.changeText(screen.getByTestId('lead-phone'), '01012345678');
  await fireEvent.press(screen.getByTestId('lead-save'));
  await waitFor(() => expect(api.createLead).toHaveBeenCalledWith(expect.objectContaining({ reviewItem: 'r1' })));
  mockParams = undefined;
});

test('a non-portal message opened from the review list does not auto-read on mount', async () => {
  (api.extractLead as jest.Mock).mockClear();
  mockParams = { paste: 'Ahmed 01012345678', reviewItem: 'r2' };
  await render(<QueryClientProvider client={new QueryClient()}><NewLeadScreen /></QueryClientProvider>);
  await new Promise<void>((r) => { setTimeout(r, 20); });
  expect(api.extractLead).not.toHaveBeenCalled();
  mockParams = undefined;
});

test('a returning closed client can be reopened and scheduled (5.1)', async () => {
  (api.createLead as jest.Mock).mockResolvedValue({ outcome: 'merged', wasClosed: true, previousStage: 'lost', lead: { ref: 'L-0003', version: 7, stage: 'lost' } });
  (api.leadStage as jest.Mock).mockResolvedValue({ lead: { ref: 'L-0003' } });
  await render(<QueryClientProvider client={new QueryClient()}><NewLeadScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('lead-phone'), '01012345678');
  await fireEvent.press(screen.getByTestId('lead-save'));
  await fireEvent.press(await screen.findByTestId('lead-reopen-schedule'));
  await waitFor(() => expect(api.leadStage).toHaveBeenCalledWith('L-0003', 7, 'contacted'));
  await waitFor(() => expect(mockReplace).toHaveBeenLastCalledWith('Lead', { ref: 'L-0003', schedule: 'call' }));
});


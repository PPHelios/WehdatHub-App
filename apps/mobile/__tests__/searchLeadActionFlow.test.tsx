import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError, type ApiBroker } from '@wehdathub/shared';
import { SearchScreen } from '../src/screens/SearchScreen';
import { SearchLeadAction, readLeadCommand } from '../src/components/SearchLeadAction';
import { useAuth } from '../src/auth';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { me: jest.fn(), searchCredits: jest.fn().mockResolvedValue({ personal: { limit: null, remaining: null, used: 0 } }), search: jest.fn(), ask: jest.fn(), askResults: jest.fn(), assistantQuery: jest.fn(), searchHome: jest.fn().mockResolvedValue({ hour: 9 }), overdueUnits: jest.fn(), today: jest.fn().mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 }), leads: jest.fn(), leadCounts: jest.fn().mockResolvedValue({ counts: {} }), team: jest.fn().mockResolvedValue({ items: [] }), lead: jest.fn(), leadUpdate: jest.fn() } }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useIsFocused: () => true }));
jest.mock('../src/voice', () => ({ ensureMic: jest.fn(), startRecording: jest.fn(), stopRecording: jest.fn(), cancelRecording: jest.fn() }));

const m = api as unknown as Record<string, jest.Mock>;
const mk = (ref: string, name: string, stage: string, phone: string) => ({ ref, name, stage, phones: [phone], nextFollowUpAt: null, followUpKind: null, lastContactAt: null, assignee: null, version: Number(ref.slice(2)), status: 'open' });
const L1 = mk('L-1', 'منى علي', 'new', '201000000001');
const L2 = mk('L-2', 'منى علي', 'viewing', '201000000002');
const all = [L1, L2];
const detail = (canWork = true, canCollaborate = true) => (ref: string) => Promise.resolve({ lead: all.find((l) => l.ref === ref), canWork, canCollaborate });
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
const show = async (text: string, onClose = jest.fn()) => {
  await render(<QueryClientProvider client={client()}><SearchLeadAction command={readLeadCommand(text)} onClose={onClose} /></QueryClientProvider>);
  return { onClose };
};

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({ broker: { id: 'b', lang: 'en' } as ApiBroker });
  m.me.mockResolvedValue({});
  m.lead.mockImplementation(detail());
  m.leads.mockResolvedValue({ items: all, more: false, total: 2, offset: 0, limit: 20 });
  m.leadUpdate.mockResolvedValue({});
});

test('typing a command in Home search opens the action; confirm sends exact payload, invalidates, closes', async () => {
  const qc = client();
  const spy = jest.spyOn(qc, 'invalidateQueries');
  await render(<QueryClientProvider client={qc}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), 'Move L-2 to lost; reason: price; note: too high');
  await fireEvent.press(screen.getByTestId('search-go'));
  expect(await screen.findByText('Stage · Viewing → Lost')).toBeTruthy();
  expect(m.search).not.toHaveBeenCalled();
  expect(m.leadUpdate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Confirm update'));
  await waitFor(() => expect(m.leadUpdate).toHaveBeenCalledWith('L-2', { version: 2, stage: 'lost', note: 'too high', lostReason: 'price' }));
  await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ['leads'] }));
  expect(spy).toHaveBeenCalledWith({ queryKey: ['lead'] });
  await waitFor(() => expect(screen.queryByText('Confirm update')).toBeNull());
});

test('plain text in Home search still searches', async () => {
  m.search.mockResolvedValue({ status: 'none', source: 'parser', total: 0, items: [] });
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), 'شقة في التجمع');
  await fireEvent.press(screen.getByTestId('search-go'));
  await waitFor(() => expect(m.search).toHaveBeenCalled());
  expect(screen.queryByText('Confirm update')).toBeNull();
});

test('two leads with the same name: pick the second, only the second is updated; can switch before confirm', async () => {
  const { onClose } = await show('Move منى علي to interested');
  await fireEvent.press(await screen.findByTestId('lead-card-L-1'));
  expect(await screen.findByText('Stage · New → Interested')).toBeTruthy();
  await fireEvent.press(screen.getByText('Choose another lead'));
  expect(await screen.findByTestId('lead-card-L-2')).toBeTruthy();
  expect(screen.getByTestId('lead-card-L-1')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('lead-card-L-2'));
  expect(await screen.findByText('Stage · Viewing → Interested')).toBeTruthy();
  expect(m.leadUpdate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Confirm update'));
  await waitFor(() => expect(m.leadUpdate).toHaveBeenCalledTimes(1));
  expect(m.leadUpdate).toHaveBeenCalledWith('L-2', { version: 2, stage: 'interested', note: undefined, lostReason: undefined });
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

test('409 shows the changed message and refetches the lead', async () => {
  m.leadUpdate.mockRejectedValue(new ApiClientError(409, 'conflict'));
  await show('Move L-1 to viewing');
  await fireEvent.press(await screen.findByText('Confirm update'));
  expect(await screen.findByText(/changed elsewhere/)).toBeTruthy();
  await waitFor(() => expect(m.lead.mock.calls.length).toBeGreaterThanOrEqual(2));
});

test('no permission: warning and no confirm button', async () => {
  m.lead.mockImplementation(detail(false, false));
  await show('Move L-1 to viewing');
  expect(await screen.findByText('You can’t update this lead')).toBeTruthy();
  expect(screen.queryByText('Confirm update')).toBeNull();
});

test('note only sends the note and no stage', async () => {
  await show('note to L-1: call Sunday');
  await fireEvent.press(await screen.findByText('Confirm update'));
  await waitFor(() => expect(m.leadUpdate).toHaveBeenCalledWith('L-1', { version: 1, stage: undefined, note: 'call Sunday', lostReason: undefined }));
});

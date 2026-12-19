import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Linking } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { LiveLeads } from '@wehdathub/shared';
import { LiveLeadsCard } from '../src/components/LiveLeadsCard';
import { api } from '../src/api';
import { assignLead, distributeUnassigned } from '../src/leadActions';

const mockNavigate = jest.fn();
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../src/api', () => ({ api: { lead: jest.fn().mockResolvedValue({ lead: { version: 3 } }), leadContacted: jest.fn().mockResolvedValue({}), claimLead: jest.fn().mockResolvedValue({}), previewDistribution: jest.fn().mockResolvedValue({ total: 2, recipients: [{ id: 'b2', name: 'Sara', count: 2 }] }) } }));
jest.mock('../src/leadActions', () => ({ ...jest.requireActual('../src/leadActions'), assignLead: jest.fn().mockResolvedValue({}), distributeUnassigned: jest.fn().mockResolvedValue({ assigned: 1, refused: 1 }) }));

const item = { version: 3, ref: 'L-7', name: 'Mona', phone: '01012345678', source: 'Facebook', want: null, broker: { id: 'b1', name: 'Me', me: true }, since: '2026-12-18T08:00:00Z', waitingMinutes: 10 };
const wrap = (live: LiveLeads) => render(<QueryClientProvider client={new QueryClient()}><LiveLeadsCard live={live} lang="en" /></QueryClientProvider>);

beforeEach(() => jest.clearAllMocks());

test('a broker sees the time left and marks a lead as reached', async () => {
  const result = await wrap({ kind: 'countdown', total: 1, more: 0, items: [{ ...item, timer: { dueAt: '', secondsLeft: 1200, totalSeconds: 1800, running: true, startsAt: null } }] });
  expect(screen.getByText('Moves to a colleague in 20 min')).toBeTruthy();
  expect(screen.queryByTestId('live-take-L-7')).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId('live-actions-L-7')); });
  await act(async () => { fireEvent.press(screen.getByTestId('live-contacted-L-7')); });
  expect(api.leadContacted).toHaveBeenCalledWith('L-7', 3, undefined);
  await result.unmount();
});

test('after Call, the question waits until the broker is back in the app', async () => {
  let onChange: ((s: string) => void) | undefined;
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => { onChange = fn; return { remove: jest.fn() }; }) as never);
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const result = await wrap({ kind: 'countdown', total: 1, more: 0, items: [{ ...item, timer: { dueAt: '', secondsLeft: 1200, totalSeconds: 1800, running: true, startsAt: null } }] });
  await act(async () => { fireEvent.press(result.getByTestId('live-call-L-7')); });
  expect(result.queryByTestId('live-reached-yes')).toBeNull();
  await act(async () => { onChange?.('active'); });
  await act(async () => { fireEvent.press(result.getByTestId('live-reached-yes')); });
  expect(api.leadContacted).toHaveBeenCalledWith('L-7', 3, undefined);
  expect(api.lead).not.toHaveBeenCalled();
  spy.mockRestore();
  await result.unmount();
});

test('a manager assigns to the suggested broker and can distribute', async () => {
  const result = await wrap({ kind: 'assign', total: 2, more: 1, suggested: { id: 'b2', name: 'Sara', openLeads: 1 }, choices: [{ id: 'b2', name: 'Sara', openLeads: 1 }],
    items: [{ ...item, broker: null, timer: null }] });
  expect(screen.getByText('Waiting 10 min')).toBeTruthy();
  expect(screen.getByTestId('live-distribute')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByText('Assign to Sara')); });
  expect(assignLead).toHaveBeenCalledWith(expect.anything(), 'L-7', 'b2', 3);
  await fireEvent.press(screen.getByTestId('live-more'));
  expect(mockNavigate).toHaveBeenCalledWith('LeadsList', { queue: 'unassigned' });
  await result.unmount();
});

test('nothing shows with no leads', async () => {
  const result = await wrap({ kind: 'countdown', total: 0, more: 0, items: [] });
  expect(screen.queryByTestId('live-leads')).toBeNull();
  await result.unmount();
});

test('the list is collapsed and No answer requires opening More before recording', async () => {
  const timed = { ...item, timer: null };
  const result = await wrap({ kind: 'countdown', total: 2, more: 0, items: [timed, { ...timed, ref: 'L-8', name: 'Omar' }] });
  expect(screen.queryByTestId('live-lead-L-8')).toBeNull();
  expect(screen.getByText('Show more leads (1)')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('live-toggle'));
  expect(screen.getByText('Show less')).toBeTruthy();
  expect(screen.getByTestId('live-lead-L-8')).toBeTruthy();
  expect(screen.queryByTestId('live-noanswer-L-7')).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId('live-actions-L-7')); });
  expect(api.leadContacted).not.toHaveBeenCalled();
  await act(async () => { fireEvent.press(screen.getByTestId('live-noanswer-L-7')); });
  expect(api.leadContacted).toHaveBeenCalledWith('L-7', 3, 'no_answer');
  expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-7', schedule: 'call' });
  await result.unmount();
});

test('distributing shows who gets how many and waits for a yes', async () => {
  const result = await wrap({ kind: 'assign', total: 2, more: 1, suggested: null, choices: [], items: [{ ...item, broker: null, timer: null }] });
  await act(async () => { fireEvent.press(screen.getByTestId('live-distribute')); });
  expect(screen.getByText('Sara: 2')).toBeTruthy();
  expect(distributeUnassigned).not.toHaveBeenCalled();
  await act(async () => { fireEvent.press(screen.getByTestId('live-distribute-confirm')); });
  expect(distributeUnassigned).toHaveBeenCalled();
  await result.unmount();
});

test('a team lead hands a lead to a teammate from the card', async () => {
  const result = await wrap({ kind: 'countdown', total: 1, more: 0, items: [{ ...item, timer: null }], choices: [{ id: 'b2', name: 'Sara', openLeads: 1 }] });
  expect(screen.queryByTestId('live-take-L-7')).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId('live-actions-L-7')); });
  await act(async () => { fireEvent.press(screen.getByTestId('live-reassign-L-7')); });
  await act(async () => { fireEvent.press(screen.getByTestId('live-choose-b2')); });
  expect(assignLead).toHaveBeenCalledWith(expect.anything(), 'L-7', 'b2', 3);
  await result.unmount();
});

test('an old lead says how many days it has waited', async () => {
  const result = await wrap({ kind: 'assign', total: 1, more: 0, suggested: null, choices: [], items: [{ ...item, broker: null, timer: null, waitingMinutes: 113852 }] });
  expect(screen.getByText('Waiting 79 days')).toBeTruthy();
  await result.unmount();
});

test('assignment keeps alternatives visible and puts the assistant in More', async () => {
  const onAsk = jest.fn();
  const live: LiveLeads = { kind: 'assign', total: 1, more: 0, suggested: { id: 'b2', name: 'Sara', openLeads: 1 },
    choices: [{ id: 'b2', name: 'Sara', openLeads: 1 }], items: [{ ...item, broker: null, timer: null }] };
  const result = await render(<QueryClientProvider client={new QueryClient()}><LiveLeadsCard live={live} lang="en" onAsk={onAsk} /></QueryClientProvider>);
  expect(screen.getByTestId('live-choose-L-7')).toBeTruthy();
  expect(screen.getByTestId('live-take-L-7')).toBeTruthy();
  expect(screen.queryByTestId('live-ask')).toBeNull();
  expect(screen.queryByTestId('live-call-L-7')).toBeNull();
  expect(screen.queryByTestId('live-wa-L-7')).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId('live-actions-L-7')); });
  expect(screen.getByTestId('live-call-L-7')).toBeTruthy();
  expect(screen.getByTestId('live-wa-L-7')).toBeTruthy();
  expect(screen.getByText('View unassigned leads report')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('live-ask')); });
  expect(onAsk).toHaveBeenCalled();
  await result.unmount();
});

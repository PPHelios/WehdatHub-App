import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError, type ApiBroker } from '@wehdathub/shared';
import { SearchScreen } from '../src/screens/SearchScreen';
import { SearchLeadAction } from '../src/components/SearchLeadAction';
import { readLeadCommand } from '../src/leadCommand';
import { useAuth } from '../src/auth';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { searchShortcuts: jest.fn().mockResolvedValue({ groups: [{ id: 'do', title: { ar: 'do', en: 'do' }, command: true, helpUrl: '', items: [{ id: 'move', ar: 'Move Mona to showing', en: 'Move Mona to showing', need: null }] }] }), me: jest.fn(), searchCredits: jest.fn().mockResolvedValue({ personal: { limit: null, remaining: null, used: 0 } }), search: jest.fn(), ask: jest.fn(), askResults: jest.fn(), assistantQuery: jest.fn(), assistantConfirm: jest.fn(), searchHome: jest.fn().mockResolvedValue({ hour: 9 }), overdueUnits: jest.fn(), today: jest.fn().mockResolvedValue({ counts: { followUpsToday: 0, viewings: 0, newLeads: 0 }, tasks: [], moreTasks: 0 }), leads: jest.fn(), leadCounts: jest.fn().mockResolvedValue({ counts: {} }), team: jest.fn().mockResolvedValue({ items: [] }), lead: jest.fn(), leadUpdate: jest.fn(), leadCommand: jest.fn(), voiceToText: jest.fn() } }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }), useIsFocused: () => true }));
jest.mock('../src/voice', () => ({ ensureMic: jest.fn(), startRecording: jest.fn(), stopRecording: jest.fn(), cancelRecording: jest.fn() }));

const m = api as unknown as Record<string, jest.Mock>;
const mk = (ref: string, name: string, stage: string, phone: string) => ({ ref, name, stage, phones: [phone], nextFollowUpAt: null, followUpKind: null, lastContactAt: null, assignee: null, version: Number(ref.slice(2)), status: 'open' });
const L1 = mk('L-1', 'منى علي', 'new', '201000000001');
const L2 = mk('L-2', 'منى علي', 'viewing', '201000000002');
const all = [L1, L2];
const detail = (canWork = true, canCollaborate = true) => (ref: string) => Promise.resolve({ lead: all.find((l) => l.ref === ref), canWork, canCollaborate });
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
const show = async (text: string, extra: { forced?: boolean } = {}) => {
  const onClose = jest.fn();
  const onSearch = jest.fn();
  await render(<QueryClientProvider client={client()}><SearchLeadAction action={{ id: text, text, command: readLeadCommand(text), ...extra }} onClose={onClose} onSearch={onSearch} /></QueryClientProvider>);
  return { onClose, onSearch };
};

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  useAuth.setState({ broker: { id: 'b', lang: 'en' } as ApiBroker });
  m.me.mockResolvedValue({});
  m.lead.mockImplementation(detail());
  m.leads.mockResolvedValue({ items: all, more: false, total: 2, offset: 0, limit: 20 });
  m.leadUpdate.mockResolvedValue({});
});

test('typing a command in Home search shows a server preview and confirms by action ID', async () => {
  m.assistantQuery.mockResolvedValueOnce({ actionId: 'move-1', intent: 'lead_command', headline: 'Mona · Viewing → Lost · price · too high', cards: [], preview: { kind: 'lead_update' }, aiUsed: false });
  m.assistantConfirm.mockResolvedValueOnce({ ok: true });
  const qc = client();
  const spy = jest.spyOn(qc, 'invalidateQueries');
  await render(<QueryClientProvider client={qc}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), 'Move L-2 to lost; reason: price; note: too high');
  await fireEvent.press(screen.getByTestId('search-go'));
  expect(await screen.findByText('Mona · Viewing → Lost · price · too high')).toBeTruthy();
  expect(m.search).not.toHaveBeenCalled();
  expect(m.leadUpdate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Confirm update'));
  await waitFor(() => expect(m.assistantConfirm).toHaveBeenCalledWith('move-1'));
  expect(m.leadUpdate).not.toHaveBeenCalled();
  await waitFor(() => expect(spy).toHaveBeenCalledWith({ queryKey: ['leads'] }));
  expect(spy).toHaveBeenCalledWith({ queryKey: ['lead'] });
  await waitFor(() => expect(screen.queryByText('Confirm update')).toBeNull());
});

test('plain text in Home search still searches', async () => {
  m.assistantQuery.mockResolvedValue({ intent: 'unit_search', headline: '', cards: [], units: { status: 'none', source: 'parser', total: 0, items: [] }, aiUsed: false });
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), 'شقة في التجمع');
  await fireEvent.press(screen.getByTestId('search-go'));
  await waitFor(() => expect(m.assistantQuery).toHaveBeenCalled());
  expect(screen.queryByText('Confirm update')).toBeNull();
});

test('two leads with the same name: pick the second, only the second is updated; can switch before confirm', async () => {
  const { onClose } = await show('Move منى علي to interested');
  await fireEvent.press(await screen.findByTestId('lead-card-L-1'));
  expect(await screen.findByText('Stage · 🆕 New → 👍 Interested')).toBeTruthy();
  await fireEvent.press(screen.getByText('Choose another lead'));
  expect(await screen.findByTestId('lead-card-L-2')).toBeTruthy();
  expect(screen.getByTestId('lead-card-L-1')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('lead-card-L-2'));
  expect(await screen.findByText('Stage · 🏠 Showing → 👍 Interested')).toBeTruthy();
  expect(m.leadUpdate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Confirm update'));
  await waitFor(() => expect(m.leadUpdate).toHaveBeenCalledTimes(1));
  expect(m.leadUpdate).toHaveBeenCalledWith('L-2', expect.objectContaining({ version: 2, stage: 'interested' }));
  expect(await screen.findByTestId('sla-saved')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('sla-done'));
  expect(onClose).toHaveBeenCalled();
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
  await waitFor(() => expect(m.leadUpdate).toHaveBeenCalledWith('L-1', expect.objectContaining({ version: 1, note: 'call Sunday' })));
});

const said = 'I called Mona, she likes it';

test('a server-read command shows the card, picks among matches, and sends the read token and text', async () => {
  m.leadCommand.mockResolvedValue({ kind: 'command', change: { stage: 'interested', contacted: true, followUp: { at: '2027-01-02T10:00:00.000Z', kind: 'call' } }, candidates: [{ ref: 'L-1', name: 'Mona' }, { ref: 'L-2', name: 'Mona' }], readToken: 'rt' });
  await show(said);
  await fireEvent.press(await screen.findByTestId('sla-candidate-L-2'));
  expect(await screen.findByText('Stage · 🏠 Showing → 👍 Interested')).toBeTruthy();
  expect(screen.getByText(`You said: ${said}`)).toBeTruthy();
  expect(m.leadCommand).toHaveBeenCalledWith({ text: said });
  expect(m.leadUpdate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('sla-confirm'));
  await waitFor(() => expect(m.leadUpdate).toHaveBeenCalledWith('L-2', expect.objectContaining({ readToken: 'rt', requestId: expect.stringMatching(/^[A-Za-z0-9-]{8,64}$/), text: said, contacted: true, followUp: { at: '2027-01-02T10:00:00.000Z', kind: 'call' } })));
});

test('"search" from the server runs the search; a forced client update stays on the card', async () => {
  m.leadCommand.mockResolvedValue({ kind: 'search' });
  const a = await show('client wants a villa');
  await waitFor(() => expect(a.onSearch).toHaveBeenCalledTimes(1));
  const b = await show('villa for my client', { forced: true });
  expect(await screen.findByTestId('lead-picker-input')).toBeTruthy();
  expect(b.onSearch).not.toHaveBeenCalled();
});

test('AI unavailable: the same card by taps, text kept; a retry reuses the request id', async () => {
  m.leadCommand.mockRejectedValue(new ApiClientError(402, 'ai_blocked', null, { message: 'No credits left' }));
  m.leadUpdate.mockRejectedValueOnce(new ApiClientError(0, 'network')).mockResolvedValue({});
  const { onClose } = await show('called L-1, wants it');
  expect(await screen.findByText('No credits left')).toBeTruthy();
  expect(screen.getByText('You said: called L-1, wants it')).toBeTruthy();
  await fireEvent.press(await screen.findByText('❌ Lost'));
  expect(screen.getByTestId('sla-confirm').props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByTestId('sla-reason'), 'price');
  await fireEvent.press(screen.getByTestId('sla-confirm'));
  await screen.findByText(/internet|connection|offline/i);
  await waitFor(() => expect(screen.getByTestId('sla-confirm').props.accessibilityState.disabled).toBe(false));
  await fireEvent.press(screen.getByTestId('sla-confirm'));
  expect(await screen.findByTestId('sla-saved')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('sla-done'));
  expect(onClose).toHaveBeenCalled();
  const [first, second] = m.leadUpdate.mock.calls.map((c) => c[1]);
  expect(second.requestId).toBe(first.requestId);
  expect(second).toMatchObject({ stage: 'lost', lostReason: 'price' });
});

test('two codes: asked to send one at a time, with no server read', async () => {
  await show('called L-1 and L-2');
  expect(screen.getByText('Send one lead at a time.')).toBeTruthy();
  expect(m.leadCommand).not.toHaveBeenCalled();
  expect(screen.queryByTestId('sla-confirm')).toBeNull();
});

test('Home search shows fixed prices, a command shortcut, and manual client update', async () => {
  m.assistantQuery.mockResolvedValue({ intent: 'unit_search', headline: '', cards: [], units: { status: 'none', source: 'parser', total: 0, items: [] }, aiUsed: false });
  m.leadCommand.mockResolvedValue({ kind: 'command', change: {}, candidates: [] });
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  expect(screen.queryByTestId('send-cost')).toBeNull(); // it would lie over Home's cards
  await fireEvent.press(screen.getByTestId('search-mode-trigger'));
  expect(screen.getByText('Voice costs 3 credits')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('search-mode-trigger'));
  await fireEvent.press(screen.getByTestId('search-tools'));
  await fireEvent.press(await screen.findByTestId('shortcut-group-do'));
  await fireEvent.press(screen.getByText('Move Mona to showing'));
  expect(screen.getByTestId('search-input').props.value).toBe('Move Mona to showing');
  expect(screen.getByText('Sending costs 1 credit')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('search-input'), 'my client wants a villa');
  await fireEvent.press(screen.getByTestId('search-go'));
  await fireEvent.press(await screen.findByTestId('sla-search'));
  await waitFor(() => expect(m.assistantQuery).toHaveBeenCalledWith(expect.objectContaining({ q: expect.stringContaining('my client wants a villa') })));
  await fireEvent.press(await screen.findByTestId('mark-client-update'));
  expect(await screen.findByTestId('lead-picker-input')).toBeTruthy();
});

test.each(['I called Ahmed, no answer', 'remind me to call Ahmed tomorrow', 'assign L-1 to Mona'])('the command "%s" is previewed by the server, not the card', async (words) => {
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), words);
  await fireEvent.press(screen.getByTestId('search-go'));
  await waitFor(() => expect(m.assistantQuery).toHaveBeenCalledWith(expect.objectContaining({ q: words })));
  expect(m.leadCommand).not.toHaveBeenCalled();
});

test.each(['Ahmed wants to view a villa'])('"%s" opens the client card and never reaches the server', async (words) => {
  m.leadCommand.mockResolvedValue({ kind: 'command', change: {}, candidates: [] });
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), words);
  await fireEvent.press(screen.getByTestId('search-go'));
  await waitFor(() => expect(m.leadCommand).toHaveBeenCalledWith({ text: words }));
  expect(m.assistantQuery).not.toHaveBeenCalled();
});

test('an explicit note goes to the server, not the card', async () => {
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), 'Add note to Mona: call her Sunday');
  await fireEvent.press(screen.getByTestId('search-go'));
  await waitFor(() => expect(m.assistantQuery).toHaveBeenCalledWith(expect.objectContaining({ q: 'Add note to Mona: call her Sunday' })));
  expect(m.leadCommand).not.toHaveBeenCalled();
});

test.each(['مين عندي مهتم؟', 'what do I have today?'])('the question "%s" is answered by the server, not the card', async (question) => {
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), question);
  await fireEvent.press(screen.getByTestId('search-go'));
  await waitFor(() => expect(m.assistantQuery).toHaveBeenCalledWith(expect.objectContaining({ q: question })));
  expect(m.leadCommand).not.toHaveBeenCalled();
});

test.each([['follow_up_past', 'That time has passed. Pick a new one.'], ['unit_not_found', 'That unit was not found.']])(
  'a save refused for %s says so and offers a new follow-up', async (code, line) => {
    m.leadCommand.mockResolvedValue({ kind: 'command', change: { followUp: { at: '2027-01-02T10:00:00.000Z', kind: 'viewing', unitCode: 'X1' } }, candidates: [{ ref: 'L-1', name: 'Mona' }] });
    m.leadUpdate.mockRejectedValue(new ApiClientError(422, code));
    await show('called Mona');
    await fireEvent.press(await screen.findByTestId('sla-confirm'));
    expect(await screen.findByText(line)).toBeTruthy();
    expect(screen.getByTestId('fu-pick')).toBeTruthy();
    expect(screen.getByTestId('sla-confirm').props.accessibilityState.disabled).toBe(true);
  });

test('the price line follows where the words will go', async () => {
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  const type = (v: string) => fireEvent.changeText(screen.getByTestId('search-input'), v);
  await type('villa in Rehab');
  expect(screen.getByText('Sending costs 1 credit')).toBeTruthy();
  await type('Primary apartments in New Cairo');
  expect(screen.getByText('Sending costs 1 credit')).toBeTruthy();
  await type('agency dashboard');
  expect(screen.getByText('Sending costs 1 credit')).toBeTruthy();
  await type('I called Ahmed, no answer');
  expect(screen.getByText('Sending costs 1 credit')).toBeTruthy();
});

test('a confirm card says what will happen and hides share, copy and edit search', async () => {
  m.assistantQuery.mockResolvedValueOnce({ actionId: 'call-1', intent: 'lead_command', headline: 'Client Five · Sunday 6 December 3:00 pm', cards: [], preview: { kind: 'helper_viewing_set' }, aiUsed: false });
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), 'schedule viewing for Client Five tomorrow at 3 pm');
  await fireEvent.press(screen.getByTestId('search-go'));
  expect(await screen.findByText('Client Five · Sunday 6 December 3:00 pm')).toBeTruthy();
  expect(screen.getByText('New showing')).toBeTruthy();
  expect(screen.queryByTestId('assistant-share-summary')).toBeNull();
  expect(screen.queryByTestId('assistant-copy-summary')).toBeNull();
  expect(screen.queryByTestId('assistant-change-search')).toBeNull();
});

test('the composer clears after a sent question, and keeps the words when the send fails until a retry works', async () => {
  const answer = { intent: 'unit_search', headline: '', cards: [], units: { status: 'none', source: 'parser', total: 0, items: [] }, aiUsed: false };
  m.assistantQuery.mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce(answer).mockResolvedValueOnce(answer);
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  const input = () => screen.getByTestId('search-input');
  await fireEvent.changeText(input(), 'شقة في التجمع');
  await fireEvent.press(screen.getByTestId('search-go'));
  expect(await screen.findByTestId('turn-error')).toBeTruthy();
  expect(input().props.value).toBe('شقة في التجمع');
  await fireEvent.press(screen.getByTestId('turn-retry'));
  await waitFor(() => expect(input().props.value).toBe(''));

  await fireEvent.changeText(input(), 'شقة تانية');
  await fireEvent.press(screen.getByTestId('search-go'));
  await waitFor(() => expect(input().props.value).toBe(''));
});

test('a plain unit search does not offer to treat it as a client update', async () => {
  m.assistantQuery.mockResolvedValue({ intent: 'unit_search', headline: 'Found', cards: [], units: { status: 'none', source: 'parser', total: 0, items: [] }, aiUsed: false });
  await render(<QueryClientProvider client={client()}><SearchScreen /></QueryClientProvider>);
  await fireEvent.changeText(screen.getByTestId('search-input'), 'villa in new cairo');
  await fireEvent.press(screen.getByTestId('search-go'));
  await screen.findByTestId('assistant-answer');
  expect(screen.queryByTestId('mark-client-update')).toBeNull();
});

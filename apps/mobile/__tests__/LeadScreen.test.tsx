import React from 'react';
import { Alert, AppState, Linking, StyleSheet } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError, ltr } from '@wehdathub/shared';
import { LeadScreen } from '../src/screens/LeadScreen';
import { api } from '../src/api';
import { currentLang, useAuth } from '../src/auth';
import { stageLabel, t } from '../src/i18n';
import { sendUnitToClient } from '../src/sendToClient';
import { ToastHost, useToastStore } from '../src/components/Toast';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({ api: { sentLinkHistory: jest.fn().mockResolvedValue({ rows: [], total: 0 }), lead: jest.fn(), leadMatches: jest.fn(), addLeadRequest: jest.fn(), leadCalled: jest.fn(), leadStage: jest.fn(), leadFollowUp: jest.fn(), leadNote: jest.fn(), assignLead: jest.fn(), team: jest.fn(), postponeLeadFollowUp: jest.fn(), completeLeadFollowUp: jest.fn(), confirmUnitShare: jest.fn(), leadSend: jest.fn(), setLeadMatchStatus: jest.fn(), setLeadRequestAlerts: jest.fn(), updateLeadRequest: jest.fn(), cancelFollowUpCall: jest.fn(), undoLeadAction: jest.fn() } }));
let mockParams: Record<string, unknown> = { ref: 'L-0001' };
jest.mock('@react-navigation/native', () => ({ useRoute: () => ({ params: mockParams }), useNavigation: () => ({ goBack: jest.fn() }) }));
const m = api as unknown as Record<string, jest.Mock>;
const lead = { ref: 'L-0001', name: 'Sara', phones: ['201012345678'], kind: 'buyer', stage: 'new', lostReason: null, source: 'Web', notes: null, nextFollowUpAt: null, followUpKind: null, followUpNote: null, lastContactAt: null, assignee: null, version: 3 };

const wrap = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeadScreen /></QueryClientProvider>);
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { ref: 'L-0001' };
  useToastStore.setState({ text: null, action: undefined });
  m.lead.mockResolvedValue({ lead, timeline: [] });
});

test('Undo stays on screen after a follow-up call is cancelled', async () => {
  m.lead.mockResolvedValue({ lead: { ...lead, nextFollowUpAt: '2027-01-01T10:00:00Z', followUpKind: 'call' }, timeline: [] });
  m.cancelFollowUpCall.mockResolvedValue({ undoEventId: 'e9' });
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeadScreen /><ToastHost /></QueryClientProvider>);
  await fireEvent.press(await screen.findByTestId('lead-follow-up-cancel'));
  await fireEvent.press(await screen.findByTestId('confirm-action-go'));
  await waitFor(() => expect(screen.queryByTestId('confirm-action-go')).toBeNull());
  expect(screen.getByTestId('toast-action')).toBeTruthy();
});

test('a saved request opens filled in and saves to the same request', async () => {
  const lang = currentLang();
  m.leadMatches.mockResolvedValue({ requests: [{ id: 'a', summary: 'Mivida · 8M', total: 0, edit: { place: 'Mivida', type: 'villa', budget: '8000000', currency: 'EGP' }, items: [] }] });
  m.updateLeadRequest.mockResolvedValue({ id: 'a' });
  await wrap();
  await fireEvent.press(await screen.findByTestId('lead-tab-requests'));
  await fireEvent.press(await screen.findByTestId('lead-request-edit-a'));
  await fireEvent.changeText(screen.getByLabelText(t(lang, 'requestMaxPurchase')), '9000000');
  await fireEvent.press(screen.getByTestId('lead-request-save'));
  await waitFor(() => expect(m.updateLeadRequest).toHaveBeenCalledWith('L-0001', 'a', { place: 'Mivida', type: 'villa', budget: '9000000', currency: 'EGP' }));
});

test('I called sends the version the screen shows', async () => {
  m.leadCalled.mockResolvedValue({ lead: { ...lead, version: 4 } });
  await wrap();
  await fireEvent.press(await screen.findByTestId('lead-log-call'));
  await fireEvent.press(screen.getByTestId('lead-called'));
  await waitFor(() => expect(m.leadCalled).toHaveBeenCalledWith('L-0001', 3));
});

test('the stage panel opens the lead without a message language control', async () => {
  await wrap();
  expect(await screen.findByTestId('lead-stage-panel')).toBeTruthy();
  expect(screen.queryByTestId('lead-lang')).toBeNull();
});

test('a change made elsewhere shows a clear message and reloads', async () => {
  m.leadCalled.mockRejectedValue(new ApiClientError(409, 'conflict'));
  await wrap();
  await fireEvent.press(await screen.findByTestId('lead-log-call'));
  await fireEvent.press(screen.getByTestId('lead-called'));
  await waitFor(() => expect(screen.getByTestId('lead-message')).toBeTruthy());
  expect(m.lead.mock.calls.length).toBeGreaterThan(1);
});

test('lead contact actions keep the number readable and open the right call and chat links', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await wrap();
  const phone = await screen.findByTestId('lead-phone-201012345678');
  expect(phone.props.children).toBe(ltr('201012345678'));
  expect(StyleSheet.flatten(phone.props.style).writingDirection).toBe('ltr');
  await fireEvent.press(screen.getByTestId('lead-dock-call'));
  await fireEvent.press(screen.getByTestId('lead-dock-whatsapp'));
  await waitFor(() => expect(open).toHaveBeenCalledWith('tel:+201012345678'));
  expect(open).toHaveBeenCalledWith('https://wa.me/201012345678');
  open.mockRestore();
});

test('scheduling actions open their pickers without standalone messaging controls', async () => {
  m.leadFollowUp.mockResolvedValue({ lead });
  await wrap();
  await screen.findByTestId('sec-note');
  expect(screen.queryByTestId('sec-draft')).toBeNull();
  expect(screen.queryByTestId('sec-send')).toBeNull();
  expect(screen.queryByTestId('fu-picker')).toBeNull();
  expect(screen.queryByTestId('viewing-save')).toBeNull();

  await fireEvent.press(screen.getByTestId('fu-pick'));
  expect(screen.getByTestId('fu-picker')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('fu-save'));
  await waitFor(() => expect(m.leadFollowUp).toHaveBeenCalledWith('L-0001', 3, expect.any(String), 'call'));

  // The same picker books a showing, behind the switch.
  await fireEvent.press(await screen.findByTestId('fu-pick'));
  await fireEvent.press(screen.getByText(t(currentLang(), 'fuViewing')));
  expect(screen.getByTestId('viewing-save')).toBeTruthy();
});

test('a team lead sends the lead back to the managers from the assign picker', async () => {
  m.assignLead.mockResolvedValue({ lead: { ...lead, version: 4 } });
  m.team.mockResolvedValue({ items: [{ id: 'b1', name: 'Omar', role: 'broker', me: false, away: false, open: 1 }] });
  const prevStatus = useAuth.getState().status;
  useAuth.setState({ status: 'signedIn' });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['me'], {
    rights: { addUnits: true, editUnits: true, leads: true, search: true, team: true, owners: false, manager: false, agencyOwner: false, dataEntry: false, teamLead: true },
    workspace: { tier: 'agency', mode: 'team', members: 3, solo: false, teamStyle: 'structured', analytics: false },
  });
  try {
    await render(<QueryClientProvider client={client}><LeadScreen /></QueryClientProvider>);
    await fireEvent.press(await screen.findByTestId('sec-assign'));
    await fireEvent.press(screen.getByText(t(currentLang(), 'sendToManager')));
    await waitFor(() => expect(m.assignLead).toHaveBeenCalledWith('L-0001', 3, null));
  } finally {
    useAuth.setState({ status: prevStatus });
  }
});

test('Solo owner without team right keeps LeadActions (merge and erase)', async () => {
  const prevStatus = useAuth.getState().status;
  useAuth.setState({ status: 'signedIn' });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['me'], {
    rights: { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: true, manager: true, agencyOwner: true, dataEntry: false, teamLead: false },
    workspace: { tier: 'solo', mode: 'solo', members: 1, solo: true, teamStyle: 'shared', analytics: false },
  });
  try {
    await render(<QueryClientProvider client={client}><LeadScreen /></QueryClientProvider>);
    await screen.findByTestId('lead-stage-panel');
    await fireEvent.press(screen.getByTestId('sec-merge'));
    expect(screen.getByTestId('lead-merge')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sec-erase'));
    expect(screen.getByTestId('lead-erase')).toBeTruthy();
  } finally {
    useAuth.setState({ status: prevStatus });
  }
});

test('the lead shows requests and saves additional criteria against that lead', async () => {
  const lang = currentLang();
  m.leadMatches.mockResolvedValue({ requests: [{ id: 'a', summary: 'Mivida · 8M', total: 1, items: [{ code: 'U-1', title: null }] }] });
  m.addLeadRequest.mockResolvedValue({ id: 'b' });
  await wrap();
  await fireEvent.press(await screen.findByTestId('lead-tab-requests'));
  expect(await screen.findByText('Mivida · 8M')).toBeTruthy();
  await fireEvent.press(screen.getByText(t(lang, 'addRequest')));
  await fireEvent.changeText(screen.getByLabelText(t(lang, 'requestPlace')), 'Hyde Park');
  await fireEvent.changeText(screen.getByLabelText(t(lang, 'requestMaxPurchase')), '5000000');
  await fireEvent.press(screen.getAllByText(t(lang, 'save')).at(-1)!);
  await waitFor(() => expect(m.addLeadRequest).toHaveBeenCalledWith('L-0001', { place: 'Hyde Park', budget: '5000000' }));
});

test('a failed note save keeps what the broker typed', async () => {
  m.leadNote.mockRejectedValue(new ApiClientError(409, 'conflict'));
  await wrap();
  await fireEvent.press(await screen.findByTestId('sec-note'));
  const field = screen.getByDisplayValue('');
  await fireEvent.changeText(field, 'long note');
  await fireEvent.press(screen.getByTestId('lead-note'));
  await waitFor(() => expect(screen.getByTestId('lead-message')).toBeTruthy());
  expect(screen.getByDisplayValue('long note')).toBeTruthy();
});

test('the follow-up picker can push the follow-up one day', async () => {
  m.lead.mockResolvedValue({ lead: { ...lead, nextFollowUpAt: '2026-12-20T10:00:00Z', followUpKind: 'call' }, timeline: [] });
  m.postponeLeadFollowUp.mockResolvedValue({ lead: { ...lead, version: 4 } });
  await wrap();
  await fireEvent.press(await screen.findByTestId('fu-pick'));
  await fireEvent.press(screen.getByTestId('lead-follow-up-postpone'));
  await waitFor(() => expect(m.postponeLeadFollowUp).toHaveBeenCalledWith('L-0001', 3));
});

test.each(['en', 'ar'] as const)('next action opens the dialer in %s', async (lang) => {
  const old = useAuth.getState().broker;
  useAuth.setState({ broker: { ...old, lang } as NonNullable<typeof old> });
  const dial = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  try {
    m.lead.mockResolvedValue({ lead, timeline: [], nextAction: { code: 'first_contact', action: 'call', title: 'Call', tone: 'warn' } });
    await wrap();
    await fireEvent.press(await screen.findByTestId('lead-next-call'));
    expect(dial).toHaveBeenCalledWith('tel:+201012345678');
    expect(screen.queryByTestId('fu-picker')).toBeNull();
  } finally {
    dial.mockRestore();
    useAuth.setState({ broker: old });
  }
});

const unit = { code: 'U-1', title: null, matchStatus: 'new' };
const twoRequests = (item = unit) => ({ requests: [{ id: 'a', summary: 'First', total: 1, items: [item] }, { id: 'b', summary: 'Second', total: 1, items: [item] }] });
const openRequests = async () => {
  await fireEvent.press(await screen.findByTestId('lead-tab-requests'));
  await screen.findByText('First');
};

test('a past showing is completed as a showing, so an open call stays (5.2)', async () => {
  m.lead.mockResolvedValue({ lead: { ...lead, nextFollowUpAt: '2099-01-01T10:00:00Z', followUpKind: 'call' }, timeline: [], showingAt: '2026-01-01T10:00:00Z' });
  m.completeLeadFollowUp.mockResolvedValue({ lead });
  await wrap();
  await fireEvent.press(await screen.findByTestId('lead-showing-came'));
  await waitFor(() => expect(m.completeLeadFollowUp).toHaveBeenCalledWith('L-0001', 3, undefined, true, true));
});

test('when nextAction asks for the showing outcome, the separate showing card is not duplicated', async () => {
  m.lead.mockResolvedValue({
    lead,
    timeline: [],
    showingAt: '2026-01-01T10:00:00Z',
    nextAction: { code: 'record_outcome', tone: 'warn', title: 'سجّل نتيجة المعاينة', action: 'record_outcome' },
  });
  await wrap();
  expect(await screen.findByTestId('lead-next-showing-came')).toBeTruthy();
  expect(screen.queryByTestId('lead-showing-time')).toBeNull();
  expect(screen.queryByTestId('lead-showing-came')).toBeNull();
  expect(screen.getByTestId('lead-showing-cancel')).toBeTruthy();
});

test.each([['yes', 1, 1], ['no', 0, 0]] as const)('back from WhatsApp, "%s" records %i confirmation (5.3)', async (_answer, button, times) => {
  m.leadSend.mockResolvedValue({ url: 'https://wa.me/1' });
  m.confirmUnitShare.mockResolvedValue({ ok: true });
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const remove = jest.fn();
  const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove } as never);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await sendUnitToClient(new QueryClient(), 'L-0001', 'U-1', 'ar');
  expect(alert).not.toHaveBeenCalled();
  listen.mock.calls[0][1]('active');
  alert.mock.calls[0][2]![button].onPress?.();
  expect(m.confirmUnitShare).toHaveBeenCalledTimes(times);
  expect(remove).toHaveBeenCalled();
  open.mockRestore(); listen.mockRestore(); alert.mockRestore();
});

test('a unit already sent has no "Confirm sent" button (5.3)', async () => {
  m.leadMatches.mockResolvedValue(twoRequests({ ...unit, matchStatus: 'sent_to_client' }));
  await wrap();
  await openRequests();
  expect(screen.queryByText(/Confirm sent|اتأكدت إنها اتبعتت/)).toBeNull();
});

test('a won lead arriving for a new request shows the form and when alerts start (5.5)', async () => {
  mockParams = { ref: 'L-0001', addRequest: true };
  m.lead.mockResolvedValue({ lead: { ...lead, stage: 'won' }, timeline: [] });
  m.leadMatches.mockResolvedValue({ requests: [{ id: 'a', summary: 'First', total: 0, items: [] }] });
  await wrap();
  expect(await screen.findByText(/Alerts start when the lead is reopened|التنبيهات هتشتغل لما تفتح الليد تاني/)).toBeTruthy();
  expect(screen.getByLabelText(t(currentLang(), 'requestPlace'))).toBeTruthy();
  expect(screen.queryByText(/Alerts on|التنبيهات شغالة/)).toBeNull();
});

test('Undo after Dismiss brings the unit back (5.8)', async () => {
  m.leadMatches.mockResolvedValue({ requests: [twoRequests().requests[0]] });
  m.setLeadMatchStatus.mockResolvedValue({});
  await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LeadScreen /><ToastHost /></QueryClientProvider>);
  await openRequests();
  await fireEvent.press(screen.getByText(/^(Dismiss|استبعاد)$/));
  await fireEvent.press(await screen.findByTestId('toast-action'));
  await waitFor(() => expect(m.setLeadMatchStatus).toHaveBeenLastCalledWith('L-0001', { code: 'U-1', status: 'new', searchId: 'a' }));
});

test('a later assignment without a note hides the old handover note (5.9)', async () => {
  m.lead.mockResolvedValue({ lead, timeline: [{ id: '2', kind: 'assigned', at: '2026-12-02T10:00:00Z', text: null }, { id: '1', kind: 'assigned', at: '2026-12-01T10:00:00Z', text: 'old note' }] });
  await wrap();
  await screen.findByTestId('sec-note');
  expect(screen.queryByTestId('lead-handover-note')).toBeNull();
});

test('a call result is chosen in the sheet, which then offers the next step', async () => {
  m.leadCalled.mockResolvedValue({ lead: { ...lead, version: 4 } });
  await wrap();
  await fireEvent.press(await screen.findByTestId('lead-log-call'));
  await fireEvent.press(screen.getByTestId('lead-outcome-interested'));
  await waitFor(() => expect(m.leadCalled).toHaveBeenCalledWith('L-0001', 3, 'interested'));
  await fireEvent.press(await screen.findByTestId('lead-outcome-next-viewing'));
  expect(await screen.findByTestId('fu-picker')).toBeTruthy();
});

test('the stage is one line that opens; a reason typed for Lost is still there after looking at another tab', async () => {
  await wrap();
  expect(screen.queryByText(stageLabel(currentLang(), 'lost'))).toBeNull();
  await fireEvent.press(await screen.findByTestId('sec-stage'));
  await fireEvent.press(screen.getByText(stageLabel(currentLang(), 'lost')));
  await fireEvent.changeText(screen.getByLabelText(t(currentLang(), 'lostReason')), 'moved abroad');
  await fireEvent.press(screen.getByTestId('lead-tab-history'));
  await fireEvent.press(screen.getByTestId('lead-tab-summary'));
  expect(screen.getByDisplayValue('moved abroad')).toBeTruthy();
});

test('the same unit in two requests spins once (5.10)', async () => {
  m.leadMatches.mockResolvedValue(twoRequests());
  m.setLeadMatchStatus.mockReturnValue(new Promise(() => undefined));
  await wrap();
  await openRequests();
  await fireEvent.press(screen.getAllByText(/^(Shortlist|تفضيل)$/)[0]);
  await waitFor(() => expect(screen.getAllByTestId('button-spinner')).toHaveLength(1));
});

test('cancelling a follow-up call asks first', async () => {
  const ask = jest.spyOn(Alert, 'alert');
  m.lead.mockResolvedValue({ lead: { ...lead, nextFollowUpAt: '2027-01-01T10:00:00Z', followUpKind: 'call' }, timeline: [] });
  await wrap();
  await fireEvent.press(await screen.findByTestId('lead-follow-up-cancel'));
  expect(m.cancelFollowUpCall).not.toHaveBeenCalled();
  ask.mockRestore();
});

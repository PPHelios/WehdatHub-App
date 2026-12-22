import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemberRole } from '../src/screens/TeamScreen';
import { InviteScreen } from '../src/screens/InviteScreen';
import { api } from '../src/api';
import { currentLang, useAuth } from '../src/auth';
import { ot } from '../src/ownerText';
import { ApiClientError } from '@wehdathub/shared';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/api', () => ({ api: { me: jest.fn(), team: jest.fn(), changeRole: jest.fn(), teamRole: jest.fn(), setTeam: jest.fn(), invite: jest.fn() } }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }), useRoute: () => ({ params: {} }) }));
const m = api as unknown as Record<string, jest.Mock>;
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const rights = (o: object) => ({ addUnits: true, editUnits: true, leads: true, search: true, team: true, owners: true, manager: false, agencyOwner: false, dataEntry: false, teamLead: false, ...o });
const run = async (fn: () => Promise<unknown>) => { await fn(); };
const L = (k: string) => ot(currentLang(), k as never);
// "Are you sure?": press the sheet's first action (Save).
const confirm = async () => { fireEvent.press(await screen.findByTestId('member-role-sheet-action-0')); };

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({ status: 'signedIn' });
  m.team.mockResolvedValue({ items: [{ id: 'tl1', name: 'Lina', role: 'team_lead', teamLeadId: null, me: false, away: false, open: 0, overdue: 0, soon: 0 }] });
  for (const k of ['changeRole', 'teamRole', 'setTeam']) m[k].mockResolvedValue({ ok: true });
});

test('a manager sees broker and team lead only, and makes a broker a team lead', async () => {
  m.me.mockResolvedValue({ rights: rights({ manager: true }), testSwitch: null });
  wrap(<MemberRole id="b1" role="broker" teamLeadId={null} run={run} />);
  await waitFor(() => expect(screen.getByText(L('teamLead'))).toBeTruthy());
  expect(screen.queryByText(L('dataEntry'))).toBeNull();
  fireEvent.press(screen.getByText(L('teamLead')));
  await confirm();
  await waitFor(() => expect(m.teamRole).toHaveBeenCalledWith('b1', true));
  expect(m.changeRole).not.toHaveBeenCalled();
});

test('a manager puts a broker in a team', async () => {
  m.me.mockResolvedValue({ rights: rights({ manager: true }), testSwitch: null });
  wrap(<MemberRole id="b1" role="broker" teamLeadId={null} run={run} />);
  await waitFor(() => expect(screen.getByText('Lina')).toBeTruthy());
  fireEvent.press(screen.getByText('Lina'));
  await waitFor(() => expect(m.setTeam).toHaveBeenCalledWith('b1', 'tl1'));
});

test('the agency owner moves a team lead to data entry: role taken back, then changed', async () => {
  m.me.mockResolvedValue({ rights: rights({ manager: true, agencyOwner: true }), testSwitch: null });
  wrap(<MemberRole id="b2" role="team_lead" teamLeadId={null} run={run} />);
  await waitFor(() => expect(screen.getByText(L('dataEntry'))).toBeTruthy());
  fireEvent.press(screen.getByText(L('dataEntry')));
  await confirm();
  await waitFor(() => expect(m.changeRole).toHaveBeenCalledWith('b2', 'data_entry'));
  expect(m.teamRole).toHaveBeenCalledWith('b2', false);
});

test('a manager who is not the owner gets no role choice for a data entry member', async () => {
  m.me.mockResolvedValue({ rights: rights({ manager: true }), testSwitch: null });
  wrap(<MemberRole id="b3" role="data_entry" teamLeadId={null} run={run} />);
  await waitFor(() => expect(m.me).toHaveBeenCalled());
  expect(screen.queryByTestId('member-role')).toBeNull();
});

test('InviteScreen and MemberRole respect inviteRoles and hide team_lead / data_entry in Team tier', async () => {
  m.me.mockResolvedValue({
    rights: rights({ manager: true, agencyOwner: true }),
    workspace: { tier: 'team', mode: 'team', members: 4, solo: false, teamStyle: 'shared', analytics: false },
    inviteRoles: ['broker', 'manager'],
    testSwitch: null,
  });
  wrap(<InviteScreen />);
  await waitFor(() => expect(screen.getByText(L('broker'))).toBeTruthy());
  expect(screen.getByText(L('manager'))).toBeTruthy();
  expect(screen.queryByText(L('teamLead'))).toBeNull();
  expect(screen.queryByText(L('dataEntry'))).toBeNull();

  wrap(<MemberRole id="b1" role="broker" teamLeadId={null} run={run} />);
  await waitFor(() => expect(screen.getByTestId('member-role')).toBeTruthy());
  expect(screen.queryByText(L('teamLead'))).toBeNull();
  expect(screen.queryByText(L('dataEntry'))).toBeNull();
});

test('InviteScreen hides roles for solo workspace even when inviteRoles is undefined', async () => {
  m.me.mockResolvedValue({
    rights: rights({ manager: true, agencyOwner: true }),
    workspace: { tier: 'solo', mode: 'solo', members: 1, solo: true, teamStyle: 'shared', analytics: false },
    inviteRoles: undefined,
    testSwitch: null,
  });
  wrap(<InviteScreen />);
  await waitFor(() => expect(m.me).toHaveBeenCalled());
  expect(screen.queryByText(L('broker'))).toBeNull();
  expect(screen.queryByText(L('manager'))).toBeNull();
  expect(screen.queryByText(L('teamLead'))).toBeNull();
  expect(screen.queryByText(L('dataEntry'))).toBeNull();
});

test('a number that belonged to a suspended member asks "same person?" and sends the answer', async () => {
  m.me.mockResolvedValue({ rights: rights({ manager: true, agencyOwner: true }), inviteRoles: ['broker', 'manager'], testSwitch: null });
  m.invite.mockRejectedValueOnce(new ApiClientError(409, 'former_member', null, { name: 'Omar' })).mockResolvedValueOnce({ ok: true, created: false, url: null });
  wrap(<InviteScreen />);
  await waitFor(() => expect(screen.getByText(L('broker'))).toBeTruthy());
  fireEvent.changeText(screen.getByTestId('invite-name'), 'Omar');
  fireEvent.press(screen.getByTestId('invite-send'));
  fireEvent.press(await screen.findByTestId('invite-same-person'));
  await waitFor(() => expect(m.invite).toHaveBeenCalledTimes(2));
  expect(m.invite.mock.calls[1][0]).toMatchObject({ name: 'Omar', samePerson: true });
  expect(m.invite.mock.calls[0][0]).not.toHaveProperty('samePerson');
});

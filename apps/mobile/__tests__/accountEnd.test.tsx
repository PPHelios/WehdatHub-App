import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiClientError } from '@wehdathub/shared';
import { SettingsHubScreen } from '../src/screens/SettingsHubScreen';
import { api } from '../src/api';
import { useAuth } from '../src/auth';

jest.mock('../src/api', () => ({ api: { me: jest.fn(), logout: jest.fn().mockResolvedValue({ ok: true }), logoutAll: jest.fn(), deletionInfo: jest.fn(), sendDeletionCode: jest.fn(), deleteAccount: jest.fn() } }));
jest.mock('../src/components/AppSettings', () => ({ AppSettings: () => null }));
jest.mock('../src/push', () => ({ stopPush: async () => undefined, usePushStatus: () => null, retryPushRegistration: jest.fn() }));
jest.mock('../src/lock', () => ({ lockAvailable: async () => false, useLock: Object.assign(() => ({ enabled: false, enable: async () => true, disable: async () => undefined }), { getState: () => ({ disable: async () => undefined }) }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }), useRoute: () => ({ params: {} }) }));
const m = api as unknown as Record<string, jest.Mock>;
const signedOut = jest.fn().mockResolvedValue(undefined);

const show = async (owner = true) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(['me'], {
    rights: { addUnits: true, editUnits: true, leads: true, search: true, team: false, owners: false, manager: false, agencyOwner: owner, dataEntry: false, teamLead: false },
    workspace: { tier: 'team', mode: 'team', members: 4, solo: false, teamStyle: 'shared', analytics: false },
    nav: { role: 'owner', tabs: [], groups: [] },
  });
  useAuth.setState({ status: 'signedIn', token: 'x', broker: { id: 'b', name: 'Sara', role: 'owner', lang: 'en' }, signOut: signedOut } as never);
  await render(<QueryClientProvider client={client}><SettingsHubScreen /></QueryClientProvider>);
};

beforeEach(() => { signedOut.mockClear(); m.deleteAccount.mockReset(); });

test('a one-person account is told everything goes, then closes at once', async () => {
  m.deletionInfo.mockResolvedValue({ scope: 'solo', codeRequired: false });
  m.deleteAccount.mockResolvedValue({ ok: true, scope: 'account' });
  await show();
  await fireEvent.press(screen.getByTestId('delete-account'));
  expect(await screen.findByText(/all your data \(units, clients and deals\)/)).toBeTruthy();
  await fireEvent.changeText(await screen.findByTestId('delete-confirm-input'), 'DELETE');
  await fireEvent.press(screen.getByTestId('delete-account-confirm'));
  await waitFor(() => expect(signedOut).toHaveBeenCalled());
  expect(m.deleteAccount).toHaveBeenCalledWith();
});

test('the owner of a team confirms with the code; a wrong code deletes nothing', async () => {
  m.deletionInfo.mockResolvedValue({ scope: 'agency', codeRequired: true });
  m.sendDeletionCode.mockResolvedValue({ ok: true, requestId: 'r1', codeMinutes: 5 });
  m.deleteAccount.mockRejectedValueOnce(new ApiClientError(422, 'invalid_code')).mockResolvedValueOnce({ ok: true, scope: 'agency', confirmed: true });
  await show();
  await fireEvent.press(screen.getByTestId('delete-account'));
  await fireEvent.press(await screen.findByTestId('delete-agency-send'));
  await fireEvent.changeText(await screen.findByTestId('delete-agency-code'), '111111');
  await fireEvent.press(screen.getByTestId('delete-agency-confirm'));
  expect(await screen.findByTestId('delete-agency-error')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('delete-agency-code'), '123456');
  await fireEvent.press(screen.getByTestId('delete-agency-confirm'));
  await waitFor(() => expect(m.deleteAccount).toHaveBeenLastCalledWith({ code: '123456', requestId: 'r1' }));
  expect(signedOut).not.toHaveBeenCalled();
});

test('an older server keeps the plain request', async () => {
  m.deletionInfo.mockResolvedValue(null);
  m.deleteAccount.mockResolvedValue({ ok: true, scope: 'agency' });
  await show();
  await fireEvent.press(screen.getByTestId('delete-account'));
  await fireEvent.changeText(await screen.findByTestId('delete-confirm-input'), 'DELETE');
  await fireEvent.press(await screen.findByTestId('delete-account-confirm'));
  await waitFor(() => expect(m.deleteAccount).toHaveBeenCalledTimes(1));
  expect(signedOut).not.toHaveBeenCalled();
});

test('sign out of all devices asks first, then signs this phone out only when the server did it', async () => {
  m.logoutAll.mockRejectedValueOnce(new ApiClientError(404, 'not_found')).mockResolvedValueOnce({ ok: true });
  await show(false);
  await fireEvent.press(screen.getByTestId('sign-out-all'));
  expect(m.logoutAll).not.toHaveBeenCalled();
  await fireEvent.press(await screen.findByTestId('sign-out-all-confirm'));
  await waitFor(() => expect(m.logoutAll).toHaveBeenCalledTimes(1));
  expect(signedOut).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByTestId('sign-out-all-confirm'));
  await waitFor(() => expect(signedOut).toHaveBeenCalled());
});

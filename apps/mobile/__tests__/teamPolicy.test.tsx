import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TeamPolicyScreen } from '../src/screens/TeamPolicyScreen';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { teamNotificationPolicy: jest.fn(), saveTeamNotificationPolicy: jest.fn() } }));
const m = api as unknown as { teamNotificationPolicy: jest.Mock; saveTeamNotificationPolicy: jest.Mock };
const kind = (k: string, o = {}) => ({ kind: k, label: { ar: k, en: k }, urgent: false, on: null, channel: null, frequency: null, lock: null, mayChange: true, ...o });

test('saves the chosen rows, skips rows the owner locked, and shows urgent ones as fixed', async () => {
  m.teamNotificationPolicy.mockResolvedValue({ kinds: [kind('match'), kind('assignment', { urgent: true }), kind('hot_client', { lock: 'owner', mayChange: false })] });
  m.saveTeamNotificationPolicy.mockResolvedValue({ kinds: [] });
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><TeamPolicyScreen /></QueryClientProvider>);
  await waitFor(() => expect(screen.getByTestId('policy-match')).toBeTruthy());
  expect(screen.queryByTestId('policy-on-assignment')).toBeNull();
  await fireEvent(screen.getByTestId('policy-lock-match'), 'valueChange', true);
  await fireEvent.press(screen.getByTestId('policy-save'));
  await waitFor(() => expect(m.saveTeamNotificationPolicy).toHaveBeenCalled());
  const sent = m.saveTeamNotificationPolicy.mock.calls[0][0];
  expect(sent.match).toEqual({ on: undefined, channel: undefined, frequency: undefined, lock: true });
  expect(sent.assignment).toBeNull();
  expect(sent.hot_client).toBeUndefined();
});

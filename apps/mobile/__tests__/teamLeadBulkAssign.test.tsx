import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ApiLead } from '@wehdathub/shared';
import { BulkAssign } from '../src/components/BulkAssign';
import { api } from '../src/api';

jest.mock('../src/api', () => ({ api: { team: jest.fn(), assignLead: jest.fn() } }));
let mockRights: Record<string, boolean> = {};
jest.mock('../src/rights', () => ({ isSoloWorkspace: () => false, useRights: () => mockRights, useRightsState: () => ({ rights: mockRights, workspace: null }) }));

const m = api as unknown as Record<string, jest.Mock>;
const leads = [{ ref: 'L-1', version: 2 }, { ref: 'L-2', version: 5 }] as unknown as ApiLead[];
const team = {
  items: [
    { id: 'me1', name: 'Nour', role: 'team_lead', me: true, away: false, open: 1, overdue: 0, soon: 0 },
    { id: 'b2', name: 'Omar', role: 'broker', me: false, away: false, open: 3, overdue: 0, soon: 0 },
  ],
};
const wrap = async (onDone = jest.fn()) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><BulkAssign leads={leads} onDone={onDone} onCancel={jest.fn()} /></QueryClientProvider>);

beforeEach(() => {
  jest.clearAllMocks();
  m.team.mockResolvedValue(team);
  m.assignLead.mockResolvedValue({ lead: {} });
});

test('a team lead picks from their team and sends leads to the manager with no broker', async () => {
  mockRights = { teamLead: true, team: true };
  const onDone = jest.fn();
  await wrap(onDone);
  expect(await screen.findByTestId('assign-b2')).toBeTruthy();
  expect(screen.getByTestId('assign-me1')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('assign-manager'));
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(m.assignLead).toHaveBeenCalledWith('L-1', 2, null);
  expect(m.assignLead).toHaveBeenCalledWith('L-2', 5, null);
});

test('a manager has no Send to manager option', async () => {
  mockRights = { manager: true, team: true };
  await wrap();
  expect(await screen.findByTestId('assign-b2')).toBeTruthy();
  expect(screen.queryByTestId('assign-manager')).toBeNull();
});

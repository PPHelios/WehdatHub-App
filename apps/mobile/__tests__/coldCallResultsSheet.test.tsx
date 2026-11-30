import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ColdCallResultsSheet } from '../src/components/ColdCallResultsSheet';
import { api } from '../src/api';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/api', () => ({
  api: {
    coldCallRuns: jest.fn(),
    coldCallResults: jest.fn(),
    coldCallCompareRuns: jest.fn(),
    coldCallOutcomeRows: jest.fn(),
  },
}));

const m = api as unknown as Record<string, jest.Mock>;

// RNTL 14: render is async and returns the queries.
async function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  return render(React.createElement(QueryClientProvider, { client }, ui));
}

const zero = { newLeads: 0, existingLeads: 0, ownersAdded: 0, existingOwners: 0, unitsCreated: 0, trend: [] };

beforeEach(() => {
  jest.clearAllMocks();
  m.coldCallRuns.mockResolvedValue({ runs: [] });
  m.coldCallCompareRuns.mockResolvedValue({ days: 1, runs: [] });
  m.coldCallResults.mockResolvedValue({
    sheet: { id: 's1', title: 'Sheet', status: 'open' },
    run: null,
    runs: [],
    eligible: 10,
    coverage: 40,
    attempts: 4,
    attempted: 4,
    reached: 2,
    reachRate: 50,
    lastCall: null,
    outcomes: { no_answer: 2, call_back: 0, not_interested: 2, wrong_number: 0, do_not_contact: 0, lead_created: 0, lead_linked: 0, owner_created: 0, owner_linked: 0, unit_created: 0 },
    callers: [{ id: 'u1', name: 'Tarek', attempts: 4, reached: 2, leads: 0, owners: 0, units: 0 }],
    unassigned: 0,
    activeCallbacks: 0,
    overdueCallbacks: 0,
    pendingUnits: 0,
    ...zero,
  });
  m.coldCallOutcomeRows.mockResolvedValue({
    kind: 'not_interested',
    rows: [{ id: 'e1', occurred_at: '2026-11-29T10:00:00Z', row_id: 'r1', row_num: 1, name: 'Karim', phone_e164: '+201011122233', status: 'not_interested', logged_by: 'Tarek', assignee_name: 'Tarek' }],
    callers: [{ name: 'Tarek', count: 1 }],
  });
});

describe('ColdCallResultsSheet', () => {
  test('shows the figures and drills into an outcome', async () => {
    const view = await wrap(<ColdCallResultsSheet sheetId="s1" lang="en" onClose={jest.fn()} />);

    expect(await view.findByTestId('cc-res-attempted')).toHaveTextContent(/4 \/ 10/);
    expect(view.getByTestId('cc-res-reached')).toHaveTextContent(/50%/);

    fireEvent.press(await view.findByTestId('cc-res-outcome-not_interested'));
    await waitFor(() => expect(m.coldCallOutcomeRows).toHaveBeenCalledWith('s1', 'not_interested', expect.anything()));
    expect(await view.findByText('Karim')).toBeTruthy();
  });
});

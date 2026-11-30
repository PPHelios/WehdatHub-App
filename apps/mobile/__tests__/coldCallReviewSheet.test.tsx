import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ColdCallRemovalRequest } from '@wehdathub/shared';
import { ColdCallReviewSheet } from '../src/components/ColdCallReviewSheet';
import { ColdCallBlockedSheet } from '../src/components/ColdCallBlockedSheet';
import { api } from '../src/api';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/api', () => ({
  api: {
    coldCallRuns: jest.fn(),
    coldCallRemovals: jest.fn(),
    decideColdCallRemoval: jest.fn(),
    coldCallDoNotContact: jest.fn(),
    liftColdCallBlock: jest.fn(),
  },
}));

const m = api as unknown as Record<string, jest.Mock>;

// RNTL 14: render is async and returns the queries.
async function wrap(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  return render(React.createElement(QueryClientProvider, { client }, ui));
}

beforeEach(() => {
  jest.clearAllMocks();
  m.coldCallRuns.mockResolvedValue({ runs: [] });
});

describe('ColdCallReviewSheet', () => {
  test('approve asks for confirmation before calling the API', async () => {
    const request: ColdCallRemovalRequest = {
      id: 'r1', row_id: 'row1', run_id: null, slot: 1, reason: null, status: 'pending',
      created_at: '2026-11-01T10:00:00Z', decided_at: null, requested_by_name: 'Mona',
      decided_by_name: null, row_num: 7, name: 'Ahmed', phone: '+201011122233',
      has_alternate: true, cancelsCallback: false, pendingUnit: false,
    };
    m.coldCallRemovals.mockResolvedValue({ requests: [request] });
    m.decideColdCallRemoval.mockResolvedValue({ ok: true, row: {} });

    const view = await wrap(<ColdCallReviewSheet sheetId="s1" lang="en" onClose={jest.fn()} />);

    fireEvent.press(await view.findByTestId('cc-review-approve-r1'));
    expect(m.decideColdCallRemoval).not.toHaveBeenCalled();

    fireEvent.press(await view.findByTestId('cc-review-approve-confirm'));
    await waitFor(() => expect(m.decideColdCallRemoval).toHaveBeenCalledWith('r1', 'approve'));
  });
});

describe('ColdCallBlockedSheet', () => {
  test('lift asks for confirmation then calls the API with the phone', async () => {
    m.coldCallDoNotContact.mockResolvedValue({
      numbers: [{ phone_e164: '+201011122233', created_at: '2026-11-01T10:00:00Z', created_by_name: 'Mona' }],
      more: false,
    });
    m.liftColdCallBlock.mockResolvedValue({ ok: true });

    const view = await wrap(<ColdCallBlockedSheet lang="en" onClose={jest.fn()} />);

    fireEvent.press(await view.findByTestId('cc-lift-+201011122233'));
    fireEvent.press(await view.findByTestId('cc-lift-confirm'));
    await waitFor(() => expect(m.liftColdCallBlock).toHaveBeenCalledWith('+201011122233'));
  });
});

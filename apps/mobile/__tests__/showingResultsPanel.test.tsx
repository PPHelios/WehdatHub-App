import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ShowingResultsPanel } from '../src/components/ShowingResultsPanel';
import { CalendarScreen } from '../src/screens/CalendarScreen';
import { api } from '../src/api';

const mockNavigate = jest.fn();
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }), useRoute: () => ({ params: { homeQueue: 'overdue' } }) }));
jest.mock('../src/api', () => ({ api: {
  viewings: jest.fn().mockResolvedValue({ items: [{ leadRef: 'L-7', leadName: 'Mona', startsAt: '2020-01-01T10:00:00Z' }] }),
  lead: jest.fn(), recordViewingOutcome: jest.fn(), completeLeadFollowUp: jest.fn().mockResolvedValue({}),
} }));

const wrap = async () => {
  const result = await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })}><ShowingResultsPanel scope="me" lang="en" total={1} onSeeAll={jest.fn()} /></QueryClientProvider>);
  await screen.findByTestId('home-showing-L-7');
  return result;
};
const tap = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };
beforeEach(() => jest.clearAllMocks());

test('didn\'t come: confirms, closes the showing, notes it and opens a new showing time', async () => {
  (api.lead as jest.Mock).mockResolvedValue({ lead: { version: 3, followUpKind: 'viewing', nextFollowUpAt: '2020-01-01T10:00:00Z' } });
  const result = await wrap();
  expect(api.viewings).toHaveBeenCalledWith({ homeQueue: 'overdue', scope: 'me', limit: 3 });
  await tap('showing-noshow-L-7');
  expect(api.completeLeadFollowUp).not.toHaveBeenCalled();
  await tap('showing-confirm');
  expect(api.completeLeadFollowUp).toHaveBeenCalledWith('L-7', 3, 'The client did not come to the showing', true, false);
  expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-7', schedule: 'viewing' });
  await result.unmount();
});

test('nothing moves on when the result cannot be saved', async () => {
  (api.lead as jest.Mock).mockResolvedValue({ lead: { version: 3, followUpKind: 'viewing', nextFollowUpAt: '2020-01-01T10:00:00Z' } });
  (api.completeLeadFollowUp as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  const result = await wrap();
  await tap('showing-came-L-7');
  await tap('showing-confirm');
  expect(mockNavigate).not.toHaveBeenCalled();
  await result.unmount();
});

test('the late showings list behind "see all" has the same buttons', async () => {
  const result = await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })}><CalendarScreen /></QueryClientProvider>);
  await screen.findByTestId('showing-came-L-7');
  await tap('showing-noshow-L-7');
  expect(screen.getByTestId('showing-confirm')).toBeTruthy();
  await result.unmount();
});

test('only the selected appointment spins when the same lead has two viewings', async () => {
  const ids = ['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'];
  (api.viewings as jest.Mock).mockResolvedValueOnce({ items: ids.map((id) => ({
    id, leadRef: 'L-7', leadName: 'Mona', startsAt: '2020-01-01T10:00:00Z',
  })) });
  (api.lead as jest.Mock).mockResolvedValue({ lead: { version: 3 } });
  let finish!: () => void;
  (api.recordViewingOutcome as jest.Mock).mockReturnValueOnce(new Promise<void>((resolve) => { finish = resolve; }));
  const result = await wrap();
  await tap('home-showings-toggle');
  await fireEvent.press(screen.getAllByTestId('showing-came-L-7')[1]);
  await tap('showing-confirm');
  expect(api.recordViewingOutcome).toHaveBeenCalledWith(ids[1], 'attended', expect.any(String), 3);
  expect(screen.getAllByTestId('button-spinner')).toHaveLength(1);
  expect(screen.getAllByTestId('showing-came-L-7')[0].props.accessibilityState).toMatchObject({ busy: false, disabled: true });
  await act(async () => { finish(); });
  await result.unmount();
});

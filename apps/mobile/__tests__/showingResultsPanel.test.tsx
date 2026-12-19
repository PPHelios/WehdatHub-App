import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ShowingResultsPanel } from '../src/components/ShowingResultsPanel';
import { api } from '../src/api';

const mockNavigate = jest.fn();
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../src/api', () => ({ api: {
  viewings: jest.fn().mockResolvedValue({ items: [{ leadRef: 'L-7', leadName: 'Mona', startsAt: '2020-01-01T10:00:00Z' }] }),
  lead: jest.fn(), completeLeadFollowUp: jest.fn().mockResolvedValue({}), leadNote: jest.fn().mockResolvedValue({ lead: { version: 4 } }),
} }));

const wrap = async () => {
  const result = await render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0 } } })}><ShowingResultsPanel scope="me" lang="en" onSeeAll={jest.fn()} /></QueryClientProvider>);
  await screen.findByTestId('home-showing-L-7');
  return result;
};
const tap = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };
beforeEach(() => jest.clearAllMocks());

test('didn\'t come: confirms, closes the showing, notes it and opens a new showing time', async () => {
  (api.lead as jest.Mock).mockResolvedValue({ lead: { version: 3, followUpKind: 'viewing', nextFollowUpAt: '2020-01-01T10:00:00Z' } });
  const result = await wrap();
  await tap('showing-noshow-L-7');
  expect(api.completeLeadFollowUp).not.toHaveBeenCalled();
  await tap('showing-confirm');
  expect(api.leadNote).toHaveBeenCalledWith('L-7', 3, 'The client did not come to the showing');
  expect(api.completeLeadFollowUp).toHaveBeenCalledWith('L-7', 4);
  expect(mockNavigate).toHaveBeenCalledWith('Lead', { ref: 'L-7', schedule: 'viewing' });
  await result.unmount();
});

test('a showing moved to the future meanwhile is not closed', async () => {
  (api.lead as jest.Mock).mockResolvedValue({ lead: { version: 3, followUpKind: 'viewing', nextFollowUpAt: '2999-01-01T10:00:00Z' } });
  const result = await wrap();
  await tap('showing-came-L-7');
  await tap('showing-confirm');
  expect(api.completeLeadFollowUp).not.toHaveBeenCalled();
  expect(mockNavigate).not.toHaveBeenCalled();
  await result.unmount();
});

test('the showing stays open when the result cannot be written', async () => {
  (api.lead as jest.Mock).mockResolvedValue({ lead: { version: 3, followUpKind: 'viewing', nextFollowUpAt: '2020-01-01T10:00:00Z' } });
  (api.leadNote as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  const result = await wrap();
  await tap('showing-came-L-7');
  await tap('showing-confirm');
  expect(api.completeLeadFollowUp).not.toHaveBeenCalled();
  expect(mockNavigate).not.toHaveBeenCalled();
  await result.unmount();
});
